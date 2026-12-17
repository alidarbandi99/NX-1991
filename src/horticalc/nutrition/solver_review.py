"""Independent nutrition result review, nutrient ratios and cost accounting."""

from __future__ import annotations

from typing import Any, Protocol

import numpy as np

from ..validation import non_negative_float
from .chemistry import N_FORM_KEYS
from .solver_config import resolve_solver_config
from .solver_problem import ALWAYS_IGNORED_TARGETS, _fertilizer_element_contrib_per_g, _PreparedProblem


class _ReviewInput(Protocol):
    """The review consumes a projection, without importing the result builder."""

    fertilizers: list[dict[str, float | str]]
    targets_mg_l: dict[str, float]
    nutrient_diagnostics: dict[str, Any]


def nutrient_bounds_exceeded(rows, scope):
    """Review delivered nutrient evidence against the declared limits, including unknown minima."""
    return any(
        rows[key]["final_known_contribution_mg_per_l"] > limits.get("maximum", float("inf")) + 1e-7
        or (
            "minimum" in limits
            and (rows[key]["final_mg_per_l"] is None or rows[key]["final_mg_per_l"] < limits["minimum"] - 1e-7)
        )
        for key, limits in scope.items()
    )


def _nutrient_ratios(rows: dict) -> dict:
    def ratio(numerator, denominator):
        if numerator is None or denominator is None or denominator <= 0:
            return None
        result = numerator / denominator
        return result if np.isfinite(result) else None

    pairs = {
        "nitrate_ammonium": ("N_NO3", "N_NH4"),
        "potassium_calcium": ("K", "Ca"),
        "calcium_magnesium": ("Ca", "Mg"),
        "nitrogen_potassium": ("N_total", "K"),
        "potassium_magnesium": ("K", "Mg"),
        "nitrogen_sulfur": ("N_total", "S"),
        "nitrogen_phosphorus": ("N_total", "P"),
    }
    return {
        name: {
            "target": ratio(rows[left]["target_mg_per_l"], rows[right]["target_mg_per_l"]),
            "final": ratio(rows[left]["final_mg_per_l"], rows[right]["final_mg_per_l"]),
        }
        for name, (left, right) in pairs.items()
    }


def _costs_per_dose_unit(problem: _PreparedProblem, prices) -> dict[str, float]:
    if not isinstance(prices, dict) or set(prices) != {fert.name for fert in problem.allowed}:
        raise ValueError("A price per kg is required for every allowed fertilizer")
    return {
        fert.name: non_negative_float(prices[fert.name], f"price per kg for {fert.name}")
        * float(fert.weight_factor or 1.0)
        / 1000
        for fert in problem.allowed
    }


def _price_result(doses, costs: dict[str, float], liters: float, status: str) -> dict:
    total = sum(float(item["grams"]) * costs[item["name"]] for item in doses)
    return {"status": status, "total_cost": total, "cost_per_m3": total * 1000 / liters}


def _review_manual_report(result: _ReviewInput) -> None:
    """Eligibility for a manual diagnostic prescription never authorizes application."""
    diagnostics = result.nutrient_diagnostics
    feasibility = diagnostics["feasibility"]
    checks = feasibility.get("constraint_checks", {})
    violations = [key for key, check in checks.items() if check["basis"] == "declared" and check["status"] == "outside"]
    deviations = feasibility.get("target_deviations", [])
    known = bool(checks) and all(
        check["status"] != "unknown" and check["final_mg_per_l"] is not None for check in checks.values()
    )
    # Declared limits may be feasible even when the requested nutritional target is not attained.
    if deviations or violations:
        feasibility["application_status"] = "draft_only"
    diagnostics["manual_nutrient_limits"] = {
        "status": "outside" if violations else "unknown" if not known else "within",
        "violations": violations,
        "target_deviations": deviations,
        "can_export_with_warning": bool(
            known
            and (deviations or violations)
            and feasibility["application_status"] == "draft_only"
            and feasibility["status"] != "undetermined"
        ),
    }


def _prefer_balanced_macro_draft(baseline: _ReviewInput, candidate: _ReviewInput) -> bool:
    """Select one dose set by its worst preventable relative macronutrient error."""
    candidate_review = candidate.nutrient_diagnostics["relative_minimax"]
    if candidate_review["status"] != "optimized" or not candidate.fertilizers:
        return False
    before = baseline.nutrient_diagnostics["elements"]
    after = candidate.nutrient_diagnostics["elements"]
    for key in candidate_review["unavoidable_water_excess_mg_per_l"]:
        if after[key]["final_known_contribution_mg_per_l"] > before[key]["final_known_contribution_mg_per_l"] + 1e-6:
            return False
    errors = []
    for key in ("N_total", "P", "K", "Ca", "Mg"):
        target = baseline.targets_mg_l.get(key, 0)
        if target <= 0:
            continue
        old, new = before[key], after[key]
        floor = max(target, old["water_known_contribution_mg_per_l"])
        errors.append(
            (
                abs(old["final_known_contribution_mg_per_l"] - floor) / target,
                abs(new["final_known_contribution_mg_per_l"] - floor) / target,
            )
        )
    return bool(errors) and max(new for _, new in errors) < max(old for old, _ in errors) - 1e-6


def unallocated_nitrogen_forms(targets: dict) -> set[str]:
    """A complete declared N partition leaves no budget for an unrequested form."""
    total = targets.get("N_total", 0.0)
    assigned = sum(targets.get(key, 0.0) for key in sorted(N_FORM_KEYS))
    if total <= 0 or abs(assigned - total) > 1e-7:
        return set()
    return {key for key in N_FORM_KEYS if targets.get(key, 0.0) == 0}


def farmer_fit_score(result: dict) -> tuple:
    """Compare known inventory, not invented measurements or unavoidable water excess."""
    diagnostics = result["nutrient_diagnostics"]
    rows = diagnostics["elements"]
    checks = diagnostics["feasibility"]["constraint_checks"]
    ignored = set(result["ignored_elements"])
    hard = []
    extra = []
    errors = []
    for key, check in checks.items():
        row = rows[key]
        target = row["target_mg_per_l"]
        water = row["water_known_contribution_mg_per_l"]
        final = row["final_known_contribution_mg_per_l"]
        low, high = check["minimum_mg_per_l"], check["maximum_mg_per_l"]
        scale = max(abs(target or 0), abs(low or 0), abs(high or 0), 1e-7)
        if check["basis"] == "declared":
            violation = max(0.0, final - high) if high is not None else 0.0
            if low is not None and row["water_mg_per_l"] is not None:
                violation = max(violation, low - final)
            hard.append(violation / scale)
        if target is None or key in ignored or key.upper() in ALWAYS_IGNORED_TARGETS:
            continue
        if water > target:
            extra.append(max(0.0, final - water) / scale)
        delta = final - max(water, target)
        errors.append(abs(delta) / scale)
    # A fully allocated N budget defines the intended chemical forms. Do not
    # trade them for a smaller generic error. This is a preference below
    # verified targets, declared limits and avoidable water excess, not a new
    # agronomic bound or a change to the published formula.
    targets = result["targets_mg_per_l"]
    unallocated = unallocated_nitrogen_forms(targets)
    unwanted = sum(rows.get(key, {}).get("fertilizer_mg_per_l", 0.0) for key in sorted(unallocated))
    form_error = unwanted / targets["N_total"] if unallocated else 0.0
    salts = sum(rows.get(key, {}).get("fertilizer_mg_per_l", 0.0) for key in ("Na", "Cl"))
    return (
        diagnostics["feasibility"]["application_status"] != "verified_targets",
        round(max(hard, default=0.0), 9),
        round(sum(hard), 9),
        round(max(extra, default=0.0), 9),
        round(sum(extra), 9),
        round(form_error, 9),
        round(max(errors, default=0.0), 9),
        round(sum(errors), 9),
        round(salts, 9),
    )


def farmer_form_review_enabled(recipe: dict) -> bool:
    """Keep explicitly chosen specialist models/priority policies intact."""
    config = resolve_solver_config(recipe.get("solver_config"))
    return (
        config["solver_model"] == "nnls_tuning"
        and not config["balanced_nutrients"]
        and not config["target_priorities"]
        and not config["ignored_elements"]
        and config["nitrogen_objective_mode"] != "n_forms_only"
        and not recipe.get("urea_as_nh4", False)
    )


def review_farmer_forms(result, recipe, problem, ferts, mm, water_profile_data, water_profile_path, *, solve_candidate):
    """Try the existing relative optimizer, preserving original targets and fixed doses."""
    if not farmer_form_review_enabled(recipe):
        return result
    config = {
        **problem.solver_config,
        "solver_model": "relative_minimax",
        "nitrogen_objective_mode": "as_targets",
        "s_objective_enabled": True,
    }
    candidate = solve_candidate(
        {**recipe, "solver_config": config},
        ferts=ferts,
        mm=mm,
        water_profile_data=water_profile_data,
        water_profile_path=water_profile_path,
    )
    alternatives = {"original": result, "relative_minimax": candidate}
    # Preserve manual fixed doses (including zero), prices and stock. A
    # permitted material is not an obligation to use it.
    unallocated = unallocated_nitrogen_forms(problem.targets)
    allowed = recipe["fertilizers_allowed"]
    fixed = recipe.get("fixed_grams") or {}
    focused = [
        name
        for name in allowed
        if name in fixed
        or not any(
            _fertilizer_element_contrib_per_g(problem.fertilizers[name], problem.molar_masses).get(key, 0.0) > 0
            for key in unallocated
        )
    ]
    if unallocated and focused and set(focused) != set(allowed):
        restricted = {**recipe, "solver_config": config, "fertilizers_allowed": focused}
        if recipe.get("fertilizer_prices_per_kg") is not None:
            restricted["fertilizer_prices_per_kg"] = {
                name: recipe["fertilizer_prices_per_kg"][name] for name in focused
            }
        alternatives["specified_n_forms"] = solve_candidate(
            restricted,
            ferts=ferts,
            mm=mm,
            water_profile_data=water_profile_data,
            water_profile_path=water_profile_path,
        )
    scores = {key: farmer_fit_score(value.to_dict()) for key, value in alternatives.items()}
    eligible = [
        key
        for key, value in alternatives.items()
        if key == "original" or value.nutrient_diagnostics["relative_minimax"]["status"] == "optimized"
    ]
    winner = min(eligible, key=scores.__getitem__)
    selected = alternatives[winner]
    selected.nutrient_diagnostics["farmer_form_review"] = {
        "selected": winner,
        "original_score": list(scores["original"]),
        "candidate_score": list(scores["relative_minimax"]),
        "alternative_scores": {key: list(score) for key, score in scores.items()},
        "unallocated_nitrogen_forms": sorted(unallocated),
        "known_inventory_only": True,
        "physical_approval": False,
    }
    return selected
