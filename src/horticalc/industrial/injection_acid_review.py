"""Read-only upstream acid handoff, dedicated pump review and hydraulic diagnostic."""

import math

from ..snapshot_identity import snapshot_fingerprint
from .injection_control import process_guard, process_observations
from .injection_observations import _invalid_meter
from .stock_preparation_evidence import verify_prepared_acid_receipt


def _industrial_acid_handoff(plan):
    """Expose the upstream inventory; never deduct or estimate another acid dose."""
    accounting = plan["delivery"].get("acid_accounting")
    final = plan.get("final_solution") or {}
    balance = final.get("contribution_balance") or {}
    adjusters = {name: row for name, row in balance.get("material_sources", {}).items() if row["role"] == "ph_adjuster"}
    if accounting is None and not adjusters:
        return None
    return {
        "status": "requires_upstream_review"
        if accounting is None or accounting["requires_review"] or not balance.get("balanced")
        else "upstream_inventory_reconciled",
        "accounting": accounting,
        "adjusters": adjusters,
        "nutrient_contribution_mg_per_l": {
            key: row["ph_adjuster_contribution_mg_per_l"]
            for key, row in balance.get("elements", {}).items()
            if row["ph_adjuster_contribution_mg_per_l"]
        },
        "additional_acid_dose_authorized": False,
        "basis": "upstream_recipe_inventory_not_new_dose",
    }


def _acid_capacity_review(plan, settings, meters, gateway, observation_reasons):
    """C16.2: diagnostic hydraulic review of the received volume; never dispatch."""
    receipt = plan["delivery"].get("acid_receipt") or {}
    profile = settings.profile
    channel = profile.ph_reagent_channels.get("acid")
    reagent = profile.ph_reagents.get("acid")
    calibration = profile.pumps.get(channel)
    curve = profile.pump_curves.get(channel)
    plate = profile.pump_nameplates.get(channel)
    main = meters.get("main", _invalid_meter("missing_meter_or_sample"))
    acid = meters.get(channel, _invalid_meter("missing_meter_or_sample"))
    pressure = settings.mode_settings.pressure_reading
    planned = receipt.get("independent_dose_liters")
    carrier = receipt.get("carrier_liters")
    reasons = []
    flow = duration = ratio = measured = remaining = available = candidate = None
    if receipt.get("status") != "received":
        reasons.append("acid_receipt_unavailable")
    else:
        try:
            verify_prepared_acid_receipt(plan, settings.acid_receipt_fingerprint)
        except ValueError:
            reasons.append("acid_receipt_confirmation_required")
    if receipt.get("route") in ("zero", "direct_preparation") and not reasons:
        unexpected = (acid.get("flow_m3_h") or 0) > 0 or (acid.get("session_volume_m3") or 0) > 0
        if unexpected:
            reasons.append("unexpected_acid_delivery_for_zero_dose")
        if channel is not None and (
            acid.get("status") != "valid" or acid.get("counter_status") != "calculated_from_counter"
        ):
            reasons.append("zero_dose_acid_observation_unverified")
        if channel is not None and (not settings.communication_ok or settings.previous_stop_latched):
            reasons.append("acid_session_stopped_or_disconnected")
        return {
            "status": "blocked" if reasons else "no_independent_dose",
            "channel": channel,
            "nominal_flow_l_per_h": 0.0,
            "planned_liters": 0.0,
            "reasons": reasons,
            "proposal": None,
            "diagnostic_confirmed": False,
            "plc_acknowledged": False,
            "hardware_command": False,
            "execution_authorized": False,
        }
    if receipt.get("route") != "independent" or not planned or not carrier:
        reasons.append("acid_independent_volume_unavailable")
    mode = settings.mode_settings
    if settings.main_flow_basis != "carrier" or mode.channel_targets is not None:
        reasons.append("acid_requires_unchanged_carrier_basis")
    if mode.mode != "proportional" or mode.ec_adjustment is not None or mode.industrial_review:
        reasons.append("acid_capacity_requires_separate_proportional_diagnostic")
    if "mixed_gateway_process_observations" in observation_reasons:
        reasons.append("mixed_gateway_process_observations")
    if settings.gateway_frame is not None and (
        profile.ble_binding is None or "pressure" not in profile.ble_binding.process_sensors
    ):
        reasons.append("acid_signed_pressure_required")
    reasons.extend(process_guard(settings, mode, {"main": main, channel: acid}))
    if not settings.communication_ok or settings.previous_stop_latched:
        reasons.append("acid_session_stopped_or_disconnected")
    if profile.descriptor()["fingerprint"] != settings.profile_fingerprint:
        reasons.append("equipment_profile_changed")
    if settings.gateway_frame is not None and (gateway is None or not gateway["accepted"]):
        reasons.append("acid_gateway_evidence_invalid")
    if channel is None or channel in {tank["id"] for tank in plan["tanks"]}:
        reasons.append("dedicated_acid_channel_required")
    declaration = receipt.get("product") or {}
    density = declaration.get("density_g_ml")
    concentration = declaration.get("concentration_wt_percent")
    if (
        reagent is None
        or reagent.chemical != declaration.get("chemical")
        or density is None
        or concentration is None
        or reagent.density_kg_l is None
        or not math.isclose(reagent.density_kg_l, density, rel_tol=1e-6)
        or not math.isclose(reagent.concentration_wt_percent, concentration, rel_tol=1e-6)
    ):
        reasons.append("acid_product_declaration_mismatch_or_unsupported")
    if calibration is None or curve is None:
        reasons.append("acid_pump_calibration_required")
    if plate is None or not plate.model or not plate.motor_model or not plate.drive_type:
        reasons.append("acid_pump_motor_drive_identity_required")
    if not all(
        profile.flowmeters.get(key) is not None
        and profile.flowmeters[key].pulses_per_liter is not None
        and profile.flowmeters[key].meter_id is not None
        for key in ("main", channel)
    ):
        reasons.append("acid_independent_meter_identity_and_counter_required")
    if any(
        meter.get("status") != "valid" or meter.get("counter_status") != "calculated_from_counter"
        for meter in (main, acid)
    ):
        reasons.append("acid_flow_and_counter_evidence_required")
    main_flow = main.get("flow_m3_h")
    if main_flow is None or main_flow <= settings.minimum_main_flow_m3_h or main_flow <= 0:
        reasons.append("insufficient_main_flow")
    elif planned and carrier and receipt.get("route") == "independent":
        ratio = planned / carrier * 1000
        duration = carrier / (main_flow * 1000)
        flow = ratio * main_flow
        if not all(math.isfinite(value) and value > 0 for value in (ratio, duration, flow)):
            ratio = duration = flow = None
            reasons.append("acid_invalid_hydraulic_target")
    if acid.get("counter_status") == "calculated_from_counter":
        measured = acid["session_volume_m3"] * 1000
        if planned is not None:
            remaining = max(0.0, planned - measured)
            if measured >= planned:
                reasons.append("acid_session_dose_exhausted")
    remaining_carrier_duration_s = None
    if main.get("counter_status") == "calculated_from_counter" and carrier is not None:
        remaining_carrier = max(0.0, carrier - main["session_volume_m3"] * 1000)
        if remaining_carrier == 0:
            reasons.append("acid_carrier_batch_complete")
        elif main_flow is not None and main_flow > 0:
            seconds = remaining_carrier / main_flow * 3.6
            if math.isfinite(seconds) and seconds > 0:
                remaining_carrier_duration_s = seconds
            else:
                reasons.append("acid_remaining_carrier_duration_invalid")
    if reagent is not None:
        available = reagent.available_liters
    if available is None or measured is None:
        reasons.append("acid_inventory_unverified")
    elif planned is not None and (available < planned or measured >= available):
        reasons.append("acid_inventory_insufficient_or_exhausted")
    if calibration is not None and acid.get("flow_m3_h") is not None:
        actual_flow = acid["flow_m3_h"] * 1000
        if not math.isfinite(actual_flow) or actual_flow > calibration.max_flow_l_per_h:
            reasons.append("acid_observed_flow_exceeds_pump_range")
    if pressure is None or not pressure.fresh(settings, "bar") or pressure.value < 0:
        reasons.append("acid_measured_pressure_required")
    elif calibration is not None and curve is not None and flow is not None:
        if not calibration.min_flow_l_per_h <= flow <= calibration.max_flow_l_per_h:
            reasons.append("acid_flow_outside_pump_range")
        else:
            try:
                value = curve.interpolate(flow, pressure.value)
                if plate is not None and (
                    (curve.unit == "Hz" and plate.rated_frequency_hz is not None and value > plate.rated_frequency_hz)
                    or (curve.unit == "rpm" and plate.rated_speed_rpm is not None and value > plate.rated_speed_rpm)
                ):
                    reasons.append("acid_setpoint_exceeds_motor_nameplate")
                else:
                    candidate = {"value": value, "unit": curve.unit}
            except ValueError:
                reasons.append("acid_pressure_or_curve_outside_calibration")
    if settings.max_channel_skew_s is None:
        reasons.append("acid_sample_skew_limit_required")
    elif pressure is not None and all(meter.get("sampled_at_s") is not None for meter in (main, acid)):
        times = [pressure.sampled_at_s, main["sampled_at_s"], acid["sampled_at_s"]]
        if max(times) - min(times) > settings.max_channel_skew_s:
            reasons.append("acid_hydraulic_samples_not_coherent")
    shared = profile.simultaneous_max_flow_l_per_h
    total = None
    if shared is None or settings.simultaneous_max_flow_l_per_h not in (None, shared):
        reasons.append("acid_shared_capacity_unverified")
    elif flow is not None and duration is not None:
        try:
            total = math.fsum([flow, *(tank["dose_ml"] / 1000 / duration for tank in plan["tanks"])])
            if not math.isfinite(total) or total > shared:
                reasons.append("acid_shared_capacity_exceeded")
        except (ValueError, OverflowError):
            reasons.append("acid_shared_capacity_exceeded")
    proposal = None
    if not reasons and candidate is not None:
        body = {
            "schema_version": 1,
            "kind": "acid_hydraulic_diagnostic",
            "session_id": settings.session_id,
            "acid_receipt_fingerprint": receipt["fingerprint"],
            "equipment_profile_fingerprint": settings.profile_fingerprint,
            "channel": channel,
            "evaluated_at_s": settings.evaluated_at_s,
            "main_sample": main,
            "acid_sample": acid,
            "pressure": pressure.model_dump(mode="json"),
            "nominal_flow_l_per_h": flow,
            "planned_liters": planned,
            "remaining_liters": remaining,
            "remaining_carrier_duration_s": remaining_carrier_duration_s,
            "setpoint_review": candidate,
            "hardware_command": False,
            "execution_authorized": False,
        }
        proposal = {**body, "fingerprint": snapshot_fingerprint(body)}
    confirmed = proposal is not None and settings.acid_capacity_fingerprint == proposal["fingerprint"]
    return {
        "status": "blocked" if reasons else "diagnostic_confirmed" if confirmed else "diagnostic_candidate",
        "channel": channel,
        "planned_liters": planned,
        "nominal_flow_l_per_h": flow,
        "ratio_l_per_m3_carrier": ratio,
        "duration_h": duration,
        "remaining_carrier_duration_s": remaining_carrier_duration_s,
        "measured_liters": measured,
        "remaining_liters": remaining,
        "opening_inventory_liters": available,
        "acid_meter_observation": acid,
        "shared_required_l_per_h": total,
        "shared_capacity_l_per_h": shared,
        "proposal": proposal,
        "diagnostic_confirmed": confirmed,
        "plc_acknowledged": False,
        "reasons": reasons,
        "hardware_command": False,
        "execution_authorized": False,
    }


def _acid_pump_review(plan, settings, meters, gateway):
    """Read-only sizing evidence for a dedicated acid channel, not an executable setpoint."""
    receipt = plan["delivery"].get("acid_receipt") or {}
    handoff = _industrial_acid_handoff(plan)
    profile = settings.profile
    channel = profile.ph_reagent_channels.get("acid")
    reagent = profile.ph_reagents.get("acid")
    result = {
        "status": "blocked",
        "channel": channel,
        "target_ph": receipt.get("target_ph"),
        "planned_liters": receipt.get("independent_dose_liters"),
        "acid_receipt_fingerprint": receipt.get("fingerprint"),
        "nominal_flow_l_per_h": None,
        "measured_liters": None,
        "hardware_command": False,
        "execution_authorized": False,
        "reasons": [],
    }
    reasons = result["reasons"]
    try:
        verify_prepared_acid_receipt(plan, settings.acid_receipt_fingerprint)
    except ValueError:
        reasons.append("acid_receipt_confirmation_required")
    if not settings.communication_ok or settings.previous_stop_latched:
        reasons.append("acid_session_stopped_or_disconnected")
    if settings.profile_fingerprint != profile.descriptor()["fingerprint"]:
        reasons.append("equipment_profile_changed")
    if settings.gateway_frame is not None and (gateway is None or not gateway["accepted"]):
        reasons.append("acid_gateway_evidence_invalid")
    if (
        not plan["complete"]
        or not plan["exportable"]
        or not handoff
        or handoff["status"] != "upstream_inventory_reconciled"
    ):
        reasons.append("acid_requires_upstream_recipe_reconciliation")
    if plan["mode"] == "direct" or settings.main_flow_basis != "carrier":
        reasons.append("acid_not_a_separate_carrier_stream")
    if channel is None or reagent is None or channel in {tank["id"] for tank in plan["tanks"]}:
        reasons.append("dedicated_acid_channel_required")
    declaration = receipt.get("product") or {}
    density = declaration.get("density_g_ml")
    concentration = declaration.get("concentration_wt_percent")
    if (
        reagent is None
        or reagent.chemical != declaration.get("chemical")
        or density is None
        or concentration is None
        or reagent.density_kg_l is None
        or not math.isclose(reagent.density_kg_l, density, rel_tol=1e-6)
        or not math.isclose(reagent.concentration_wt_percent, concentration, rel_tol=1e-6)
    ):
        reasons.append("acid_product_declaration_mismatch_or_unsupported")
    if receipt.get("route") != "independent" or not receipt.get("independent_dose_liters"):
        reasons.append("acid_separate_volume_unreconciled")
    main = meters.get("main", {})
    acid = meters.get(channel, {})
    if any(
        row.get("status") != "valid" or row.get("counter_status") != "calculated_from_counter" for row in (main, acid)
    ):
        reasons.append("acid_flow_and_counter_evidence_required")
    mode = settings.mode_settings
    observations = process_observations(settings)
    required = ("ph_inlet", "ph", "temperature_inlet", "temperature")
    result["observations"] = {key: observations.get(key) for key in required}
    timestamps = []
    for key in required:
        reading = getattr(mode, key + "_reading")
        limit = getattr(mode, key + "_limit")
        valid = observations.get(key, {}).get("status") == "valid"
        if not valid or limit is None or not limit.contains(reading.value):
            reasons.append(f"{key}:acid_sensor_or_limit_invalid")
        elif key.startswith("temperature") and not 5 <= reading.value <= 45:
            reasons.append(f"{key}:acid_temperature_outside_model_range")
        else:
            timestamps.append(reading.sampled_at_s)
    if settings.max_channel_skew_s is None:
        reasons.append("acid_sample_skew_limit_required")
    elif len(timestamps) == 4 and main.get("status") == acid.get("status") == "valid":
        timestamps.extend((main["sampled_at_s"], acid["sampled_at_s"]))
        if max(timestamps) - min(timestamps) > settings.max_channel_skew_s:
            reasons.append("acid_samples_not_coherent")
    if settings.gateway_frame is not None:
        binding = profile.ble_binding
        if binding is None or not set(required) <= set(binding.process_sensors):
            reasons.append("acid_signed_four_sensor_mapping_required")
    if not reasons:
        result["measured_liters"] = acid["session_volume_m3"] * 1000
        result["status"] = "inventory_reviewed_no_command"
    return result


def acid_sensor_evidence(profile, sensors, meters, now, max_age, source, max_skew=None):
    """Common C16.3 evidence review for the existing wired, gateway and preview paths."""
    module = profile.chemistry_module
    channel = profile.ph_reagent_channels.get("acid")
    names = ("ph_inlet", "ph", "temperature_inlet", "temperature")
    reasons = []
    times = []
    rows = {}
    limit = module.acid_sensor_max_skew_s if module is not None else None
    if limit is None:
        reasons.append("acid_sensor_policy_not_declared")
    elif max_skew is not None:
        limit = min(limit, max_skew)
    for name in names:
        declaration = module.sensors.get(name) if module is not None else None
        observation = sensors.get(name, {})
        value = observation.get("value")
        stamp = observation.get("sampled_at_s")
        unit = "°C" if name.startswith("temperature") else "pH"
        valid = (
            observation.get("status") == "valid"
            and observation.get("quality") == "good"
            and observation.get("unit") == unit
            and value is not None
            and stamp is not None
            and 0 <= now - stamp <= max_age
        )
        if source == "local_plc_read" and observation.get("sample_time_source") != "plc":
            valid = False
            reasons.append(f"{name}:plc_timestamp_required")
        if declaration is None:
            valid = False
            reasons.append(f"{name}:sensor_identity_or_calibration_missing")
        elif observation.get("status") == "outside_declared_calibration" or (
            valid and not declaration.minimum <= value <= declaration.maximum
        ):
            valid = False
            reasons.append(f"{name}:outside_declared_calibration")
        if not valid:
            reasons.append(f"{name}:acid_sensor_evidence_invalid")
        else:
            times.append(stamp)
        rows[name] = {
            "declaration": declaration.model_dump(mode="json") if declaration is not None else None,
            "observation": observation if valid else {**observation, "value": None, "status": "invalid_or_unverified"},
            "accepted": valid and declaration is not None,
        }
    meter_rows = {}
    for key in ("main", channel):
        calibration = profile.flowmeters.get(key)
        meter = meters.get(key, {})
        counter = meter.get("counter") or {}
        stamp = meter.get("sampled_at_s")
        counter_time = counter.get("sampled_at_s")
        if (
            calibration is None
            or calibration.meter_id is None
            or calibration.pulses_per_liter is None
            or meter.get("status") != "valid"
            or meter.get("counter_status") != "calculated_from_counter"
            or stamp is None
            or not 0 <= now - stamp <= max_age
        ):
            reasons.append(f"{key}:acid_meter_or_counter_invalid")
        else:
            times.append(stamp)
        if source == "local_plc_read" and meter.get("sample_time_source") != "plc":
            reasons.append(f"{key}:plc_timestamp_required")
        if source in ("local_plc_read", "signed_gateway_read", "supplied_gateway_frame"):
            if (
                counter_time is None
                or counter.get("quality") != "good"
                or counter.get("event") != "normal"
                or counter.get("sequence") is None
                or not 0 <= now - counter_time <= max_age
            ):
                reasons.append(f"{key}:timestamped_counter_evidence_required")
            else:
                times.append(counter_time)
        meter_rows[key or "acid"] = meter
    skew = max(times) - min(times) if times else None
    if limit is not None and skew is not None and skew > limit:
        reasons.append("acid_sensor_and_meter_skew_exceeded")
    return {
        "schema_version": 1,
        "status": "blocked" if reasons else "evidence_complete",
        "source": source,
        "profile_fingerprint": profile.descriptor()["fingerprint"],
        "module_id": module.module_id if module is not None else None,
        "sensors": rows,
        "meters": meter_rows,
        "sample_skew_s": skew,
        "maximum_skew_s": limit,
        "reasons": list(dict.fromkeys(reasons)),
        "hardware_command": False,
        "execution_authorized": False,
    }


def review_session_acid(plan, settings, observation_meters, gateway, reasons):
    """Combine the existing acid capacity and sensor evidence, retaining authentication gates."""
    acid_review = _acid_pump_review(plan, settings, observation_meters, gateway)
    capacity = _acid_capacity_review(plan, settings, observation_meters, gateway, reasons)
    acid_review["capacity_review"] = capacity
    acid_review["sensor_evidence"] = acid_sensor_evidence(
        settings.profile,
        process_observations(settings),
        observation_meters,
        settings.evaluated_at_s,
        settings.max_sample_age_s,
        "supplied_gateway_frame" if gateway is not None else "supplied_observations_only",
        settings.max_channel_skew_s,
    )
    if gateway is not None and (
        not gateway["accepted"]
        or not gateway["device_authentication_verified"]
        or "mixed_gateway_process_observations" in reasons
    ):
        evidence = acid_review["sensor_evidence"]
        evidence["status"] = "blocked"
        evidence["reasons"].append("acid_signed_gateway_authentication_required")
        for sensor in evidence["sensors"].values():
            sensor["accepted"] = False
            sensor["observation"].update(value=None, status="invalid_or_unverified")
    acid_review["nominal_flow_l_per_h"] = capacity["nominal_flow_l_per_h"]
    return acid_review
