"""Canonical nutrition result contract, reconstruction, diagnostics and result validation."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, Dict, List

import numpy as np

from .material_quality import audit_materials
from .nutrient_diagnostics import assess_target_feasibility, build_nutrient_diagnostics, normalize_nutrient_bounds
from .nutrition_calculation import compute_solution
from .solver_numeric import _signed_percent_error
from .solver_problem import _build_matrix, _PreparedProblem
from .solver_review import _costs_per_dose_unit, _nutrient_ratios
from .solver_variants import _VariantResult, _VariantRunner


@dataclass
class SolveResult:
    liters: float
    solver_model: str
    fertilizers: List[Dict[str, float | str]]
    objective_elements: List[str]
    ignored_elements: List[str]
    target_priorities: Dict[str, Dict[str, int]]
    priority_stages: List[Dict[str, int | float]]
    targets_mg_l: Dict[str, float]
    achieved_elements_mg_l: Dict[str, float]
    errors_mg_l: Dict[str, float]
    errors_percent: Dict[str, float]
    nutrient_diagnostics: Dict[str, Any] = field(default_factory=dict)

    def to_dict(self) -> dict:
        return {
            "liters": self.liters,
            "solver_model": self.solver_model,
            "fertilizers": self.fertilizers,
            "objective_elements": self.objective_elements,
            "ignored_elements": self.ignored_elements,
            "target_priorities": self.target_priorities,
            "priority_stages": self.priority_stages,
            "targets_mg_per_l": self.targets_mg_l,
            "achieved_elements_mg_per_l": self.achieved_elements_mg_l,
            "errors_mg_per_l": self.errors_mg_l,
            "errors_percent": self.errors_percent,
            "nutrient_diagnostics": self.nutrient_diagnostics,
        }


def _build_solve_result(
    problem: _PreparedProblem,
    variant_result: _VariantResult,
    *,
    priority_stages: List[Dict[str, int | float]] | None = None,
    verify_economics: bool = True,
) -> SolveResult:
    fertilizers_out, achieved_elements = variant_result
    errors_mg_l: dict[str, float] = {}
    errors_percent: dict[str, float] = {}
    for key in problem.objective_keys:
        target = problem.targets.get(key, 0.0)
        achieved = achieved_elements.get(key, 0.0)
        errors_mg_l[key] = achieved - target
        errors_percent[key] = _signed_percent_error(target, achieved)

    independent = compute_solution(
        {
            "liters": problem.liters,
            "fertilizers": fertilizers_out,
            "ph_adjuster_names": problem.recipe.get("ph_adjuster_names", []),
            "inventory_uncertainty": problem.recipe.get("inventory_uncertainty"),
            "urea_as_nh4": bool(problem.recipe.get("urea_as_nh4", False)),
        },
        problem.fertilizers,
        problem.molar_masses,
        problem.water_mg_l,
        osmosis_percent=problem.osmosis_percent,
        ro_water_mg_l=problem.ro_water_mg_l,
    )
    diagnostics = build_nutrient_diagnostics(
        problem.targets,
        problem.water_mg_l,
        problem.water_elements_mg_l,
        achieved_elements,
        problem.osmosis_percent,
        fertilizer_elements=independent.fertilizer_elements_mg_l,
        ro_water_input=problem.ro_water_mg_l,
    )
    diagnostics["water_blend"] = problem.water_blend
    diagnostics["fertilizer_contributions_mg_per_l"] = independent.fertilizer_contributions()
    diagnostics["contribution_balance"] = independent.contribution_balance(achieved_elements)
    if independent.inventory_uncertainty is not None:
        diagnostics["inventory_uncertainty"] = independent.inventory_uncertainty
    diagnostics["material_quality"] = audit_materials(independent.used_materials, problem.molar_masses)
    rows = diagnostics["elements"]
    diagnostics["nutrient_ratios"] = _nutrient_ratios(rows)
    nutrient_bounds = normalize_nutrient_bounds(problem.recipe.get("nutrient_bounds_mg_per_l"))
    report_keys = [key for key, row in rows.items() if row["target_mg_per_l"] is not None or key in nutrient_bounds]
    report_matrix = _build_matrix(
        problem.allowed,
        problem.molar_masses,
        report_keys,
        problem.liters,
        urea_as_nh4=bool(problem.recipe.get("urea_as_nh4", False)),
    )
    prices = problem.recipe.get("fertilizer_prices_per_kg") if verify_economics else None
    cost_vector = None
    costs_per_dose_unit: dict[str, float] = {}
    economic_weights: list[float] = []
    if prices is not None:
        costs_per_dose_unit = _costs_per_dose_unit(problem, prices)
        cost_vector = np.array([costs_per_dose_unit[fert.name] for fert in problem.allowed])
    diagnostics["feasibility"] = assess_target_feasibility(
        rows,
        report_matrix,
        problem.fixed_weights,
        problem.variable_mask,
        problem.upper_bounds,
        nutrient_bounds,
        dose_costs=cost_vector,
        economic_weights=economic_weights,
    )
    if prices is not None:
        baseline_cost = sum(float(item["grams"]) * costs_per_dose_unit[item["name"]] for item in fertilizers_out)
        economics = {
            "status": "no_verified_improvement",
            "total_cost": baseline_cost,
            "cost_per_m3": baseline_cost * 1000 / problem.liters,
        }
        if economic_weights and diagnostics["feasibility"]["status"] == "feasible":
            candidate = _build_solve_result(
                problem,
                _VariantRunner(problem)._build_solution_for_weights(np.asarray(economic_weights)),
                verify_economics=False,
            )
            cost = sum(float(item["grams"]) * costs_per_dose_unit[item["name"]] for item in candidate.fertilizers)
            if candidate.nutrient_diagnostics["feasibility"]["application_status"] == "verified_targets" and (
                diagnostics["feasibility"]["application_status"] != "verified_targets" or cost <= baseline_cost + 1e-12
            ):
                candidate.nutrient_diagnostics["economics"] = {
                    "status": "cost_optimized",
                    "total_cost": cost,
                    "cost_per_m3": cost * 1000 / problem.liters,
                    "baseline_cost": baseline_cost,
                }
                return candidate
        diagnostics["economics"] = economics
    if problem.recipe.get("solution_chemistry") is not None:
        final = compute_solution(
            {
                "liters": problem.liters,
                "fertilizers": fertilizers_out,
                "urea_as_nh4": bool(problem.recipe.get("urea_as_nh4", False)),
                "solution_chemistry": problem.recipe["solution_chemistry"],
            },
            problem.fertilizers,
            problem.molar_masses,
            problem.water_mg_l,
            osmosis_percent=problem.osmosis_percent,
            ro_water_mg_l=problem.ro_water_mg_l,
        )
        diagnostics["solution_chemistry"] = final.solution_chemistry
    return SolveResult(
        liters=problem.liters,
        solver_model=str(problem.solver_config["solver_model"]),
        fertilizers=fertilizers_out,
        objective_elements=problem.objective_keys,
        ignored_elements=problem.ignored_elements,
        target_priorities=problem.target_priorities,
        priority_stages=priority_stages or [],
        targets_mg_l=problem.targets,
        achieved_elements_mg_l=achieved_elements,
        errors_mg_l=errors_mg_l,
        errors_percent=errors_percent,
        nutrient_diagnostics=diagnostics,
    )


def _validate_solve_result(result: SolveResult) -> SolveResult:
    values = (
        *(float(item["grams"]) for item in result.fertilizers),
        *result.achieved_elements_mg_l.values(),
        *result.errors_mg_l.values(),
    )
    model_label = {
        "mass_nnls": "Mass NNLS",
        "hierarchical": "Hierarchical solver",
        "nnls_tuning": "NNLS + tuning solver",
    }.get(result.solver_model, f"Solver model {result.solver_model!r}")
    if not all(np.isfinite(value) for value in values):
        raise ValueError(f"{model_label} produced a non-finite result")
    if any(float(item["grams"]) < 0.0 for item in result.fertilizers):
        raise ValueError(f"{model_label} produced a negative fertilizer dose")
    return result
