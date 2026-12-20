"""Fixed-volume budgets and diagnostic flow targets for offline review."""

import math
from typing import Literal
from ..snapshot_identity import snapshot_fingerprint
from .injection_control import (
    ModeSettings,
    _valid_ec_reading,
    _valid_ph_reading,
    _process_sample_coherent,
    process_observations,
)


class ReviewMode(ModeSettings):
    ec_adjustment: None = None
    acid_review: Literal[False] = False


def _fixed_remaining_flows(settings, meters, targets, remaining, water_remaining):
    """Residual volume budget using the measured main flow and existing calibrated limits."""
    duration = water_remaining / (meters["main"]["flow_m3_h"] * 1000)
    if not math.isfinite(duration) or duration <= 0:
        raise ValueError("Invalid remaining irrigation duration")
    flows = {}
    for row in targets["channels"]:
        channel = row["channel_id"]
        budget = remaining[channel]
        amount = budget["remaining_liters"]
        point = settings.pumps.get(channel)
        inventory = row["available_liters"]
        if amount == 0:
            flows[channel] = 0.0
            continue
        flow = amount / duration
        if (
            point is None
            or inventory is None
            or inventory - budget["measured_liters"] < amount
            or not math.isfinite(flow)
            or not point.min_flow_l_per_h <= flow <= point.max_flow_l_per_h
        ):
            raise ValueError("Remaining target exceeds declared pump or stock capacity")
        flows[channel] = flow
    shared = targets["simultaneous_capacity"]["declared_max_flow_l_per_h"]
    if shared is not None and math.fsum(flows.values()) > shared:
        raise ValueError("Remaining target exceeds declared shared capacity")
    return flows, duration


def review_mode(plan, settings, meters, targets):
    mode = settings.mode_settings
    report = {
        "mode": mode.mode,
        "process_observations": process_observations(settings),
        "fixed_session": None,
        "fixed_session_budget": None,
        "effective_flow_targets_l_per_h": {},
        "setpoint_review": None,
        "ec": None,
        "ph": None,
        "pump_setpoints": {},
        "automatic_correction_allowed": False,
        "ec_adjustment": None,
        "hardware_command": False,
    }
    reasons = []
    if mode.require_dual_ec or mode.industrial_review or mode.ec_inlet_reading is not None:
        inlet, outlet = mode.ec_inlet_reading, mode.ec_reading
        inlet_valid = _valid_ec_reading(settings, inlet)
        outlet_valid = _valid_ec_reading(settings, outlet)
        coherent = (
            inlet_valid
            and outlet_valid
            and settings.max_channel_skew_s is not None
            and abs(inlet.sampled_at_s - outlet.sampled_at_s) <= settings.max_channel_skew_s
            and _process_sample_coherent(settings, meters, inlet)
            and _process_sample_coherent(settings, meters, outlet)
        )
        report["dual_ec"] = {
            "inlet_mS_cm": inlet.value if inlet_valid else None,
            "outlet_mS_cm": outlet.value if outlet_valid else None,
            "temperature_basis_c": 25,
            "difference_mS_cm": outlet.value - inlet.value if coherent else None,
            "coherent": coherent,
            "difference_is_diagnostic_only": True,
        }
    if mode.mode == "fixed_session" and targets is not None:
        remaining = {}
        for target in targets["channels"]:
            channel = target["channel_id"]
            measured = meters[channel]["session_volume_m3"]
            if measured is None:
                reasons.append(f"{channel}:session_volume_unavailable")
                continue
            delivered = measured * 1000
            remaining[channel] = {
                "target_liters": target["required_liters"],
                "measured_liters": delivered,
                "remaining_liters": max(0.0, target["required_liters"] - delivered),
            }
        report["fixed_session"] = remaining
        completed = [channel for channel, row in remaining.items() if row["remaining_liters"] == 0]
        if remaining and len(completed) == len(targets["channels"]):
            reasons.append("session_channel_target_reached_review_all_channels")
        for channel in completed:
            budget = remaining[channel]
            if budget["measured_liters"] > budget["target_liters"]:
                reasons.append(f"{channel}:fixed_target_exceeded")
            elif meters[channel]["flow_m3_h"] != 0:
                reasons.append(f"{channel}:flow_after_fixed_target")
        main_volume = meters["main"]["session_volume_m3"]
        water_target = plan["liters"] if plan["mode"] == "direct" else plan["delivery"]["carrier_water_liters"]
        if main_volume is None:
            reasons.append("main:session_volume_unavailable")
        elif main_volume * 1000 >= water_target:
            reasons.append("session_water_target_reached")
        water_remaining = None if main_volume is None else max(0.0, water_target - main_volume * 1000)
        reached = bool(completed) and len(completed) == len(targets["channels"])
        direct_mismatch = (
            plan["mode"] == "direct"
            and main_volume is not None
            and "direct" in remaining
            and not math.isclose(remaining["direct"]["measured_liters"], main_volume * 1000, rel_tol=1e-9, abs_tol=1e-9)
        )
        if direct_mismatch:
            reasons.append("direct_session_counter_mismatch")
        if any(row["measured_liters"] > row["target_liters"] for row in remaining.values()):
            delivery_status = "channel_overdelivery"
        elif main_volume is not None and main_volume * 1000 > water_target:
            delivery_status = "water_overdelivery"
        elif len(remaining) != len(targets["channels"]) or main_volume is None:
            delivery_status = "missing_counter"
        elif direct_mismatch:
            delivery_status = "direct_counter_mismatch"
        elif reached:
            delivery_status = "fertilizer_delivery_complete"
        elif water_remaining == 0:
            delivery_status = "water_finished_with_unmet_channel_target"
        else:
            delivery_status = "in_progress"
        report["fixed_session_budget"] = {
            "delivery_status": delivery_status,
            "nominal_flow_review_only": targets["status"] != "calculated_draft",
            "main_flow_basis": settings.main_flow_basis,
            "completed_channels": completed,
            "water_target_liters": water_target,
            "water_measured_liters": None if main_volume is None else main_volume * 1000,
            "water_remaining_liters": water_remaining,
            "all_channels_reached": reached,
            "local_counter_stop_required": True,
            "automatic_restart_allowed": False,
        }
        if water_remaining is not None and water_remaining > 0:
            report["fixed_session_budget"]["remaining_ratios_l_per_m3"] = {
                name: row["remaining_liters"] / (water_remaining / 1000) for name, row in remaining.items()
            }
            if not reasons:
                try:
                    flows, duration = _fixed_remaining_flows(settings, meters, targets, remaining, water_remaining)
                    if plan["mode"] == "direct" and not math.isclose(
                        flows["direct"], meters["main"]["flow_m3_h"] * 1000, rel_tol=1e-9, abs_tol=1e-9
                    ):
                        raise ValueError("Direct-transfer counters disagree")
                    report["effective_flow_targets_l_per_h"] = flows
                    report["fixed_session_budget"]["remaining_duration_h"] = duration
                except (ValueError, OverflowError):
                    reasons.append("fixed_remaining_budget_outside_declared_capacity")
    if mode.mode in ("target_ec", "hybrid") or mode.ec_reading is not None:
        ec = mode.ec_reading
        expected = plan["reference_ec_at_25_mS_cm"]
        # An operator reference cannot certify ion coverage or water chemistry.
        coverage = None
        measured_valid = _valid_ec_reading(settings, ec)
        comparable = measured_valid and expected is not None and math.isfinite(expected) and expected >= 0
        target = (
            mode.ec_target_mS_cm
            if mode.mode == "target_ec" or (mode.industrial_review and mode.ec_target_mS_cm is not None)
            else expected
        )
        deviation = ec.value - target if measured_valid and target is not None else None
        if mode.mode in ("target_ec", "hybrid"):
            if target is None or not comparable:
                reasons.append("ec_evidence_not_comparable")
            elif mode.ec_adjustment is None and abs(deviation) > mode.ec_tolerance_mS_cm:
                reasons.append("ec_deviation_requires_review")
        provisional = True
        coverage_review = coverage is None or bool(coverage.get("ignored_ions"))
        report["ec"] = {
            "expected_estimate_mS_cm": expected,
            "coverage": coverage,
            "coverage_review_required": coverage_review,
            "water_calculation_provisional": provisional,
            "measured_mS_cm": ec.value if measured_valid else None,
            "target_mS_cm": target,
            "temperature_basis_c": 25,
            "comparable": comparable,
            "difference_mS_cm": deviation,
            "difference_from_recipe_mS_cm": ec.value - expected if comparable else None,
            "estimate_not_measurement": True,
            "review_required": (
                provisional or coverage_review or deviation is None or abs(deviation) > mode.ec_tolerance_mS_cm
            ),
            "correction": "not_authorized_recipe_ratios_preserved",
        }
    if mode.industrial_review or mode.ph_inlet_reading is not None:
        report["dual_ph"] = {
            "inlet": mode.ph_inlet_reading.value if _valid_ph_reading(settings, mode.ph_inlet_reading) else None,
            "outlet": mode.ph_reading.value if _valid_ph_reading(settings, mode.ph_reading) else None,
            "correction": "requires_stage_8",
            "hardware_command": False,
        }
    if mode.ph_reading is not None:
        ph = mode.ph_reading
        valid = ph.fresh(settings, "pH") and 0 <= ph.value <= 14
        report["ph"] = {"measured": ph.value if valid else None, "correction": "requires_stage_8"}
        if not valid:
            reasons.append("ph_evidence_invalid")
    if mode.mode == "hybrid" and report["ph"] is None:
        report["ph"] = {"measured": None, "correction": "requires_stage_8"}
    pressure = mode.pressure_reading
    if targets is not None and pressure is not None:
        for row in targets["channels"]:
            channel = row["channel_id"]
            curve = settings.profile.pump_curves.get(channel)
            if curve is not None and (
                not pressure.fresh(settings, "bar")
                or not _process_sample_coherent(settings, meters, pressure)
                or not math.isclose(pressure.value, curve.pressure_bar, rel_tol=1e-9, abs_tol=1e-9)
            ):
                reasons.append(f"{channel}:measured_pressure_outside_pump_calibration")
    if targets is not None and not reasons:
        if mode.mode != "fixed_session":
            report["effective_flow_targets_l_per_h"] = {
                row["channel_id"]: row["required_flow_l_per_h"] for row in targets["channels"]
            }
        for target in targets["channels"]:
            channel = target["channel_id"]
            if mode.mode == "fixed_session" and report["fixed_session"][channel]["remaining_liters"] == 0:
                continue
            curve = settings.profile.pump_curves.get(channel)
            if curve is None:
                continue
            point = settings.pumps.get(channel)
            try:
                if point is None:
                    raise ValueError("Missing operating pressure")
                value = curve.interpolate(
                    report["effective_flow_targets_l_per_h"][channel], point.operating_pressure_bar
                )
                report["pump_setpoints"][channel] = {"value": value, "unit": curve.unit}
            except ValueError:
                reasons.append(f"{channel}:pump_curve_outside_calibration")
        if reasons:
            report["pump_setpoints"] = {}
    return report, reasons


def _fixed_nominal_flow_review_only(targets):
    """Allow residual-budget review only for nominal flow-capacity findings."""
    allowed = {
        "equipment_or_inventory_review",
        "simultaneous_capacity_exceeded",
        "no_common_calibrated_flow_range",
    }
    if not targets["channels"] or not set(targets["findings"]) <= allowed:
        return False
    return all(set(row["findings"]) <= {"outside_declared_flow_range"} for row in targets["channels"])


def _industrial_contract(plan, settings, acid_handoff=None):
    mode = settings.mode_settings
    policy = mode.model_dump(
        exclude={
            name + "_reading"
            for name in ("ec", "ec_inlet", "ph", "ph_inlet", "pressure", "level", "temperature", "temperature_inlet")
        }
    )
    if mode.ec_adjustment is not None:
        policy["ec_adjustment"] = mode.ec_adjustment.model_dump(exclude={"previous_multiplier", "last_change_at_s"})
    body = {
        "schema_version": 1,
        "preparation_fingerprint": snapshot_fingerprint(plan),
        "profile_fingerprint": settings.profile.descriptor()["fingerprint"],
        "session_id": settings.session_id,
        "main_flow_basis": settings.main_flow_basis,
        "mode_policy": policy,
        "pumps": {key: value.model_dump(mode="json") for key, value in settings.pumps.items()},
        "simultaneous_max_flow_l_per_h": settings.simultaneous_max_flow_l_per_h,
        "max_sample_age_s": settings.max_sample_age_s,
        "max_channel_skew_s": settings.max_channel_skew_s,
        "max_observation_gap_s": settings.max_observation_gap_s,
        "minimum_main_flow_m3_h": settings.minimum_main_flow_m3_h,
        "tolerance_percent": settings.tolerance_percent,
        "hardware_command": False,
    }
    if acid_handoff is not None:
        body["acid_handoff"] = acid_handoff
    return {**body, "fingerprint": snapshot_fingerprint(body)}


def industrial_readiness_report(settings, reasons, acid_handoff, contract, operator_review):
    """Report the existing non-authorizing industrial readiness contract."""
    return {
        "status": "blocked" if reasons else "diagnostic_review_complete",
        "reasons": list(reasons),
        "execution_authorized": False,
        "requires_independent_plc_safety": True,
        "ph_reagent_channels": settings.profile.ph_reagent_channels,
        "ph_reagent_execution_authorized": False,
        "ph_reagent_declarations": {
            role: reagent.diagnostic() for role, reagent in settings.profile.ph_reagents.items()
        },
        "ph_reagent_declarations_missing": sorted(
            settings.profile.ph_reagent_channels.keys() - settings.profile.ph_reagents.keys()
        ),
        "chemistry_module_declared": settings.profile.chemistry_module is not None,
        "physical_module_verified": False,
        "control_basis": {
            "proportional": "recipe_derived_ratio_per_carrier_volume",
            "fixed_session": "recipe_derived_total_channel_volume",
            "target_ec": "explicit_outlet_ec_with_bounded_recipe_ratio",
            "hybrid": "recipe_delivery_with_optional_bounded_ec_correction",
        }[settings.mode_settings.mode]
        if operator_review is None
        else operator_review["input_unit"],
        "ec_correction_configured": settings.mode_settings.ec_adjustment is not None,
        "acid_handoff": acid_handoff,
        "contract": contract,
        "contract_confirmed": settings.industrial_contract_fingerprint == contract["fingerprint"],
    }
