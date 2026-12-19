"""Read-only injection feedback and measured material-quantity reconstruction."""

import math


def _compare(channel, actual_m3_h, target, tolerance):
    actual = actual_m3_h * 1000
    difference = actual - target
    percent = 100 * (difference / target) if target > 0 else None
    if not all(math.isfinite(value) for value in (actual, difference)) or (
        percent is not None and not math.isfinite(percent)
    ):
        raise ValueError(f"Nonfinite comparison for channel {channel}")
    within = (
        actual == 0
        if percent is None
        else abs(percent) <= tolerance or math.isclose(abs(percent), tolerance, rel_tol=1e-12, abs_tol=1e-12)
    )
    return {
        "channel_id": channel,
        "actual_l_per_h": actual,
        "target_l_per_h": target,
        "difference_l_per_h": difference,
        "difference_percent": percent,
        "status": "within_tolerance" if within else ("under_injection" if difference < 0 else "over_injection"),
    }


def _session_material_amounts(plan, meters, settings, fingerprint):
    """Calculated product quantities, not a sensor measurement of dissolved ions."""
    if plan["mode"] == "direct":
        return {"direct": {"status": "not_applicable_finished_solution", "materials": []}}
    result = {}
    identity_changed = {
        name for finding in plan["findings"] if finding["code"] == "material_changed" for name in finding["materials"]
    }
    for tank in plan["tanks"]:
        channel = tank["id"]
        meter = meters[channel]
        prepared = tank.get("prepared")
        volume = meter["session_volume_m3"]
        materials = []
        if not settings.communication_ok or settings.profile_fingerprint != fingerprint:
            status = "observation_context_invalid"
        elif meter["counter_status"] != "calculated_from_counter" or volume is None:
            status = "counter_volume_unavailable"
        elif prepared is None:
            status = "prepared_concentration_not_declared"
        elif any(item["name"] in identity_changed for item in tank["ingredients"]):
            status = "material_identity_changed"
        else:
            status = "calculated_from_declared_concentration_and_counter"
            for item in tank["ingredients"]:
                concentration = prepared["amounts_per_l"][item["name"]]
                amount = concentration * (volume * 1000)
                if not math.isfinite(amount):
                    status = "nonfinite_product_amount"
                    materials = []
                    break
                materials.append(
                    {
                        "name": item["name"],
                        "concentration_per_l": concentration,
                        "amount": amount,
                        "unit": item["unit"],
                    }
                )
        result[channel] = {"status": status, "materials": materials}
    return result


def _proportional_contract(settings, meters, targets, reasons):
    """Recipe-derived ratio data for a local PLC, never an executable program."""
    if reasons or targets is None or settings.mode_settings.mode != "proportional":
        return None
    main_flow = meters["main"]["flow_m3_h"]
    if main_flow is None or main_flow <= 0:
        return None
    capacity = targets["simultaneous_capacity"]
    factor = targets["input_flow_l_per_h"] / targets["final_flow_l_per_h"] / 1000
    return {
        "schema_version": 1,
        "preparation_fingerprint": targets["controller_draft"]["preparation_fingerprint"],
        "equipment_profile_fingerprint": settings.profile_fingerprint,
        "main_flow_basis": settings.main_flow_basis,
        "main_flow_m3_h": main_flow,
        "minimum_main_flow_m3_h": settings.minimum_main_flow_m3_h,
        "calibrated_main_flow_min_m3_h": capacity["min_final_flow_l_per_h"] * factor
        if capacity["min_final_flow_l_per_h"] is not None
        else None,
        "calibrated_main_flow_max_m3_h": capacity["max_final_flow_l_per_h"] * factor
        if capacity["max_final_flow_l_per_h"] is not None
        else None,
        "shared_capacity_l_per_h": capacity["declared_max_flow_l_per_h"],
        "channels": {
            row["channel_id"]: {
                "target_l_per_m3_main": row["required_flow_l_per_h"] / main_flow,
                "target_l_per_h": row["required_flow_l_per_h"],
                "required_liters": row["required_liters"],
                "available_liters": row["available_liters"],
                "operating_point": row["operating_point"],
            }
            for row in targets["channels"]
        },
        "control_location": "local_plc_required",
        "requires_independent_plc_safety_acceptance": True,
        "hardware_command": False,
        "authorization": "not_authorized",
    }


def _session_feedback(settings, meters, targets, comparisons, reasons):
    """Read-only flow feedback, preserving the source recipe identity."""
    main = meters["main"]["flow_m3_h"]
    valid = not reasons and targets is not None
    rows = {}
    for row in comparisons if valid else ():
        channel = row["channel_id"]
        rows[channel] = {
            **row,
            "target_l_per_m3_main": row["target_l_per_h"] / main if main else None,
            "actual_l_per_m3_main": row["actual_l_per_h"] / main if main else None,
            "sampled_at_s": meters[channel]["sampled_at_s"],
            "main_sampled_at_s": meters["main"]["sampled_at_s"],
            "consecutive_deviation_samples": int(row["status"] != "within_tolerance"),
            "observed_deviation_duration_s": 0.0,
            "sample_skew_s": abs(meters[channel]["sampled_at_s"] - meters["main"]["sampled_at_s"]),
        }
    context_valid = (
        settings.communication_ok and settings.profile_fingerprint == settings.profile.descriptor()["fingerprint"]
    )
    volumes = {
        channel: {
            "volume_m3": meter["session_volume_m3"] if context_valid else None,
            "counter_status": meter["counter_status"] if context_valid else "observation_context_invalid",
            "sampled_at_s": meter["sampled_at_s"],
            "counter_sampled_at_s": meter["counter"].get("sampled_at_s") if meter["counter"] is not None else None,
            "volume_unit": "m³",
        }
        for channel, meter in meters.items()
    }
    if context_valid and targets is not None:
        for target in targets["channels"]:
            channel = target["channel_id"]
            opening = target["available_liters"]
            cumulative = volumes[channel]["volume_m3"]
            if opening is not None and cumulative is not None:
                volumes[channel]["remaining_inventory_liters"] = max(0.0, opening - 1000 * cumulative)
                volumes[channel]["inventory_shortfall_liters"] = max(0.0, 1000 * cumulative - opening)
    status = "unavailable"
    if valid and rows:
        status = (
            "within_tolerance" if all(row["status"] == "within_tolerance" for row in rows.values()) else "deviation"
        )
    return {
        "session_id": settings.session_id,
        "evaluated_at_s": settings.evaluated_at_s,
        "main_flow_m3_h": main if valid else None,
        "main_flow_basis": settings.main_flow_basis,
        "preparation_fingerprint": targets["controller_draft"]["preparation_fingerprint"] if valid else None,
        "channels": rows,
        "session_volumes": volumes,
        "status": status,
        "stability": "not_established_from_single_sample",
        "consecutive_within_tolerance_samples": int(status == "within_tolerance"),
        "observed_within_tolerance_duration_s": 0.0,
        "control_location": "local_plc_required",
        "hardware_command": False,
    }


def extend_feedback_history(report, previous, max_gap_s):
    """Count only independently newer, coherent, consecutive measured observations."""
    current = report["feedback"]
    if previous is None or report["stop_required"] or previous["stop_required"]:
        return
    before = previous["feedback"]
    gap = current["evaluated_at_s"] - before["evaluated_at_s"]
    if (
        not 0 < gap <= max_gap_s
        or not current["channels"]
        or set(current["channels"]) != set(before["channels"])
        or current["preparation_fingerprint"] != before["preparation_fingerprint"]
        or current["session_id"] != before["session_id"]
        or report["equipment_profile_fingerprint"] != previous["equipment_profile_fingerprint"]
        or current["main_flow_basis"] != before["main_flow_basis"]
    ):
        return
    if any(
        not 0 < row["sampled_at_s"] - before["channels"][channel]["sampled_at_s"] <= max_gap_s
        or not 0
        < row["main_sampled_at_s"] - before["channels"][channel].get("main_sampled_at_s", math.inf)
        <= max_gap_s
        for channel, row in current["channels"].items()
    ):
        return
    coherent_elapsed = gap
    for channel, row in current["channels"].items():
        prior = before["channels"][channel]
        elapsed = min(
            row["sampled_at_s"] - prior["sampled_at_s"], row["main_sampled_at_s"] - prior["main_sampled_at_s"]
        )
        coherent_elapsed = min(coherent_elapsed, elapsed)
        if row["status"] == prior["status"] and row["status"] != "within_tolerance":
            row["consecutive_deviation_samples"] = prior.get("consecutive_deviation_samples", 1) + 1
            row["observed_deviation_duration_s"] = prior.get("observed_deviation_duration_s", 0) + elapsed
    if current["status"] == before["status"] == "within_tolerance":
        current["consecutive_within_tolerance_samples"] = before.get("consecutive_within_tolerance_samples", 1) + 1
        current["observed_within_tolerance_duration_s"] = (
            before.get("observed_within_tolerance_duration_s", 0) + coherent_elapsed
        )
        current["stability"] = "two_consecutive_samples_within_tolerance"
    elif current["status"] == "deviation":
        current["stability"] = "deviation_observed"


def _feedback_sample_skew(settings, meters):
    if settings.max_channel_skew_s is None:
        return []
    valid = [meter["sampled_at_s"] for meter in meters.values() if meter["status"] == "valid"]
    reasons = []
    if valid and len(valid) == len(meters) and max(valid) - min(valid) > settings.max_channel_skew_s:
        reasons.append("channel_sample_skew_exceeds_declared_limit")
    counter_times = [
        meter["counter"]["sampled_at_s"]
        for meter in meters.values()
        if meter["counter_status"] == "calculated_from_counter" and meter["counter"].get("sampled_at_s") is not None
    ]
    if counter_times and max(valid + counter_times) - min(valid + counter_times) > settings.max_channel_skew_s:
        reasons.append("counter_sample_skew_exceeds_declared_limit")
    return reasons
