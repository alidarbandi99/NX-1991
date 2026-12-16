"""Catalogue ammonium screening using the canonical prepared nutrition problem."""

from __future__ import annotations

from copy import deepcopy
from typing import TYPE_CHECKING

import numpy as np

from .nutrient_diagnostics import normalize_nutrient_bounds
from .solver_problem import (
    _build_matrix,
    _fertilizer_element_contrib_per_g,
    _fertilizer_stock_kg,
    _prepare_solve_problem,
    _PreparedProblem,
    _stock_dose_cap,
)


def _screen_fertilizer_selection(problem: _PreparedProblem) -> dict:
    """Show unused bank entries that can contribute NH4 without carrying Ca.

    Screen against water and fixed additions only so a competing, adjustable
    fertilizer (for example MKP) can be reallocated on the next solve.
    """
    target = problem.targets.get("N_NH4", 0.0)
    if target <= 0:
        return {"status": "no_ammonium_target", "ammonium_source_options": []}
    allowed = {fert.name for fert in problem.allowed}
    limits = normalize_nutrient_bounds(problem.recipe.get("nutrient_bounds_mg_per_l"))
    fixed_keys = list(dict.fromkeys([*problem.targets, *limits]))
    fixed_matrix = _build_matrix(
        problem.allowed,
        problem.molar_masses,
        fixed_keys,
        problem.liters,
        urea_as_nh4=bool(problem.recipe.get("urea_as_nh4", False)),
    )
    fixed = dict(zip(fixed_keys, fixed_matrix @ problem.fixed_weights, strict=True))
    # Each product is screened independently. Adding these individual bounds
    # can overestimate joint supply, so only a shortfall is conclusive under
    # the stated ceilings and the quantified water inventory.
    bases = {key: problem.water_elements_mg_l.get(key, 0.0) + fixed.get(key, 0.0) for key in fixed_keys}
    bases["N_NH4"] = problem.water_elements_mg_l.get("N_NH4", 0.0) + fixed.get("N_NH4", 0.0)
    urea_as_nh4 = bool(problem.recipe.get("urea_as_nh4", False))

    def available_ammonium(assay: dict, max_dose: float) -> tuple[float, str | None]:
        limiting = None
        for key, contribution in assay.items():
            if key in {"N_NH4", "N_total"} or contribution <= 0:
                continue
            ceiling = limits.get(key, {}).get("maximum", problem.targets.get(key))
            if ceiling is None:
                continue
            room = max(0.0, ceiling - bases.get(key, 0.0))
            dose = room / contribution
            if dose < max_dose:
                max_dose, limiting = dose, key
        return max_dose * assay["N_NH4"], limiting

    upper = bases["N_NH4"]
    for fert, variable, cap in zip(problem.allowed, problem.variable_mask, problem.upper_bounds, strict=True):
        if not variable:
            continue
        assay = _fertilizer_element_contrib_per_g(fert, problem.molar_masses, urea_as_nh4=urea_as_nh4)
        if assay.get("N_NH4", 0.0) > 0:
            amount, _ = available_ammonium(assay, cap / problem.liters)
            upper += amount

    options = []
    stock = _fertilizer_stock_kg(problem.recipe.get("fertilizer_stock_kg"), problem.fertilizers)
    for fert in problem.fertilizers.values():
        if fert.name in allowed or fert.solver_max_dose_per_l == 0 or not fert.comp.get("NH4"):
            continue
        assay = _fertilizer_element_contrib_per_g(fert, problem.molar_masses)
        ammonium = assay.get("N_NH4", 0.0)
        if ammonium <= 0 or assay.get("Ca", 0.0) > 0:
            continue
        cap = float("inf") if fert.solver_max_dose_per_l is None else fert.solver_max_dose_per_l
        stock_cap = _stock_dose_cap(fert, stock) / problem.liters
        amount, limiting = available_ammonium(assay, min(cap, stock_cap, target / ammonium))
        if amount <= 0:
            continue
        options.append(
            {
                "name": fert.name,
                "co_nutrients": sorted(key for key in assay if key not in {"N_NH4", "N_total"}),
                "limiting_nutrient": limiting,
                "fraction_of_ammonium_target_screened": amount / target,
            }
        )
    options.sort(key=lambda row: (len(row["co_nutrients"]), -row["fraction_of_ammonium_target_screened"], row["name"]))
    return {
        "status": "shortfall_on_quantified_inputs" if upper < 0.998 * target else "shortfall_not_established",
        "target_ammonium_mg_per_l": target,
        "selected_ammonium_upper_bound_mg_per_l": float(upper) if np.isfinite(upper) else None,
        "ammonium_source_options": options[:12],
    }


def screen_fertilizer_selection(recipe: dict, *, ferts=None, mm=None, water_profile_data=None) -> dict:
    problem = _prepare_solve_problem(
        recipe,
        ferts=ferts,
        mm=mm,
        water_profile_data=water_profile_data,
        water_profile_path=None,
    )
    return _screen_fertilizer_selection(problem)


if TYPE_CHECKING:
    from .solver_result import SolveResult


def evaluate_ammonium_remedies(
    problem: _PreparedProblem, baseline: SolveResult, *, solve_candidate, screen_selection
) -> dict:
    """Adapt FlahaX evaluated_remedies: re-solve independent catalogue additions.

    Only the existing solver and acceptance checks decide the outcome.
    Missing water stays unknown; lower-bound differences are conditional.
    """
    screen = screen_selection(problem)
    options = screen["ammonium_source_options"]
    old = baseline.nutrient_diagnostics
    target = problem.targets.get("N_NH4", 0.0)
    nh4 = old["elements"]["N_NH4"]
    report = {
        "status": "not_needed",
        "scope": "single_screened_catalogue_additions",
        "requires_user_confirmation": True,
        "evaluations": 0,
        "max_evaluations": 12,
        "options": [],
    }
    if target <= 0 or nh4["final_known_contribution_mg_per_l"] >= target * 0.998:
        return report
    report["status"] = "evaluated" if options else "no_screened_options"
    old_checks = old["feasibility"].get("constraint_checks", {})
    unresolved = {key for key, check in old_checks.items() if check["status"] != "within"}
    for option in options[: report["max_evaluations"]]:
        name = option["name"]
        trial = {
            "name": name,
            "status": "not_evaluated",
            "requires_user_confirmation": True,
        }
        report["options"].append(trial)
        if problem.recipe.get("fertilizer_prices_per_kg") is not None:
            trial["reason"] = "additional_product_price_required"
            report["status"] = "search_incomplete"
            continue
        candidate_recipe = deepcopy(problem.recipe)
        candidate_recipe["fertilizers_allowed"] = [fert.name for fert in problem.allowed] + [name]
        report["evaluations"] += 1
        try:
            candidate = solve_candidate(
                candidate_recipe,
                ferts=problem.fertilizers,
                mm=problem.molar_masses,
                water_profile_data={
                    "mg_per_l": problem.water_mg_l,
                    "ro_mg_per_l": problem.ro_water_mg_l,
                    "osmosis_percent": problem.osmosis_percent,
                },
            )
        except (ValueError, OverflowError) as exc:
            trial.update(status="evaluation_failed", reason=str(exc))
            report["status"] = "search_incomplete"
            continue
        new = candidate.nutrient_diagnostics
        checks = new["feasibility"].get("constraint_checks", {})
        remaining = {key for key, check in checks.items() if check["status"] != "within"}
        rows = {}
        for key in sorted(set(old_checks) | set(checks)):
            before, after = old["elements"][key], new["elements"][key]
            known = before["final_mg_per_l"] is not None and after["final_mg_per_l"] is not None
            old_value = before["final_known_contribution_mg_per_l"]
            new_value = after["final_known_contribution_mg_per_l"]
            goal = before["target_mg_per_l"]
            improvement = None if goal is None else abs(old_value - goal) - abs(new_value - goal)
            rows[key] = {
                "target_mg_per_l": goal,
                "baseline_mg_per_l": old_value,
                "candidate_mg_per_l": new_value,
                "basis": "quantified" if known else "known_contribution_only",
                "absolute_error_reduction_mg_per_l": improvement,
                "baseline_constraint": old_checks.get(key),
                "candidate_constraint": checks.get(key),
            }
        trial.update(
            status="evaluated_candidate",
            candidate_fertilizers=candidate.fertilizers,
            comparison=rows,
            resolved_constraints=sorted(unresolved - remaining),
            remaining_constraints=sorted(remaining),
            introduced_constraints=sorted(remaining - unresolved),
            feasibility=new["feasibility"],
        )
    return report
