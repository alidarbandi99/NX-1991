"""Canonical preparation identity, recorded EC evidence and non-executable acid receipt."""

from __future__ import annotations

import copy
import hashlib
import json
import math
from datetime import date, datetime, timezone

from ..snapshot_identity import snapshot_fingerprint
from .chemistry import material_fingerprint as material_fingerprint
from .solution_equilibrium import number


def preparation_snapshot(plan):
    """Canonical stock preparation identity owned by Nutrition."""
    materials = [
        {key: item[key] for key in ("name", "unit", "assignment", "recipe_amount", "stock_amount_per_l")}
        for item in plan["ingredients"]
    ]
    preparation = {
        "mode": plan["mode"],
        "final_volume_liters": plan["liters"],
        "settings": {key: value for key, value in plan["settings"].items() if key != "manual_ec_measurements"},
        "materials": materials,
    }
    return preparation


def preparation_ec_report(plan, settings, fertilizers):
    """Bind optional manual observations to this preparation, not to an executable control request."""
    scopes = [tank["id"] for tank in plan["tanks"]] + ["final"]
    identity = snapshot_fingerprint(
        {
            "preparation": preparation_snapshot(plan),
            "materials": {
                item["name"]: material_fingerprint(fertilizers[item["name"]]) for item in plan["ingredients"]
            },
            "elements": plan["final_solution"]["elements_mg_per_l"],
        }
    )
    recorded = settings.manual_ec_measurements
    valid = (
        recorded is not None
        and recorded.preparation_fingerprint == identity
        and set(recorded.values_mS_cm_at_25) <= set(scopes)
    )
    # Adapted from FlahaX irrigation_ec.compare_measured_ec (Apache-2.0).
    # Only the reconstructed final solution shares this measurement basis.
    comparison = None
    if valid and "final" in recorded.values_mS_cm_at_25:
        ec = plan["final_solution"].get("ec") or {}
        predicted = ec.get("ec_mS_per_cm", {}).get("25.0")
        measured = recorded.values_mS_cm_at_25["final"]
        if (
            predicted is not None and math.isfinite(predicted) and predicted >= 0
            and ec.get("coverage", {}).get("ignored_ions") == []
        ):
            delta = measured - predicted
            percent = delta / predicted * 100 if predicted else None
            comparison = {
                "predicted_ec25_ms_cm": predicted,
                "measured_ec25_ms_cm": measured,
                "difference_ms_cm": delta,
                "relative_difference_percent": percent if percent is not None and math.isfinite(percent) else None,
                "method": ec.get("method"),
            }
    return {
        **({"final_ec_comparison": comparison} if comparison is not None else {}),
        "preparation_fingerprint": identity,
        "scopes": scopes,
        "status": "recorded" if valid else "stale" if recorded is not None else "not_recorded",
        "values_mS_cm_at_25": recorded.values_mS_cm_at_25 if valid else {},
        "temperature_basis_c": 25,
        "source": "operator_entered",
        "live_measurement": False,
        "hardware_command": False,
    }


def prepared_acid_receipt(plan):
    """C16.1: receive upstream evidence without equipment or a second acid calculation."""
    delivery = plan["delivery"]
    advice = delivery.get("irrigation_acid") or {}
    settings = plan["settings"]
    declaration = advice.get("product_declaration") or settings.get("irrigation_acid") or {}
    accounting = delivery.get("acid_accounting")
    name = advice.get("matched_solver_product")
    amount = advice.get("delivered_product_ml") if advice.get("status") == "estimated" else None
    target = advice.get("target_ph", (settings.get("irrigation_acid") or {}).get("target_ph"))
    material = next((row for row in plan["ingredients"] if row["name"] == name), None)
    balance = (plan.get("final_solution") or {}).get("contribution_balance") or {}
    sources = balance.get("material_sources", {})
    treatments = {
        scope: reading["water_treatment"]
        for scope, reading in delivery.get("manual_ph", {}).items()
        if "water_treatment" in reading
    }
    reasons = []
    route = "unknown"
    independent_liters = None
    if not plan["complete"] or not plan["exportable"]:
        reasons.append("preparation_not_ready")
    if accounting is None or accounting["requires_review"]:
        reasons.append("upstream_reconciliation_required")
    if target is None:
        reasons.append("target_ph_unknown")
    if amount is None:
        reasons.append("volumetric_dose_unknown")
        if not settings.get("irrigation_acid") and treatments and accounting and not accounting["requires_review"]:
            route = "direct_preparation" if plan["mode"] == "direct" else "stock_preparation"
    elif amount == 0:
        route = "zero"
        independent_liters = 0.0
    elif (
        material is None
        or material["unit"] != "mL"
        or sources.get(name, {}).get("role") != "ph_adjuster"
        or not balance.get("balanced")
        or material["assignment"] != "separate"
        or not math.isclose(
            material.get("separate_delivery_ml", material["recipe_amount"]), amount, rel_tol=1e-8, abs_tol=1e-9
        )
    ):
        reasons.append("acid_placement_or_identity_unreconciled")
    elif plan["mode"] == "direct":
        route = "direct_preparation"
        independent_liters = 0.0
    else:
        route = "independent"
        independent_liters = amount / 1000
    if reasons:
        independent_liters = None
    body = {
        "schema_version": 1,
        "preparation_fingerprint": snapshot_fingerprint(preparation_snapshot(plan)),
        "status": "blocked" if reasons else "received",
        "target_ph": target,
        "product": declaration,
        "product_name": name,
        "product_fingerprint": settings.get("material_fingerprints", {}).get(name),
        "alkalinity_basis": advice.get("alkalinity_basis"),
        "water_evidence": (settings.get("carrier_temperature") or {}).get("chemistry_evidence"),
        "source_water": settings.get("source_water"),
        "carrier_liters": delivery["carrier_water_liters"],
        "final_liters": plan["liters"],
        "upstream_dose_liters": amount / 1000 if amount is not None else None,
        "independent_dose_liters": independent_liters,
        "route": route,
        "stock_treatments": treatments,
        "placements": [
            {
                "name": item["name"],
                "assignment": item["assignment"],
                "unit": item["unit"],
                "recipe_amount": item["recipe_amount"],
                "stock_water_treatment_ml": item.get("stock_water_treatment_ml"),
                "separate_delivery_ml": item.get("separate_delivery_ml"),
            }
            for item in plan["ingredients"]
            if sources.get(item["name"], {}).get("role") == "ph_adjuster"
        ],
        "accounting": accounting,
        "reasons": reasons,
        "hardware_command": False,
        "execution_authorized": False,
    }
    return {**body, "fingerprint": snapshot_fingerprint(body)}


def verify_prepared_acid_receipt(plan, expected_fingerprint):
    """Confirm a reconciled receipt against the current preparation, never authorize hardware."""
    receipt = plan["delivery"].get("acid_receipt")
    if receipt is None or receipt["status"] != "received":
        raise ValueError("Prepared acid receipt is unavailable or blocked")
    if receipt["fingerprint"] != expected_fingerprint or prepared_acid_receipt(plan) != receipt:
        raise ValueError("Prepared acid receipt changed; review the current recipe")
    return receipt["fingerprint"]


# Adapted from FlahaX stock_evidence, ph_evidence and batch_stability.
# Copyright 2026 Flaha, Rafat A. Al Khashan. Apache-2.0.
# Use the current Nutrition plan and report observations only, without release authority.
def required_text(record, key):
    """The record's value for ``key``, which must be a nonempty string."""
    value = record.get(key)
    if not isinstance(value, str) or not value.strip():
        raise ValueError(f"{key} requires a nonempty string")
    return value


def check_record(record, today, temperature):
    """Check the fields every stock evidence record carries, and return its dates."""
    if not isinstance(record, dict):
        raise ValueError("Record must be an object")
    for key in ("record_id", "source", "method"):
        required_text(record, key)
    dates = []
    for key in ("measured_on", "valid_until"):
        raw = required_text(record, key)
        parsed = date.fromisoformat(raw)
        if parsed.isoformat() != raw:
            raise ValueError(f"{key} must use YYYY-MM-DD")
        dates.append(parsed)
    if not dates[0] <= today <= dates[1]:
        raise ValueError("Record is future-dated, expired or has reversed dates")
    if number(record.get("temperature_c"), "temperature_c") != temperature:
        raise ValueError("Record temperature does not match the recipe")
    if record.get("uncertainty_basis") != "total_bound_through_valid_until":
        raise ValueError("A total error bound valid through expiry is required")


def within_bound(value, limit):
    # Only floating-point arithmetic allowance, not a relaxed physical
    # bound.
    """Whether ``value`` is within ``limit``, allowing only floating-point rounding."""
    return value <= limit + 1e-12 * max(1, abs(limit))


def _timestamp(record, key, now):
    raw = required_text(record, key)
    value = datetime.fromisoformat(raw.replace("Z", "+00:00"))
    if value.tzinfo is None or value.utcoffset() is None:
        raise ValueError(f"{key} must include a timezone")
    value = value.astimezone(timezone.utc)
    if value > now or value.date().isoformat() != record["measured_on"]:
        raise ValueError(f"{key} is future-dated or disagrees with measured_on in UTC")
    return value


def check_batch_ph(recipe, evidence, fingerprint, vessel_id, other_ids):
    """Require contained pH error interval and applicable, chronological
    records.
    """
    check = {"status": "missing" if evidence is None else "failed"}
    if evidence is None:
        return check, {"code": "missing_batch_ph_evidence"}
    now = datetime.now(timezone.utc)
    try:
        if not isinstance(evidence, dict) or set(evidence) != {
            "assignment",
            "calibration",
            "measurement",
        }:
            raise ValueError("Batch pH requires assignment, calibration and measurement")
        assignment = evidence["assignment"]
        keys = {
            "batch_id",
            "vessel_id",
            "meter_id",
            "electrode_id",
            "calibration_record_id",
            "measurement_record_id",
        }
        if not isinstance(assignment, dict) or set(assignment) != keys:
            raise ValueError("Batch pH assignment is incomplete")
        for key in keys:
            required_text(assignment, key)
        if assignment["vessel_id"] != vessel_id:
            raise ValueError("pH measurement vessel does not match final-volume assignment")
        calibration, measurement = evidence["calibration"], evidence["measurement"]
        base = {
            "record_id",
            "source",
            "method",
            "measured_on",
            "valid_until",
            "temperature_c",
            "uncertainty_basis",
            "meter_id",
            "electrode_id",
        }
        calibration_fields = {
            "calibrated_at",
            "ph_min",
            "ph_max",
            "maximum_absolute_bias_ph",
            "absolute_uncertainty_ph",
            "coverage",
            "buffers",
        }
        measurement_fields = {
            "measured_at",
            "batch_id",
            "vessel_id",
            "calibration_record_id",
            "preparation_fingerprint",
            "indicated_ph",
            "additional_uncertainty_ph",
            "application",
        }
        for row, extra, identity_key in (
            (calibration, calibration_fields, "calibration_record_id"),
            (measurement, measurement_fields, "measurement_record_id"),
        ):
            check_record(row, now.date(), recipe["temperature_c"])
            if set(row) != base | extra:
                raise ValueError("Unexpected or missing pH record fields")
            if row["record_id"] != assignment[identity_key] or row["record_id"] in other_ids:
                raise ValueError("pH record ID mismatched or reused")
            for key in ("meter_id", "electrode_id"):
                if row.get(key) != assignment[key]:
                    raise ValueError("Meter or electrode does not match assignment")
        if calibration["record_id"] == measurement["record_id"]:
            raise ValueError("Calibration and measurement require distinct record IDs")
        calibrated_at = _timestamp(calibration, "calibrated_at", now)
        measured_at = _timestamp(measurement, "measured_at", now)
        if measured_at < calibrated_at:
            raise ValueError("Batch pH reading predates its calibration")
        for key in ("batch_id", "vessel_id", "calibration_record_id"):
            if measurement.get(key) != assignment[key]:
                raise ValueError("Batch, vessel or calibration reference does not match")
        if fingerprint is None or measurement.get("preparation_fingerprint") != fingerprint:
            raise ValueError("pH reading is not bound to these rounded preparation instructions")
        if measurement.get("application") != "final_mixed_batch_no_unaccounted_additions":
            raise ValueError(
                "Reading must describe the final mixed batch with all additions accounted"
            )
        low, high = recipe["ph_range"]
        cal_low, cal_high = (
            number(calibration.get("ph_min"), "ph_min"),
            number(calibration.get("ph_max"), "ph_max"),
        )
        if not 0 <= cal_low <= low <= high <= cal_high <= 14:
            raise ValueError("Calibration range does not cover the recipe pH interval")
        if calibration.get("coverage") != "entire_declared_range":
            raise ValueError("Calibration must bound errors throughout its stated pH range")
        buffers = calibration["buffers"]
        if not isinstance(buffers, list) or len(buffers) < 2:
            raise ValueError("At least two referenced calibration buffers are required")
        ph_values, refs = [], set()
        for buffer in buffers:
            if not isinstance(buffer, dict) or set(buffer) != {"reference", "certified_ph"}:
                raise ValueError(
                    "Each buffer requires reference and certified_ph at record temperature"
                )
            reference = required_text(buffer, "reference")
            ph = number(buffer.get("certified_ph"), "certified_ph")
            if reference in refs or ph > 14:
                raise ValueError("Invalid or duplicate buffer reference")
            refs.add(reference)
            ph_values.append(ph)
        if min(ph_values) > cal_low or max(ph_values) < cal_high or len(set(ph_values)) < 2:
            raise ValueError("Referenced buffers do not bracket the validated pH range")
        reading = number(measurement.get("indicated_ph"), "indicated_ph")
        if reading > 14:
            raise ValueError("pH reading outside supported range")
        bias = number(calibration.get("maximum_absolute_bias_ph"), "maximum_absolute_bias_ph")
        calibration_error = number(
            calibration.get("absolute_uncertainty_ph"), "absolute_uncertainty_ph"
        )
        batch_error = number(
            measurement.get("additional_uncertainty_ph"), "additional_uncertainty_ph"
        )
        total_error = bias + calibration_error + batch_error
        if not math.isfinite(total_error):
            raise ValueError("Combined pH uncertainty must be finite")
        lower, upper = reading - total_error, reading + total_error
        check.update(
            **assignment,
            preparation_fingerprint=fingerprint,
            indicated_ph=reading,
            total_uncertainty_ph=total_error,
            measured_interval_ph=[lower, upper],
            required_interval_ph=[low, high],
        )
        if not within_bound(low, lower) or not within_bound(upper, high):
            raise ValueError("Measured batch pH uncertainty interval leaves the required pH range")
        check["status"] = "passed"
        return check, None
    except (ValueError, TypeError, KeyError, OverflowError, AttributeError) as exc:
        return check, {"code": "batch_ph_record_check_failed", "message": str(exc)}


def _time(raw, now):
    if not isinstance(raw, str):
        raise ValueError("Sampling timestamps must be timezone-qualified strings")
    value = datetime.fromisoformat(raw.replace("Z", "+00:00"))
    if value.tzinfo is None or value.utcoffset() is None:
        raise ValueError("Sampling timestamps require a timezone")
    value = value.astimezone(timezone.utc)
    if value > now:
        raise ValueError("Future observations are not measured evidence")
    return value


def _interval(record):
    if not isinstance(record, dict) or set(record) != {
        "value",
        "absolute_uncertainty",
        "instrument_id",
        "calibration_reference",
        "method",
        "source",
        "uncertainty_basis",
    }:
        raise ValueError("Each measurement requires value, bound and instrument/method provenance")
    for key in ("instrument_id", "calibration_reference", "method", "source"):
        required_text(record, key)
    if record["uncertainty_basis"] != "total_bounded_error":
        raise ValueError("Measurement errors must include bias and calibration uncertainty")
    value, error = (
        number(record.get("value"), "value"),
        number(record.get("absolute_uncertainty"), "absolute_uncertainty"),
    )
    if not math.isfinite(value + error):
        raise ValueError("Measurement interval must be finite")
    return max(0.0, value - error), value + error


def _assess_batch_stability(recipe, evidence, ph_records, ph_check_initial):
    """Review the recorded observation window using the reconstructed preparation, all observations and a
    complete schedule.
    """
    result = {
        "status": "unverified",
        "observations_within_limits": False,
        "failures": [],
        "observation_checks": [],
        "observed_hours": None,
        "records_sha256": None,
        "scope": "Observed clarity and dissolved Ca/P retention for this batch and "
        "recorded conditions only. No continuous-time, future-life or all-nutrient guarantee. "
        "Reports and calibration references are not independently authenticated.",
    }
    if evidence is None:
        result["failures"] = [{"code": "missing_stability_records"}]
        return result
    try:
        if not isinstance(evidence, dict) or set(evidence) != {
            "assignment",
            "policy",
            "protocol",
            "observations",
        }:
            raise ValueError(
                "Stability records require assignment, policy, protocol and observations"
            )
        encoded = json.dumps(evidence, sort_keys=True, allow_nan=False, separators=(",", ":"))
        result["records_sha256"] = hashlib.sha256(encoded.encode()).hexdigest()
        result["records"] = copy.deepcopy(evidence)
        assignment = evidence["assignment"]
        if not isinstance(assignment, dict) or set(assignment) != {
            "batch_id",
            "vessel_id",
            "preparation_fingerprint",
        }:
            raise ValueError(
                "Stability assignment requires batch, vessel and preparation fingerprint"
            )
        for key in assignment:
            required_text(assignment, key)
            if assignment[key] != ph_check_initial[key]:
                raise ValueError("Stability records do not match the assigned measured batch")
        policy = evidence["policy"]
        if not isinstance(policy, dict) or set(policy) != {
            "required_hours",
            "maximum_delay_hours",
            "maximum_turbidity_ntu",
            "minimum_retention_fraction",
            "initial_nutrient_relative_tolerance",
        }:
            raise ValueError("Specify all five stability acceptance policy fields")
        hours = policy["required_hours"]
        if (
            not isinstance(hours, list)
            or not 2 <= len(hours) <= 256
            or hours[0] != 0
            or any(
                isinstance(h, bool) or not isinstance(h, (int, float)) or not math.isfinite(h)
                for h in hours
            )
            or any(b <= a for a, b in zip(hours[:-1], hours[1:], strict=True))
        ):
            raise ValueError("Sampling schedule must start at zero and strictly increase")
        delay = number(policy.get("maximum_delay_hours"), "maximum_delay_hours")
        if delay >= min(b - a for a, b in zip(hours[:-1], hours[1:], strict=True)):
            raise ValueError("Sampling windows cannot overlap")
        turbidity_limit = number(policy.get("maximum_turbidity_ntu"), "maximum_turbidity_ntu")
        retention = number(
            policy.get("minimum_retention_fraction"), "minimum_retention_fraction", positive=True
        )
        initial_tolerance = number(
            policy.get("initial_nutrient_relative_tolerance"),
            "initial_nutrient_relative_tolerance",
        )
        if retention > 1 or initial_tolerance >= 1:
            raise ValueError("Retention must be <=1 and initial tolerance <1")
        protocol = evidence["protocol"]
        if not isinstance(protocol, dict) or set(protocol) != {
            "protocol_id",
            "source",
            "storage_conditions",
            "filter_pore_um",
            "dissolved_basis",
            "material_accounting",
            "turbidity_sample",
        }:
            raise ValueError("A complete observation and material-accounting protocol is required")
        for key in ("protocol_id", "source", "storage_conditions"):
            required_text(protocol, key)
        if number(protocol.get("filter_pore_um"), "filter_pore_um", positive=True) > 0.45:
            raise ValueError(
                "Dissolved analyses require a consistent filter of 0.45 micrometres or finer"
            )
        if protocol["turbidity_sample"] != "representative_unfiltered_batch":
            raise ValueError("Clarity must be measured on representative unfiltered batch samples")
        if (
            protocol["dissolved_basis"] != "filtered_elemental_Ca_and_total_dissolved_P"
            or protocol["material_accounting"] != "no_additions_withdrawals_count_as_loss"
        ):
            raise ValueError("Use a consistent filtered elemental basis and no replenishment")
        observations = evidence["observations"]
        if not isinstance(observations, list) or not 1 <= len(observations) <= 256:
            raise ValueError("Measured observations are required")
        now = datetime.now(timezone.utc)
        start = _time(ph_records["measurement"]["measured_at"], now)
        previous = None
        baseline = None
        seen_ids = set()
        measured_hours = []
        numeric_failures = []
        for index, row in enumerate(observations):
            if not isinstance(row, dict) or set(row) != {
                "observation_id",
                "sampled_at",
                "turbidity_ntu",
                "dissolved_calcium_mg_l",
                "dissolved_phosphorus_mg_l",
                "volume_litres",
                "ph_measurement",
            }:
                raise ValueError(
                    "Observation fields must include all measurements and sample time"
                )
            identity = required_text(row, "observation_id")
            if identity in seen_ids:
                raise ValueError("Duplicate observation IDs")
            seen_ids.add(identity)
            sampled = _time(row["sampled_at"], now)
            if (previous is not None and sampled <= previous) or (index == 0 and sampled != start):
                raise ValueError(
                    "Observations must increase from the verified initial pH sample time"
                )
            previous = sampled
            elapsed = (sampled - start).total_seconds() / 3600
            measured_hours.append(elapsed)
            ph_measurement = row["ph_measurement"]
            if (
                not isinstance(ph_measurement, dict)
                or _time(ph_measurement.get("measured_at"), now) != sampled
            ):
                raise ValueError(
                    "Each sampling time requires its own contemporaneous batch pH reading"
                )
            if index == 0 and ph_measurement != ph_records["measurement"]:
                raise ValueError("Baseline pH record must match the verified initial measurement")
            ph_assignment = dict(
                ph_records["assignment"], measurement_record_id=ph_measurement.get("record_id")
            )
            other_ids = {r["ph_measurement"]["record_id"] for r in observations[:index]}
            ph_check, ph_failure = check_batch_ph(
                recipe,
                {
                    "assignment": ph_assignment,
                    "calibration": ph_records["calibration"],
                    "measurement": ph_measurement,
                },
                assignment["preparation_fingerprint"],
                assignment["vessel_id"],
                other_ids,
            )
            turbidity = _interval(row["turbidity_ntu"])
            volume = _interval(row["volume_litres"])
            if volume[0] <= 0:
                raise ValueError("Measured volume lower bound must remain positive")
            mass = {}
            for element, key in (
                ("Ca", "dissolved_calcium_mg_l"),
                ("P", "dissolved_phosphorus_mg_l"),
            ):
                concentration = _interval(row[key])
                mass[element] = [concentration[0] * volume[0], concentration[1] * volume[1]]
                if not all(math.isfinite(v) for v in mass[element]):
                    raise ValueError("Dissolved nutrient mass interval must be finite")
            check = {
                "observation_id": identity,
                "hours": elapsed,
                "status": "passed",
                "turbidity_upper_ntu": turbidity[1],
                "dissolved_mass_mg": mass,
                "ph_check": ph_check,
                "retention_lower_bounds": {},
            }
            reasons = []
            if ph_failure is not None:
                reasons.append("batch_ph")
            if not within_bound(turbidity[1], turbidity_limit):
                reasons.append("turbidity")
            if index == 0:
                baseline = mass
                allowed_volume = recipe["volume_error_litres"]
                if not within_bound(
                    recipe["volume_litres"] - allowed_volume, volume[0]
                ) or not within_bound(volume[1], recipe["volume_litres"] + allowed_volume):
                    reasons.append("initial_volume")
                for element in ("Ca", "P"):
                    target = (
                        recipe["elements_mg_per_l"][element]
                        * recipe["volume_litres"]
                    )
                    if target <= 0 or mass[element][0] <= 0:
                        raise ValueError("Positive initial dissolved Ca and P are required")
                    if not within_bound(
                        target * (1 - initial_tolerance), mass[element][0]
                    ) or not within_bound(mass[element][1], target * (1 + initial_tolerance)):
                        reasons.append(f"initial_{element}_recovery")
            else:
                for element in ("Ca", "P"):
                    lower = mass[element][0] / baseline[element][1]
                    check["retention_lower_bounds"][element] = lower
                    if not within_bound(retention, lower):
                        reasons.append(f"{element}_retention")
            if reasons:
                check.update(status="failed", failed_checks=reasons)
                numeric_failures.append(
                    {"code": "observation_failed", "observation_id": identity, "checks": reasons}
                )
            result["observation_checks"].append(check)
        missing = [
            h for h in hours if not any(h <= actual <= h + delay for actual in measured_hours)
        ]
        result.update(
            observed_hours=measured_hours[-1],
            policy=copy.deepcopy(policy),
            observation_start=start.isoformat(),
            observation_end=previous.isoformat(),
            missing_required_hours=missing,
        )
        result["failures"] = list(numeric_failures)
        if missing:
            result["failures"].append(
                {"code": "incomplete_observation_schedule", "missing_hours": missing}
            )
        result["status"] = (
            "observations_outside_limits"
            if numeric_failures
            else ("insufficient_evidence" if missing else "observations_within_limits")
        )
        result["observations_within_limits"] = result["status"] == "observations_within_limits"
        result["qualified_duration_hours"] = hours[-1] if result["observations_within_limits"] else None
    except (ValueError, TypeError, KeyError, OverflowError, AttributeError) as exc:
        result["status"] = "invalid_evidence"
        result["failures"].append({"code": "invalid_stability_records", "message": str(exc)})
    return result


def review_batch_observations(plan, evidence):
    """Review operator-supplied records against a freshly reconstructed plan."""
    identity = plan["delivery"].get("manual_ec", {}).get("preparation_fingerprint")
    if not identity or not plan.get("exportable"):
        raise ValueError("A complete exportable preparation is required")
    required = {"batch_id", "vessel_id", "temperature_c", "ph_range", "batch_ph"}
    if not required <= evidence.keys() or evidence.keys() - required - {"stability", "volume_error_litres"}:
        raise ValueError("Invalid batch observation fields")
    vessel = required_text(evidence, "vessel_id")
    batch = required_text(evidence, "batch_id")
    bounds = evidence["ph_range"]
    if not isinstance(bounds, list) or len(bounds) != 2:
        raise ValueError("Supply both pH limits")
    low, high = (number(v, "pH limit", maximum=14) for v in bounds)
    if low > high:
        raise ValueError("Reversed pH range")
    recipe = {
        "temperature_c": number(evidence["temperature_c"], "temperature_c", minimum=None),
        "ph_range": [low, high],
        "volume_litres": plan["liters"],
        "elements_mg_per_l": plan["final_solution"]["elements_mg_per_l"],
    }
    records = evidence["batch_ph"]
    check, failure = check_batch_ph(recipe, records, identity, vessel, set())
    result = {"batch_ph": check, "failure": failure, "execution": False}
    if failure:
        return result
    if check["batch_id"] != batch:
        raise ValueError("Batch ID mismatch")
    if "stability" in evidence:
        error = number(evidence.get("volume_error_litres"), "volume_error_litres")
        if error >= plan["liters"]:
            raise ValueError("Invalid volume error")
        recipe["volume_error_litres"] = error
        result["stability"] = _assess_batch_stability(recipe, evidence["stability"], records, check)
    return result
