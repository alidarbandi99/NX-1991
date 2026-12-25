"""Fixed-volume budgets and diagnostic flow targets for offline review."""

import math

from ..snapshot_identity import snapshot_fingerprint
from .industrial_control import bounded_ec_targets
from .injection_control import (
    ModeSettings,
    _process_sample_coherent,
    _valid_ec_reading,
    _valid_ph_reading,
    process_observations,
)


class ReviewMode(ModeSettings):
    """Volume-only mode settings."""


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
    if mode.industrial_review:
        reading = mode.temperature_reading
        temperature = {"status": "not_measured", "control_reference_c": 25,
                       "measured_c": None, "estimated_ec_mS_cm": None, "estimate_not_measurement": True}
        report["water_temperature"] = temperature
        if reading is not None:
            if not reading.fresh(settings, "°C") or not _process_sample_coherent(settings, meters, reading):
                temperature["status"] = "invalid_or_stale"
            else:
                temperature["measured_c"] = reading.value
                estimate = plan.get("temperature_estimates", {}).get(str(reading.value))
                if not 5 <= reading.value <= 45:
                    temperature["status"] = "outside_model_range"
                elif estimate is None:
                    temperature["status"] = "estimate_unavailable"
                else:
                    temperature.update(status="estimated", estimated_ec_mS_cm=estimate)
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
        evidence = plan.get("evidence") or {}
        provisional = not evidence.get("water_verified")
        coverage_review = not evidence.get("coverage_complete")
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
    if mode.ec_adjustment is not None:
        if mode.mode not in ("target_ec", "hybrid") or targets is None or reasons:
            reasons.append("ec_adjustment_requires_valid_mode_and_evidence")
        elif (
            ec.sampled_at_s < mode.ec_adjustment.last_change_at_s
            and settings.evaluated_at_s - mode.ec_adjustment.last_change_at_s >= mode.ec_adjustment.mixing_delay_s
        ):
            reasons.append("ec_reading_predates_last_change")
            report["ec"]["review_required"] = True
        elif not _process_sample_coherent(settings, meters, ec):
            reasons.append("ec_flow_sample_skew_exceeds_declared_limit")
            report["ec"]["review_required"] = True
        elif report["ec"]["coverage_review_required"]:
            reasons.append("ec_model_coverage_requires_review")
            report["ec"]["review_required"] = True
        elif report["ec"]["water_calculation_provisional"]:
            reasons.append("ec_water_evidence_requires_review")
            report["ec"]["review_required"] = True
        elif not _ec_flow_feedback_ready(settings, meters, targets, mode.ec_adjustment):
            reasons.extend(["ec_actual_flow_requires_review", "ec_adjustment_outside_approved_limits"])
            report["ec"]["review_required"] = True
            report["ec"]["correction"] = "not_authorized_actual_flow_deviation"
        else:
            try:
                correction = bounded_ec_targets(plan, settings, targets, ec.value, target, mode.ec_adjustment)
                factor = correction["nominal_final_flow_l_per_h"] / correction["corrected_final_flow_l_per_h"]
                water, fertilizer = evidence["water"], evidence["fertilizer"]
                values = {k: (water.get(k, 0) + fertilizer.get(k, 0) * correction["multiplier"]) * factor
                          for k in water.keys() | fertilizer.keys()}
                if not all(map(math.isfinite, values.values())):
                    raise ValueError("Nonfinite projection")
                corrected = {"elements_mg_per_l": values}
                correction["session_budget"] = _ec_session_budget(plan, meters, targets, correction, mode.ec_adjustment)
                violations = []
                for key, bounds in mode.ec_adjustment.nutrient_bounds_mg_per_l.items():
                    value = corrected["elements_mg_per_l"].get(key, 0.0)
                    known = key in water and key in fertilizer and bool(bounds)
                    if not known or not bounds.get("minimum", 0.0) <= value <= bounds.get("maximum", math.inf):
                        violations.append(key)
                if violations:
                    report["ec"]["review_required"] = True
                    report["ec"]["blocked_nutrients"] = sorted(violations)
                    report["ec"]["correction"] = "nutrient_bounds_unverified_or_exceeded"
                    return report, ["ec_nutrient_bounds_require_review"]
                correction["estimated_solution"] = corrected
                report["ec_adjustment"] = correction
                report["pump_setpoints"] = correction["pump_setpoints"]
                report["effective_flow_targets_l_per_h"] = correction["corrected_flow_l_per_h"]
                report["automatic_correction_allowed"] = correction["decision"] == "bounded_candidate"
                report["ec"]["correction"] = "bounded_ratio_preserving_candidate"
                report["ec"]["candidate_requires_operator_review"] = True
            except (ValueError, OverflowError) as exc:
                reasons.append("ec_adjustment_outside_approved_limits")
                report["ec"]["review_required"] = True
                report["ec"]["correction"] = "not_authorized_limits_or_evidence"
                report["ec"]["correction_detail"] = str(exc)
    if targets is not None and not reasons and mode.ec_adjustment is None:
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


def _ec_flow_feedback_ready(settings, meters, targets, policy):
    """Do not attribute a delivery error to EC chemistry or change nutrient ratios."""
    for row in targets["channels"]:
        meter = meters.get(row["channel_id"], {})
        flow = meter.get("flow_m3_h")
        if meter.get("status") != "valid" or flow is None:
            return False
        actual = flow * 1000
        expected = row["required_flow_l_per_h"] * policy.previous_multiplier
        if not math.isfinite(actual) or not math.isfinite(expected):
            return False
        tolerance = expected * settings.tolerance_percent / 100
        if abs(actual - expected) > tolerance and not math.isclose(
            abs(actual - expected), tolerance, rel_tol=1e-12, abs_tol=1e-12
        ):
            return False
    return bool(targets["channels"])


def _ec_session_budget(plan, meters, targets, correction, policy):
    """Bound the projected total dose using measured cumulative carrier and stock volume."""
    main = meters["main"]["session_volume_m3"]
    water_target = plan["delivery"]["carrier_water_liters"]
    if main is None or main * 1000 >= water_target:
        raise ValueError("EC correction requires remaining carrier-water evidence")
    remaining_fraction = (water_target - main * 1000) / water_target
    budget = {}
    for row in targets["channels"]:
        channel = row["channel_id"]
        observed = meters[channel]["session_volume_m3"]
        opening = row["available_liters"]
        if observed is None or opening is None:
            raise ValueError("EC correction requires measured channel inventory consumption")
        delivered = observed * 1000
        projected = delivered + row["required_liters"] * remaining_fraction * correction["multiplier"]
        allowed = min(opening, row["required_liters"] * policy.maximum_multiplier)
        if not math.isfinite(projected) or (
            projected > allowed and not math.isclose(projected, allowed, rel_tol=1e-9, abs_tol=1e-9)
        ):
            raise ValueError("EC correction exceeds total session dose or stock inventory")
        budget[channel] = {
            "delivered_liters": delivered,
            "projected_total_liters": projected,
            "maximum_total_liters": allowed,
        }
    return budget


