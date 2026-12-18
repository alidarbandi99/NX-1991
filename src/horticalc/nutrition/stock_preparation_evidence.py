"""Canonical preparation identity, recorded EC evidence and non-executable acid receipt."""

from __future__ import annotations

import math

from .chemistry import material_fingerprint as material_fingerprint
from ..snapshot_identity import snapshot_fingerprint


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
