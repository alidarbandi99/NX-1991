"""Independent process observations and protective evidence checks."""
import math
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

from .industrial_control import ECAdjustmentPolicy, IndustrialFiniteFloat


class ProcessReading(BaseModel):
    model_config = ConfigDict(extra="forbid")
    sampled_at_s: IndustrialFiniteFloat = Field(ge=0)
    quality: Literal["good", "fault", "unknown"]
    value: IndustrialFiniteFloat
    unit: Literal["mS/cm", "pH", "bar", "L", "°C"]
    temperature_basis_c: IndustrialFiniteFloat | None = None
    sample_time_source: Literal["plc", "host_read"] | None = Field(default=None, exclude_if=lambda value: value is None)

    def fresh(self, settings, unit):
        return (
            self.quality == "good"
            and self.unit == unit
            and 0 <= settings.evaluated_at_s - self.sampled_at_s <= settings.max_sample_age_s
        )


class ProcessLimit(BaseModel):
    model_config = ConfigDict(extra="forbid")
    minimum: IndustrialFiniteFloat
    maximum: IndustrialFiniteFloat

    def contains(self, value):
        return self.minimum <= value <= self.maximum


class AcidFeedbackPolicy(BaseModel):
    """Explicit limits for bounded software simulation, not physical commissioning."""

    model_config = ConfigDict(extra="forbid")
    tolerance_ph: IndustrialFiniteFloat = Field(gt=0, le=14)
    mixing_delay_s: IndustrialFiniteFloat = Field(gt=0)
    observation_window_s: IndustrialFiniteFloat = Field(gt=0)
    maximum_fraction: IndustrialFiniteFloat = Field(gt=0, le=1)
    maximum_step_fraction: IndustrialFiniteFloat = Field(gt=0, le=1)
    outlet_minimum_ph: IndustrialFiniteFloat = Field(ge=0, lt=14)
    outlet_maximum_ph: IndustrialFiniteFloat = Field(gt=0, le=14)

    @model_validator(mode="after")
    def check_limits(self):
        if self.outlet_minimum_ph >= self.outlet_maximum_ph:
            raise ValueError("Invalid outlet pH limits")
        if not math.isfinite(self.mixing_delay_s + self.observation_window_s):
            raise ValueError("Acid feedback timing exceeds numeric range")
        return self


def review_acid_protection(report, settings, checkpoint):
    """C16.5: fail-closed review of the acid-only simulation, using shared observations."""
    acid = report["mode_review"].get("acid_pump_review") or {}
    capacity = acid.get("capacity_review") or {}
    evidence = acid.get("sensor_evidence") or {}
    mode = settings.mode_settings
    reasons = list(capacity.get("reasons", []))
    reasons.extend(acid.get("reasons", []))
    reasons.extend(evidence.get("reasons", []))
    if capacity.get("status") not in {"diagnostic_candidate", "diagnostic_confirmed"}:
        reasons.append("acid_protection_capacity_unavailable")
    if evidence.get("status") != "evidence_complete":
        reasons.append("acid_protection_sensor_evidence_required")
    if not settings.communication_ok or settings.previous_stop_latched:
        reasons.append("acid_protection_disconnected_or_latched")
    if settings.gateway_frame is not None:
        gateway = report.get("gateway_review") or {}
        if gateway.get("accepted") and gateway.get("device_authentication_verified"):
            mode = mode.model_copy(
                update={name + "_reading": reading for name, reading in settings.gateway_frame.process.items()}
            )
        else:
            reasons.append("acid_protection_signed_gateway_evidence_invalid")
    meters = evidence.get("meters", {})
    reasons.extend(process_guard(settings, mode, meters))
    for name in ("pressure", "level", "ph", "ph_inlet", "temperature", "temperature_inlet"):
        if getattr(mode, name + "_limit") is None:
            reasons.append(f"{name}:acid_protection_limit_required")
    # A level sensor must describe the acid tank, not the carrier or another stock.
    level = mode.level_reading
    if mode.acid_level_channel is None or mode.acid_level_channel != capacity.get("channel"):
        reasons.append("acid_protection_level_channel_not_declared")
    remaining = capacity.get("remaining_liters")
    if (
        level is not None
        and level.fresh(settings, "L")
        and remaining is not None
        and (level.value <= 0 or level.value < remaining)
    ):
        reasons.append("acid_protection_level_below_remaining_dose")
    measured = capacity.get("measured_liters")
    planned = capacity.get("planned_liters")
    inventory = capacity.get("opening_inventory_liters")
    if measured is None or planned is None or inventory is None:
        reasons.append("acid_protection_volume_evidence_missing")
    elif measured >= min(planned, inventory):
        reasons.append("acid_protection_dose_or_inventory_exhausted")
    meter = meters.get(capacity.get("channel"), {})
    flow = meter.get("flow_m3_h")
    if flow is None:
        reasons.append("acid_protection_flow_missing")
    elif flow > 0:
        stamp = meter.get("sampled_at_s")
        start = checkpoint.get("interval_started_at_s")
        end = checkpoint.get("interval_expires_at_s")
        maximum = checkpoint.get("accepted_flow_l_per_h")
        if start is None or end is None or stamp is None or not start <= stamp < end or settings.evaluated_at_s >= end:
            reasons.append("acid_protection_flow_without_active_simulated_interval")
        elif maximum is None or flow * 1000 > maximum:
            reasons.append("acid_protection_flow_above_accepted_interval")
    if measured is not None and checkpoint.get("opening_measured_liters") is not None:
        allowance = checkpoint["opening_measured_liters"] + checkpoint["reserved_liters"]
        if measured > allowance:
            reasons.append("acid_protection_unreserved_delivery")
    if settings.gateway_frame is not None:
        binding = settings.profile.ble_binding
        if binding is None or not {"pressure", "level"} <= set(binding.process_sensors):
            reasons.append("acid_protection_signed_pressure_and_level_required")
    return {
        "status": "stop_required" if reasons else "simulation_checks_satisfied",
        "reasons": list(dict.fromkeys(reasons)),
        "simulated_interval_expires_at_s": checkpoint.get("interval_expires_at_s"),
        "level_sampled_at_s": level.sampled_at_s if level is not None and level.fresh(settings, "L") else None,
        "automatic_restart_allowed": False,
        "independent_plc_safety_verified": False,
        "hardware_stop_verified": False,
        "hardware_command": False,
        "execution_authorized": False,
    }


def review_acid_feedback(report, policy, profile, checkpoint):
    """Read the confirmed upstream dose; never calculate acid chemistry or change fertilizer targets."""
    acid = report["mode_review"].get("acid_pump_review") or {}
    capacity = acid.get("capacity_review") or {}
    evidence = acid.get("sensor_evidence") or {}
    snapshot = capacity.get("proposal")
    result = {
        "status": "blocked",
        "reasons": [],
        "target_ph": acid.get("target_ph"),
        "outlet_ph": None,
        "fraction": None,
        "estimated_interval_liters": None,
        "reserved_simulation_liters": checkpoint["reserved_liters"],
        "setpoint_review": None,
        "hardware_command": False,
        "execution_authorized": False,
        "recipe_changed": False,
    }
    reasons = result["reasons"]
    target = result["target_ph"]
    if target is None or not policy.outlet_minimum_ph <= target <= policy.outlet_maximum_ph:
        reasons.append("acid_target_outside_approved_limits")
    if capacity.get("status") not in {"diagnostic_candidate", "diagnostic_confirmed"} or snapshot is None:
        reasons.append("acid_capacity_unavailable")
    if evidence.get("status") != "evidence_complete" or acid.get("status") != "inventory_reviewed_no_command":
        reasons.append("acid_four_sensor_evidence_and_limits_required")
    if reasons:
        return result
    readings = {name: row["observation"] for name, row in evidence["sensors"].items()}
    outlet = readings["ph"]["value"]
    result["outlet_ph"] = outlet
    if not policy.outlet_minimum_ph <= outlet <= policy.outlet_maximum_ph:
        reasons.append("acid_outlet_ph_outside_approved_limits")
        return result
    stamps = [row["sampled_at_s"] for row in readings.values()]
    stamps.extend(row["sampled_at_s"] for row in evidence["meters"].values())
    stamps.append(snapshot["pressure"]["sampled_at_s"])
    protection = report["mode_review"].get("acid_protection")
    if protection is not None and protection.get("level_sampled_at_s") is not None:
        stamps.append(protection["level_sampled_at_s"])
    stamps.extend(
        row["counter"]["sampled_at_s"]
        for row in evidence["meters"].values()
        if row.get("counter") and row["counter"].get("sampled_at_s") is not None
    )
    if checkpoint["next_sample_after_s"] is not None and min(stamps) <= checkpoint["next_sample_after_s"]:
        result["status"] = "waiting_for_fresh_mixed_sample"
        return result
    # A finite interval estimate, not continuous operation. Reserve accepted
    # simulation intervals in addition to observed consumption conservatively.
    remaining = max(0.0, capacity["remaining_liters"] - checkpoint["reserved_liters"])
    result["conservative_remaining_liters"] = remaining
    if remaining <= 0:
        result.update(status="hold_budget_exhausted", fraction=0.0, estimated_interval_liters=0.0)
        return result
    if outlet <= target + policy.tolerance_ph:
        result.update(status="hold_ph_at_or_below_target", fraction=0.0, estimated_interval_liters=0.0)
        return result
    remaining_duration = capacity.get("remaining_carrier_duration_s")
    if remaining_duration is None or not math.isfinite(remaining_duration) or remaining_duration <= 0:
        reasons.append("acid_remaining_carrier_duration_unverified")
        return result
    interval = min(policy.observation_window_s, remaining_duration)
    nominal = capacity["nominal_flow_l_per_h"]
    if not math.isfinite(nominal) or nominal <= 0:
        reasons.append("acid_nominal_flow_invalid")
        return result
    fraction = min(
        policy.maximum_fraction,
        checkpoint["fraction"] + policy.maximum_step_fraction,
        remaining / nominal * 3600 / interval,
    )
    flow = fraction * nominal
    pump = profile.pumps[capacity["channel"]]
    curve = profile.pump_curves[capacity["channel"]]
    if not math.isfinite(flow) or flow <= 0 or flow < pump.min_flow_l_per_h:
        result.update(status="hold_below_calibrated_minimum", fraction=0.0, estimated_interval_liters=0.0)
        return result
    try:
        setpoint = curve.interpolate(flow, snapshot["pressure"]["value"])
    except (ValueError, OverflowError):
        reasons.append("acid_feedback_setpoint_outside_calibration")
        return result
    volume = flow / 3600 * interval
    if not math.isfinite(volume) or volume <= 0 or volume > remaining:
        reasons.append("acid_feedback_interval_budget_exceeded")
        return result
    result.update(
        status="simulation_candidate",
        fraction=fraction,
        estimated_interval_liters=volume,
        interval_s=interval,
        nominal_flow_l_per_h=nominal,
        pressure_bar=snapshot["pressure"]["value"],
        proposed_flow_l_per_h=flow,
        setpoint_review={"value": setpoint, "unit": curve.unit},
    )
    return result




class ModeSettings(BaseModel):
    ec_adjustment: ECAdjustmentPolicy | None = Field(default=None, exclude_if=lambda value: value is None)
    model_config = ConfigDict(extra="forbid")
    mode: Literal["proportional", "fixed_session", "target_ec", "hybrid"] = "proportional"
    channel_targets: dict[str, Annotated[IndustrialFiniteFloat, Field(gt=0)]] | None = Field(
        default=None, min_length=1, max_length=12, exclude_if=lambda value: value is None
    )
    ec_target_mS_cm: IndustrialFiniteFloat | None = Field(default=None, gt=0)
    ec_tolerance_mS_cm: IndustrialFiniteFloat = Field(default=0, ge=0)
    ec_reading: ProcessReading | None = None
    ec_inlet_reading: ProcessReading | None = Field(default=None, exclude_if=lambda value: value is None)
    require_dual_ec: bool = Field(default=False, exclude_if=lambda value: not value)
    industrial_review: bool = Field(default=False, exclude_if=lambda value: not value)
    acid_review: bool = Field(default=False, exclude_if=lambda value: not value)
    ec_inlet_limit: ProcessLimit | None = Field(default=None, exclude_if=lambda value: value is None)
    ec_outlet_limit: ProcessLimit | None = Field(default=None, exclude_if=lambda value: value is None)
    ec_inlet_reference_mS_cm: IndustrialFiniteFloat | None = Field(default=None, ge=0, exclude_if=lambda value: value is None)
    ec_inlet_max_deviation_mS_cm: IndustrialFiniteFloat | None = Field(default=None, gt=0, exclude_if=lambda value: value is None)
    ph_reading: ProcessReading | None = None
    ph_inlet_reading: ProcessReading | None = Field(default=None, exclude_if=lambda value: value is None)
    ph_inlet_limit: ProcessLimit | None = Field(default=None, exclude_if=lambda value: value is None)
    pressure_reading: ProcessReading | None = None
    pressure_limit: ProcessLimit | None = None
    level_reading: ProcessReading | None = None
    temperature_reading: ProcessReading | None = None
    temperature_inlet_reading: ProcessReading | None = Field(default=None, exclude_if=lambda value: value is None)
    level_limit: ProcessLimit | None = None
    acid_level_channel: str | None = Field(
        default=None, min_length=1, max_length=12, exclude_if=lambda value: value is None
    )
    ph_limit: ProcessLimit | None = Field(default=None, exclude_if=lambda value: value is None)
    temperature_limit: ProcessLimit | None = Field(default=None, exclude_if=lambda value: value is None)
    temperature_inlet_limit: ProcessLimit | None = Field(default=None, exclude_if=lambda value: value is None)


def process_guard(settings, mode, meters=None):
    reasons = []
    for name, unit, lower, upper in (
        ("pressure", "bar", 0, None),
        ("level", "L", 0, None),
        ("ph", "pH", 0, 14),
        ("ph_inlet", "pH", 0, 14),
        ("temperature", "°C", -273.15, None),
        ("temperature_inlet", "°C", -273.15, None),
    ):
        limit = getattr(mode, name + "_limit")
        reading = getattr(mode, name + "_reading")
        if limit is None:
            continue
        if limit.minimum > limit.maximum or limit.minimum < lower or (upper is not None and limit.maximum > upper):
            reasons.append(f"{name}:invalid_limits")
        elif reading is None or not reading.fresh(settings, unit) or not limit.contains(reading.value):
            reasons.append(f"{name}:invalid_or_outside_limits")
        elif meters is not None and not _process_sample_coherent(settings, meters, reading):
            reasons.append(f"{name}:sample_skew_exceeds_declared_limit")
    dual_required = mode.require_dual_ec or mode.industrial_review
    if dual_required or mode.ec_inlet_limit is not None or mode.ec_outlet_limit is not None:
        if dual_required and settings.max_channel_skew_s is None:
            reasons.append("dual_ec_requires_declared_sample_skew")
        for name, reading, limit in (
            ("ec_inlet", mode.ec_inlet_reading, mode.ec_inlet_limit),
            ("ec_outlet", mode.ec_reading, mode.ec_outlet_limit),
        ):
            if not dual_required and limit is None:
                continue
            if limit is None or limit.minimum < 0 or limit.minimum > limit.maximum:
                reasons.append(f"{name}:missing_or_invalid_limits")
            if not _valid_ec_reading(settings, reading):
                reasons.append(f"{name}:invalid_or_missing_sample")
            elif limit is not None and not limit.contains(reading.value):
                reasons.append(f"{name}:outside_declared_limits")
            elif meters is not None and not _process_sample_coherent(settings, meters, reading):
                reasons.append(f"{name}:sample_skew_exceeds_declared_limit")
        if (
            _valid_ec_reading(settings, mode.ec_reading)
            and _valid_ec_reading(settings, mode.ec_inlet_reading)
            and settings.max_channel_skew_s is not None
            and abs(mode.ec_reading.sampled_at_s - mode.ec_inlet_reading.sampled_at_s) > settings.max_channel_skew_s
        ):
            reasons.append("dual_ec_sample_skew_exceeds_declared_limit")
        if dual_required and settings.gateway_frame is not None:
            binding = settings.profile.ble_binding
            if binding is None or not {"ec", "ec_inlet"} <= set(binding.process_sensors):
                reasons.append("dual_ec_requires_both_signed_gateway_sensors")
    if (
        not mode.industrial_review
        and mode.mode == "target_ec"
        and mode.ec_target_mS_cm is not None
        and mode.ec_outlet_limit is not None
        and not mode.ec_outlet_limit.contains(mode.ec_target_mS_cm)
    ):
        reasons.append("ec_target_outside_outlet_limits")
    if mode.industrial_review:
        # A supplied good reading without a configured interlock is not
        # protective evidence. Never mark industrial readiness without both.
        for name in ("pressure", "level"):
            if getattr(mode, name + "_limit") is None:
                reasons.append(f"{name}:industrial_limit_required")
        module = settings.profile.chemistry_module
        if module is not None:
            for name, sensor in module.sensors.items():
                reading = getattr(mode, name + "_reading")
                if reading is not None and not sensor.minimum <= reading.value <= sensor.maximum:
                    reasons.append(f"{name}:outside_sensor_calibration")
        if mode.mode == "target_ec" and mode.ec_adjustment is None:
            reasons.append("industrial_target_ec_adjustment_policy_required")
        if mode.mode in ("target_ec", "hybrid"):
            if mode.ec_target_mS_cm is None or mode.ec_tolerance_mS_cm <= 0:
                reasons.append("industrial_explicit_ec_target_and_tolerance_required")
            if mode.ec_target_mS_cm is not None and (
                mode.ec_outlet_limit is None or not mode.ec_outlet_limit.contains(mode.ec_target_mS_cm)
            ):
                reasons.append("industrial_ec_target_outside_outlet_limits")
        for name, reading in (("ph_inlet", mode.ph_inlet_reading), ("ph_outlet", mode.ph_reading)):
            if not _valid_ph_reading(settings, reading):
                reasons.append(f"{name}:invalid_or_missing_sample")
            elif meters is not None and not _process_sample_coherent(settings, meters, reading):
                reasons.append(f"{name}:sample_skew_exceeds_declared_limit")
        readings = [mode.ec_inlet_reading, mode.ec_reading, mode.ph_inlet_reading, mode.ph_reading]
        if all(reading is not None for reading in readings) and settings.max_channel_skew_s is not None:
            times = [reading.sampled_at_s for reading in readings]
            if max(times) - min(times) > settings.max_channel_skew_s:
                reasons.append("four_sensor_sample_skew_exceeds_declared_limit")
    return reasons


def _valid_ph_reading(settings, reading):
    return reading is not None and reading.fresh(settings, "pH") and 0 <= reading.value <= 14


def _valid_ec_reading(settings, reading):
    return (
        reading is not None
        and reading.fresh(settings, "mS/cm")
        and reading.temperature_basis_c == 25
        and reading.value >= 0
    )


def process_observations(settings):
    """Report declared process readings independently of the selected control mode."""
    specifications = (
        ("pressure", "bar", 0, None),
        ("level", "L", 0, None),
        ("ec", "mS/cm", 0, None),
        ("ec_inlet", "mS/cm", 0, None),
        ("ph", "pH", 0, 14),
        ("ph_inlet", "pH", 0, 14),
        ("temperature", "°C", -273.15, None),
        ("temperature_inlet", "°C", -273.15, None),
    )
    result = {}
    for name, unit, minimum, maximum in specifications:
        reading = getattr(settings.mode_settings, name + "_reading")
        if reading is None:
            continue
        valid = (
            reading.fresh(settings, unit)
            and reading.value >= minimum
            and (maximum is None or reading.value <= maximum)
            and (name not in {"ec", "ec_inlet"} or reading.temperature_basis_c == 25)
        )
        result[name] = {
            "status": "valid" if valid else "invalid_or_stale",
            "value": reading.value if valid else None,
            "unit": unit,
            "quality": reading.quality,
            "sampled_at_s": reading.sampled_at_s,
            "sample_time_source": reading.sample_time_source,
            "age_s": settings.evaluated_at_s - reading.sampled_at_s,
        }
    return result


def _process_sample_coherent(settings, meters, reading):
    """Apply the declared observation skew to process evidence used in control review."""
    limit = settings.max_channel_skew_s
    if limit is None:
        return True
    times = [reading.sampled_at_s, *(meter["sampled_at_s"] for meter in meters.values())]
    return all(stamp is not None for stamp in times) and max(times) - min(times) <= limit
