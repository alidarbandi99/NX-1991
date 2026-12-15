"""Catalogue ammonium screening using the canonical prepared nutrition problem."""

from __future__ import annotations

import numpy as np

from .nutrient_diagnostics import normalize_nutrient_bounds
from .solver_problem import (
    _PreparedProblem,
    _build_matrix,
    _fertilizer_element_contrib_per_g,
    _fertilizer_stock_kg,
    _prepare_solve_problem,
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
