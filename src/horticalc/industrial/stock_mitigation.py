"""Non-executable mitigation candidates reviewed through the original stock planner."""

from itertools import combinations

from ..nutrition.assay_v1 import audit_material
from .stock_allocation import _suggest_assignments
from .stock_chemistry import _effective_liquid_state
from .stock_compatibility import _pair_risks


def _preview_separation(plan, recipe, source_water, settings, fertilizers, mm, assess_chemistry, *, planner):
    """Evaluate a separate candidate with the original planner; never commit it."""
    risks = [item for item in plan["findings"] if item["code"] == "pair_risk"]
    if not risks or not plan["complete"]:
        return {"status": "not_applicable"}
    if any(tank.prepared is not None for tank in settings.tanks.values()):
        return {"status": "not_applicable", "reason": "prepared_stock_requires_explicit_replacement"}
    original_assignments = dict(plan["settings"]["assignments"])
    assignments = dict(original_assignments)
    for item in risks:
        for name in item["materials"]:
            assignments[name] = None
    doses = {item["name"]: item["recipe_amount"] for item in plan["ingredients"]}
    pairs = {
        (left, right): pair_risks
        for left, right in combinations(sorted(doses), 2)
        if (pair_risks := _pair_risks(fertilizers[left], fertilizers[right]))
    }
    _suggest_assignments(
        assignments,
        pairs,
        fertilizers,
        {key: _effective_liquid_state(tank, settings.temperature_policy) for key, tank in settings.tanks.items()},
        doses,
        plan["liters"],
        pinned=settings.fractions,
        qualities={name: audit_material(fertilizers[name], mm) for name in doses},
    )
    changed_tanks = {
        assignment
        for name, old in original_assignments.items()
        if old != assignments[name]
        for assignment in (old, assignments[name])
        if assignment in settings.tanks
    }
    # The original measured water and pH belong to the old preparation.
    tanks = {
        key: tank.model_copy(
            update={
                "preparation_water_mass_kg": None,
                "preparation_water_liters": None,
                "chemistry_evidence": None,
            }
        )
        if key in changed_tanks
        else tank
        for key, tank in settings.tanks.items()
    }
    final_temperature = settings.final_temperature
    if changed_tanks and final_temperature is not None:
        final_temperature = final_temperature.model_copy(update={"chemistry_evidence": None})
    trial = settings.model_copy(
        update={"assignments": assignments, "tanks": tanks, "final_temperature": final_temperature}
    )
    try:
        candidate = planner(recipe, source_water, trial, fertilizers, mm, assess_chemistry=assess_chemistry)
    except (ValueError, OverflowError) as exc:
        return {"status": "invalid_candidate", "reason": str(exc)}
    remaining = sum(item["code"] == "pair_risk" for item in candidate["findings"])
    return {
        "status": "ready"
        if candidate["complete"] and candidate["exportable"] and remaining < len(risks)
        else "no_verified_improvement",
        "pair_findings_before": len(risks),
        "pair_findings_after": remaining,
        "candidate": candidate,
    }


def _screen_samples(ingredient):
    screen = ingredient.get("solubility") or {}
    return [screen, *screen.get("temperature_range", {}).get("samples", [])]


def _preview_dilution(plan, recipe, source_water, settings, fertilizers, mm, assess_chemistry, *, planner):
    """Try half concentration and twice finished stock volume, not a pump recommendation."""
    risks = [item for item in plan["findings"] if item["code"] == "solubility_exceeds_screen"]
    if not risks or not plan["complete"]:
        return {"status": "not_applicable"}
    affected = {item["tank"] for item in risks}
    if any(settings.tanks[key].prepared is not None for key in affected):
        return {"status": "not_applicable", "reason": "prepared_stock_requires_explicit_replacement"}
    tanks = dict(settings.tanks)
    for tank_id in affected:
        tank = tanks[tank_id]
        if tank.factor <= 2:
            return {"status": "no_verified_improvement", "reason": "trial_factor_must_exceed_one"}
        # New mixture preparation measurements cannot be copied as measured facts.
        # Preserve any entered injector flow so an incompatible pump is visible.
        tanks[tank_id] = tank.model_copy(
            update={
                "liters": tank.liters * 2,
                "factor": tank.factor / 2,
                "preparation_water_mass_kg": None,
                "preparation_water_liters": None,
                "chemistry_evidence": None,
            }
        )
    trial = settings.model_copy(
        update={
            "tanks": tanks,
            "assignments": dict(plan["settings"]["assignments"]),
            "final_temperature": (
                settings.final_temperature.model_copy(update={"chemistry_evidence": None})
                if settings.final_temperature is not None
                else None
            ),
        }
    )
    try:
        candidate = planner(recipe, source_water, trial, fertilizers, mm, assess_chemistry=assess_chemistry)
    except (ValueError, OverflowError) as exc:
        return {"status": "invalid_candidate", "reason": str(exc)}
    original = {item["name"]: item for item in plan["ingredients"]}
    revised = {item["name"]: item for item in candidate["ingredients"]}
    checked = True
    for risk in risks:
        for name in risk["materials"]:
            original_exceedances = [
                sample for sample in _screen_samples(original[name]) if sample["status"] == "above_reference"
            ]
            trial_samples = {sample.get("temperature_c"): sample for sample in _screen_samples(revised[name])}
            for sample in original_exceedances:
                result = trial_samples.get(sample["temperature_c"], {})
                checked = (
                    checked
                    and sample["qualification"]["qualified_reference_screen"]
                    and result.get("qualification", {}).get("qualified_reference_screen", False)
                    and result.get("status") == "within_reference"
                )
    remaining = sum(item["code"] == "solubility_exceeds_screen" for item in candidate["findings"])
    return {
        "status": "ready" if checked and candidate["exportable"] and remaining == 0 else "review_required",
        "solubility_findings_before": len(risks),
        "solubility_findings_after": remaining,
        "candidate": candidate,
    }
