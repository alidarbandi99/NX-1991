from __future__ import annotations

from copy import deepcopy
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Dict, List

import numpy as np

from .chemistry import N_FORM_KEYS
from .core import compute_solution
from .data_io import Fertilizer, load_recipe
from .material_quality import audit_materials
from .nutrient_diagnostics import assess_target_feasibility, build_nutrient_diagnostics, normalize_nutrient_bounds
from .priority_solver import InfeasiblePriorityProblem, solve_hierarchical_priorities
from .solver_config import (
    SOLVER_CONFIG_DEFAULTS,
    resolve_solver_config,
)
from .solver_numeric import _bounded_nnls
from .solver_numeric import _build_base_priority as _build_base_priority
from .solver_numeric import _build_n_total_overshoot_weights as _build_n_total_overshoot_weights
from .solver_numeric import _build_row_scales as _build_row_scales
from .solver_numeric import _default_portfolio_score as _default_portfolio_score
from .solver_numeric import _max_percent_error as _max_percent_error
from .solver_numeric import _nnls as _nnls
from .solver_numeric import _nnls_weighted_irls as _nnls_weighted_irls
from .solver_numeric import _objective_percent_errors as _objective_percent_errors
from .solver_numeric import _percent_errors as _percent_errors
from .solver_numeric import _rms_percent_error as _rms_percent_error
from .solver_numeric import _score_percent_errors as _score_percent_errors
from .solver_numeric import _signed_percent_error as _signed_percent_error
from .solver_numeric import _singleton_supplier_pass as _singleton_supplier_pass
from .solver_numeric import _solve_weights
from .solver_problem import ALWAYS_IGNORED_TARGETS as ALWAYS_IGNORED_TARGETS
from .solver_problem import S_TARGETS as S_TARGETS
from .solver_problem import _DoseConstraints as _DoseConstraints
from .solver_problem import _PreparedProblem as _PreparedProblem
from .solver_problem import _build_matrix as _build_matrix
from .solver_problem import _constrained_nnls as _constrained_nnls
from .solver_problem import _declared_dose_constraints as _declared_dose_constraints
from .solver_problem import _fertilizer_element_contrib_per_g as _fertilizer_element_contrib_per_g
from .solver_problem import _fertilizer_stock_kg as _fertilizer_stock_kg
from .solver_problem import _normalize_targets as _normalize_targets
from .solver_problem import _objective_keys as _objective_keys
from .solver_problem import _prepare_solve_problem as _prepare_solve_problem
from .solver_problem import _stock_dose_cap as _stock_dose_cap
from .validation import non_negative_float

DEFAULT_SOLVER_CONFIG = dict(SOLVER_CONFIG_DEFAULTS)
SOLVER_OUTPUT_DOSE_EPSILON = 1e-10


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


def _solver_config_value_matches_default(key: str, value: object) -> bool:
    if key not in DEFAULT_SOLVER_CONFIG:
        return False
    default_value = DEFAULT_SOLVER_CONFIG[key]
    if isinstance(default_value, bool):
        return bool(value) is default_value
    if isinstance(default_value, int) and not isinstance(default_value, bool):
        try:
            return int(value) == default_value
        except (TypeError, ValueError):
            return False
    if isinstance(default_value, float):
        try:
            return abs(float(value) - default_value) <= 1e-12
        except (TypeError, ValueError):
            return False
    return str(value) == str(default_value)


def _uses_default_solver_portfolio(solver_config: Dict[str, object]) -> bool:
    if not solver_config:
        return True
    return all(_solver_config_value_matches_default(str(key), value) for key, value in solver_config.items())


def _build_solution_payload(
    *,
    weights: np.ndarray,
    allowed: List[Fertilizer],
    liters: float,
    recipe: dict,
) -> tuple[list[dict[str, float | str]], dict]:
    ferts_out: list[dict[str, float | str]] = []
    for idx, fert in enumerate(allowed):
        grams = float(weights[idx])
        if grams > SOLVER_OUTPUT_DOSE_EPSILON:
            ferts_out.append({"name": fert.name, "grams": grams})
    recipe_payload = {
        "liters": liters,
        "fertilizers": ferts_out,
        "urea_as_nh4": bool(recipe.get("urea_as_nh4", False)),
    }
    return ferts_out, recipe_payload


def _minimum_violation_result(problem: _PreparedProblem, constraints: _DoseConstraints) -> SolveResult:
    """Diagnostic-only fallback: minimize normalized bound violations, then target error.

    Physical dose/stock bounds and fixed doses are never relaxed. Original nutrient
    limits and targets remain unchanged for the independent final audit.
    """
    from scipy.optimize import linprog

    caps = problem.upper_bounds[problem.variable_mask]
    n, m = len(caps), len(constraints.rhs)
    weights = problem.fixed_weights.copy()
    if n:
        hard = constraints.matrix / constraints.scales[:, None]
        budget = constraints.rhs / constraints.scales
        bounds = [(0.0, None if np.isinf(cap) else float(cap)) for cap in caps]
        first = linprog(
            np.r_[np.zeros(n), np.ones(m)],
            A_ub=np.c_[hard, -np.eye(m)],
            b_ub=budget,
            bounds=bounds + [(0.0, None)] * m,
            method="highs",
        )
        if not first.success:
            raise ValueError(f"Minimum nutrient violation could not be determined: {first.message}")
        keys = problem.objective_keys
        scales = np.array([max(abs(problem.targets[key]), problem.solver_config["scale_eps_mg_per_l"]) for key in keys])
        design = problem.matrix[:, problem.variable_mask] / scales[:, None]
        target = (problem.remaining_targets - problem.matrix @ problem.fixed_weights) / scales
        k = len(keys)
        rows = np.vstack(
            [
                np.c_[hard, -np.eye(m), np.zeros((m, k))],
                np.r_[np.zeros(n), np.ones(m), np.zeros(k)][None, :],
                np.c_[design, np.zeros((k, m)), -np.eye(k)],
                np.c_[-design, np.zeros((k, m)), -np.eye(k)],
            ]
        )
        second = linprog(
            np.r_[np.zeros(n + m), np.ones(k)],
            A_ub=rows,
            b_ub=np.r_[budget, first.fun, target, -target],
            bounds=bounds + [(0.0, None)] * (m + k),
            method="highs",
        )
        if not second.success:
            raise ValueError(f"Diagnostic nutrient fit could not be verified: {second.message}")
        doses = np.clip(second.x[:n], 0.0, caps)
        violation = np.maximum(hard @ doses - budget, 0.0).sum()
        if not np.all(np.isfinite(doses)) or violation > first.fun + 1e-7:
            raise ValueError("Minimum-violation dose failed independent review")
        weights[problem.variable_mask] += doses
    result = _build_solve_result(
        problem, _VariantRunner(problem)._build_solution_for_weights(weights), verify_economics=False
    )
    diagnostics = result.nutrient_diagnostics
    diagnostics["feasibility"]["application_status"] = "draft_only"
    diagnostics["constraint_fit"] = {
        "status": "constraints_infeasible",
        "objective": "minimum_normalized_bound_violation_then_relative_target_error",
        "normalized_violation": float(
            np.maximum(
                (constraints.matrix @ weights[problem.variable_mask] - constraints.rhs) / constraints.scales, 0.0
            ).sum()
        ),
    }
    if problem.solver_config["solver_model"] == "relative_minimax":
        diagnostics["relative_minimax"] = {"status": "constraints_infeasible", "stages": []}
    elif problem.solver_config["balanced_nutrients"]:
        screening = _screen_fertilizer_selection(problem)
        diagnostics["balanced_nutrients"] = {
            "status": "constraints_infeasible",
            "ammonium_source_options": screening["ammonium_source_options"],
            "fertilizer_screen": screening,
        }
    prices = problem.recipe.get("fertilizer_prices_per_kg")
    if prices is not None:
        diagnostics["economics"] = _price_result(
            result.fertilizers, _costs_per_dose_unit(problem, prices), problem.liters, "not_optimized_in_this_mode"
        )
    return result


_Variant = tuple[bool, bool, bool]
_VariantResult = tuple[list[dict[str, float | str]], dict[str, float]]


class _VariantRunner:
    def __init__(self, problem: _PreparedProblem) -> None:
        self.problem = problem
        self._solved_variants: dict[_Variant, _VariantResult] = {}

    def _build_solution_for_weights(self, weights: np.ndarray) -> _VariantResult:
        problem = self.problem
        fertilizers_out, recipe_payload = _build_solution_payload(
            weights=weights,
            allowed=problem.allowed,
            liters=problem.liters,
            recipe=problem.recipe,
        )
        achieved_solution = compute_solution(
            recipe_payload,
            problem.fertilizers,
            problem.molar_masses,
            problem.water_mg_l,
            osmosis_percent=problem.osmosis_percent,
            ro_water_mg_l=problem.ro_water_mg_l,
        )
        return fertilizers_out, achieved_solution.elements_mg_l

    def _achieved_for_weights(self, weights: np.ndarray) -> Dict[str, float]:
        return self._build_solution_for_weights(weights)[1]

    def _apply_singleton_pass(
        self,
        weights: np.ndarray,
        achieved_elements: Dict[str, float],
        *,
        mode: str,
        share_threshold: float,
        use_potential_share: bool,
    ) -> tuple[np.ndarray, Dict[str, float], bool]:
        problem = self.problem
        skip_keys = {"N_total"} if problem.solver_config["n_total_governor_enabled"] else None
        updated_weights, updated_elements = _singleton_supplier_pass(
            A=problem.matrix,
            x_full=weights,
            variable_mask_full=problem.variable_mask,
            objective_keys=problem.objective_keys,
            targets_raw=problem.targets,
            achieved_elements=achieved_elements,
            share_threshold=share_threshold,
            max_regress_pp=problem.solver_config["singleton_max_regress_pp"],
            skip_keys=skip_keys,
            recompute_achieved_fn=self._achieved_for_weights,
            mode=mode,
            use_potential_share=use_potential_share,
            upper_bounds_full=problem.upper_bounds,
            scale_eps_mg_per_l=problem.solver_config["scale_eps_mg_per_l"],
        )
        if problem.dose_constraints is not None and not problem.dose_constraints.accepts(
            updated_weights[problem.variable_mask]
        ):
            return weights, achieved_elements, False
        changed = bool(np.any(np.abs(updated_weights - weights) > 1e-12))
        return updated_weights, updated_elements, changed

    def _solve_once(self, variant: _Variant) -> _VariantResult:
        cached = self._solved_variants.get(variant)
        if cached is not None:
            return cached

        use_relative_weighting, supplier_enabled, underfill_enabled = variant
        problem = self.problem
        config = problem.solver_config

        def fit_doses(A, b, upper_bounds, *, tol=1e-10):
            if problem.dose_constraints is None:
                return _bounded_nnls(A, b, upper_bounds, tol=tol)
            return _constrained_nnls(A, b, upper_bounds, constraints=problem.dose_constraints, tol=tol)

        solved_weights = _solve_weights(
            problem.matrix,
            problem.remaining_targets,
            problem.fixed_weights,
            problem.variable_mask,
            relative_weighting=use_relative_weighting,
            objective_keys=problem.objective_keys,
            targets_raw=problem.targets,
            n_form_priority_weights=config["n_form_priority_weights"],
            n_total_governor_enabled=config["n_total_governor_enabled"],
            n_total_governor_weight=config["n_total_governor_weight"],
            overshoot_penalty=config["overshoot_penalty"],
            irls_max_outer_iter=config["irls_max_outer_iter"],
            scale_eps_mg_per_l=config["scale_eps_mg_per_l"],
            upper_bounds=problem.upper_bounds,
            dose_fit=fit_doses,
        )
        weights = problem.fixed_weights.copy()
        weights[problem.variable_mask] += solved_weights
        achieved_elements = self._achieved_for_weights(weights)

        if supplier_enabled:
            weights, achieved_elements, _ = self._apply_singleton_pass(
                weights,
                achieved_elements,
                mode="overshoot",
                share_threshold=config["singleton_share_threshold"],
                use_potential_share=False,
            )

        if underfill_enabled:
            for _ in range(config["singleton_underfill_max_iter"]):
                weights, achieved_elements, changed = self._apply_singleton_pass(
                    weights,
                    achieved_elements,
                    mode="underfill",
                    share_threshold=config["singleton_underfill_share_threshold"],
                    use_potential_share=True,
                )
                if not changed:
                    break

        fertilizers_out, _ = _build_solution_payload(
            weights=weights,
            allowed=problem.allowed,
            liters=problem.liters,
            recipe=problem.recipe,
        )
        result = fertilizers_out, achieved_elements
        self._solved_variants[variant] = result
        return result

    def solve(self, variant: _Variant) -> _VariantResult:
        result = self._solve_once(variant)
        use_relative_weighting, supplier_enabled, underfill_enabled = variant
        config = self.problem.solver_config
        if use_relative_weighting and not (config["n_total_governor_enabled"] or config["n_form_priority_weights"]):
            unweighted = self._solve_once((False, supplier_enabled, underfill_enabled))
            weighted_score = _score_percent_errors(
                self.problem.objective_keys,
                self.problem.targets,
                result[1],
                scale_eps_mg_per_l=config["scale_eps_mg_per_l"],
            )
            unweighted_score = _score_percent_errors(
                self.problem.objective_keys,
                self.problem.targets,
                unweighted[1],
                scale_eps_mg_per_l=config["scale_eps_mg_per_l"],
            )
            if unweighted_score < weighted_score:
                return unweighted
        return result


def _select_solver_variant(problem: _PreparedProblem, runner: _VariantRunner) -> _VariantResult:
    config = problem.solver_config
    current_variant = (
        config["relative_weighting"],
        config["singleton_supplier_enabled"],
        config["singleton_underfill_enabled"],
    )
    best_result = runner.solve(current_variant)
    if config["nitrogen_objective_mode"] != "n_total_only" or not _uses_default_solver_portfolio(config):
        return best_result

    variants = (
        current_variant,
        (True, False, current_variant[2]),
        (False, current_variant[1], current_variant[2]),
        (False, False, current_variant[2]),
    )
    best_score = _default_portfolio_score(
        problem.objective_keys,
        problem.targets,
        best_result[1],
    )
    for candidate in dict.fromkeys(variants):
        if candidate == current_variant:
            continue
        candidate_result = runner.solve(candidate)
        candidate_score = _default_portfolio_score(
            problem.objective_keys,
            problem.targets,
            candidate_result[1],
        )
        if candidate_score < best_score:
            best_result = candidate_result
            best_score = candidate_score
    return best_result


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


def _solve_mass_nnls(problem: _PreparedProblem) -> SolveResult:
    """Minimize the unweighted squared elemental error in canonical mg/L."""
    return _build_solve_result(problem, _VariantRunner(problem).solve((False, False, False)))


def _solve_relative_minimax(problem: _PreparedProblem) -> SolveResult:
    """Reuse the staged HiGHS LP; optimize preventable relative deviations."""
    keys = problem.objective_keys
    variable = problem.matrix[:, problem.variable_mask]
    targets = np.asarray([problem.targets[key] for key in keys], dtype=float)
    water = np.asarray([problem.water_elements_mg_l.get(key, 0.0) for key in keys], dtype=float)
    base = water + problem.matrix @ problem.fixed_weights
    # Remove only the mathematically unavoidable error from the optimization.
    # The original targets remain unchanged in the result and diagnostics.
    effective = np.maximum(targets, base)
    scales = np.where(targets > 0, targets, problem.solver_config["scale_eps_mg_per_l"])
    net = (effective - base) / scales
    scope = normalize_nutrient_bounds(problem.recipe.get("nutrient_bounds_mg_per_l"))
    hard_rows = []
    hard_rhs = []
    if scope:
        scope_keys = list(scope)
        matrix = _build_matrix(
            problem.allowed,
            problem.molar_masses,
            scope_keys,
            problem.liters,
            urea_as_nh4=bool(problem.recipe.get("urea_as_nh4", False)),
        )
        scope_base = matrix @ problem.fixed_weights + np.asarray(
            [problem.water_elements_mg_l.get(key, 0.0) for key in scope_keys]
        )
        for i, key in enumerate(scope_keys):
            limits = scope[key]
            row = matrix[i, problem.variable_mask]
            if "maximum" in limits:
                hard_rows.append(row)
                hard_rhs.append(limits["maximum"] - scope_base[i])
            if "minimum" in limits:
                hard_rows.append(-row)
                hard_rhs.append(scope_base[i] - limits["minimum"])
    cols = variable.shape[1]
    weights = problem.fixed_weights.copy()
    stages = []
    status = "optimized"
    prices = problem.recipe.get("fertilizer_prices_per_kg")
    costs = _costs_per_dose_unit(problem, prices) if prices is not None else None
    dose_costs = (
        np.asarray([costs[fert.name] for fert, use in zip(problem.allowed, problem.variable_mask, strict=True) if use])
        if costs is not None
        else None
    )
    try:
        fit = solve_hierarchical_priorities(
            variable / scales[:, None],
            net,
            problem.upper_bounds[problem.variable_mask],
            [(problem.target_priorities[key]["under"], problem.target_priorities[key]["over"]) for key in keys],
            np.asarray(
                [
                    float(fertilizer.weight_factor or 1.0)
                    for fertilizer, use in zip(problem.allowed, problem.variable_mask, strict=True)
                    if use
                ],
                dtype=float,
            ),
            hard_matrix=problem.dose_constraints.matrix
            if problem.dose_constraints is not None
            else np.asarray(hard_rows, dtype=float).reshape((len(hard_rows), cols)),
            hard_targets=problem.dose_constraints.rhs
            if problem.dose_constraints is not None
            else np.asarray(hard_rhs, dtype=float),
            dose_costs=dose_costs,
        )
        weights[problem.variable_mask] += fit.doses
        stages = [
            {
                "priority": stage.priority,
                "max_scaled_error": stage.max_error_mg_per_l,
                "total_scaled_error": stage.total_error_mg_per_l,
            }
            for stage in fit.stages
        ]
    except InfeasiblePriorityProblem:
        status = "constraints_infeasible"
    result = _build_solve_result(
        problem, _VariantRunner(problem)._build_solution_for_weights(weights), verify_economics=False
    )
    diagnostics = result.nutrient_diagnostics
    rows = diagnostics["elements"]
    if status != "optimized" or any(
        rows[key]["final_known_contribution_mg_per_l"] > limits.get("maximum", float("inf")) + 1e-7
        or (
            "minimum" in limits
            and (rows[key]["final_mg_per_l"] is None or rows[key]["final_mg_per_l"] < limits["minimum"] - 1e-7)
        )
        for key, limits in scope.items()
    ):
        diagnostics["feasibility"]["application_status"] = "draft_only"
        if status == "optimized":
            status = "candidate_unverified"
    diagnostics["relative_minimax"] = {
        "status": status,
        "objective": "lexicographic_max_then_sum_scaled_preventable_error",
        "stages": stages,
        "unavoidable_water_excess_mg_per_l": {
            key: float(water[i] - targets[i]) for i, key in enumerate(keys) if water[i] > targets[i]
        },
        "unavoidable_fixed_and_water_excess_mg_per_l": {
            key: float(base[i] - targets[i]) for i, key in enumerate(keys) if base[i] > targets[i]
        },
        "additional_above_baseline_mg_per_l": {
            key: max(0.0, result.achieved_elements_mg_l.get(key, 0.0) - float(base[i]))
            for i, key in enumerate(keys)
            if base[i] > targets[i]
        },
        "zero_target_scale_mg_per_l": problem.solver_config["scale_eps_mg_per_l"],
    }
    if costs is not None:
        if status != "optimized":
            economic_status = "no_verified_improvement"
        elif not np.any(problem.variable_mask & (problem.upper_bounds > 0)):
            economic_status = "no_variable_doses"
        else:
            economic_status = "cost_optimized"
        diagnostics["relative_minimax"]["economics_status"] = economic_status
        diagnostics["economics"] = _price_result(result.fertilizers, costs, problem.liters, economic_status)
    return result


def _solve_hierarchical(problem: _PreparedProblem) -> SolveResult:
    variable_matrix = problem.matrix[:, problem.variable_mask]
    variable_upper_bounds = problem.upper_bounds[problem.variable_mask]
    remaining_targets = problem.remaining_targets - problem.matrix @ problem.fixed_weights
    variable_fertilizers = [
        fertilizer for fertilizer, variable in zip(problem.allowed, problem.variable_mask, strict=True) if variable
    ]
    priority_result = solve_hierarchical_priorities(
        variable_matrix,
        remaining_targets,
        variable_upper_bounds,
        [
            (
                problem.target_priorities[key]["under"],
                problem.target_priorities[key]["over"],
            )
            for key in problem.objective_keys
        ],
        np.asarray([float(fertilizer.weight_factor or 1.0) for fertilizer in variable_fertilizers], dtype=float),
        hard_matrix=problem.dose_constraints.matrix if problem.dose_constraints is not None else None,
        hard_targets=problem.dose_constraints.rhs if problem.dose_constraints is not None else None,
    )
    weights = problem.fixed_weights.copy()
    weights[problem.variable_mask] += priority_result.doses
    variant_result = _VariantRunner(problem)._build_solution_for_weights(weights)
    return _build_solve_result(
        problem,
        variant_result,
        priority_stages=[
            {
                "priority": stage.priority,
                "max_error_mg_per_l": stage.max_error_mg_per_l,
                "total_error_mg_per_l": stage.total_error_mg_per_l,
            }
            for stage in priority_result.stages
        ],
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


def _solve_balanced_nutrients(problem: _PreparedProblem) -> SolveResult:
    """Fit relative nutrient deviations within explicitly declared limits."""
    from scipy.optimize import linprog

    screening = _screen_fertilizer_selection(problem)
    keys = [key for key in problem.objective_keys if problem.targets[key] > 0]
    scope = normalize_nutrient_bounds(problem.recipe.get("nutrient_bounds_mg_per_l"))
    for key, target in problem.targets.items():
        if target == 0:
            scope.setdefault(key, {})["maximum"] = 0.0

    all_keys = list(dict.fromkeys([*keys, *scope]))
    matrix = _build_matrix(
        problem.allowed,
        problem.molar_masses,
        all_keys,
        problem.liters,
        urea_as_nh4=bool(problem.recipe.get("urea_as_nh4", False)),
    )
    base = matrix @ problem.fixed_weights + [problem.water_elements_mg_l.get(key, 0.0) for key in all_keys]
    variable = matrix[:, problem.variable_mask]
    columns = variable.shape[1]
    relative_rows = np.asarray([problem.targets[key] for key in keys])
    scaled = variable[: len(keys)] / relative_rows[:, None]
    net_target = (relative_rows - base[: len(keys)]) / relative_rows
    identity = np.eye(len(keys))
    inequalities = [*np.column_stack((scaled, -identity)), *np.column_stack((-scaled, -identity))]
    rhs = [*net_target, *-net_target]
    if problem.dose_constraints is not None:
        for row, limit in zip(problem.dose_constraints.matrix, problem.dose_constraints.rhs, strict=True):
            inequalities.append(np.r_[row, np.zeros(len(keys))])
            rhs.append(limit)
    else:
        for i, key in enumerate(all_keys):
            if key not in scope:
                continue
            row = np.r_[variable[i], np.zeros(len(keys))]
            limits = scope[key]
            if "maximum" in limits:
                inequalities.append(row)
                rhs.append(limits["maximum"] - base[i])
            if "minimum" in limits:
                inequalities.append(-row)
                rhs.append(base[i] - limits["minimum"])

    caps = problem.upper_bounds[problem.variable_mask]
    weights = problem.fixed_weights.copy()
    if columns and inequalities:
        fit = linprog(
            np.r_[np.zeros(columns), np.ones(len(keys))],
            A_ub=np.asarray(inequalities),
            b_ub=np.asarray(rhs),
            bounds=[(0.0, None if np.isinf(cap) else float(cap)) for cap in caps] + [(0.0, None)] * len(keys),
            method="highs",
        )
        if fit.success:
            doses = fit.x[:columns]
            if not (np.all(np.isfinite(doses)) and np.all(doses >= 0) and np.all(doses <= caps)):
                raise ValueError("Balanced nutrient fit returned an invalid dose")
            weights[problem.variable_mask] += doses
        status = "optimized" if fit.success else "constraints_infeasible" if fit.status == 2 else "undetermined"
    else:
        status = "fixed_doses_only"

    result = _build_solve_result(problem, _VariantRunner(problem)._build_solution_for_weights(weights))
    diagnostics = result.nutrient_diagnostics
    final = diagnostics["elements"]
    if status in {"constraints_infeasible", "undetermined"}:
        diagnostics["feasibility"]["application_status"] = "draft_only"
    if any(
        final[key]["final_known_contribution_mg_per_l"] > limits.get("maximum", float("inf")) + 1e-7
        or (
            "minimum" in limits
            and (final[key]["final_mg_per_l"] is None or final[key]["final_mg_per_l"] < limits["minimum"] - 1e-7)
        )
        for key, limits in scope.items()
    ):
        status = "constraints_infeasible" if status == "constraints_infeasible" else "candidate_unverified"
        diagnostics["feasibility"]["application_status"] = "draft_only"
    diagnostics["balanced_nutrients"] = {
        "status": status,
        "objective": "sum_absolute_relative_deviations",
        "objective_elements": keys,
        "ammonium_source_options": screening["ammonium_source_options"],
        "fertilizer_screen": screening,
    }
    return result


def _evaluate_ammonium_remedies(problem: _PreparedProblem, baseline: SolveResult) -> dict:
    """Adapt FlahaX evaluated_remedies: re-solve independent catalogue additions.

    Only the existing solver and acceptance checks decide the outcome.
    Missing water stays unknown; lower-bound differences are conditional.
    """
    screen = _screen_fertilizer_selection(problem)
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
            candidate = solve_recipe_data(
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


def _review_manual_report(result: SolveResult) -> None:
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


def _prefer_balanced_macro_draft(baseline: SolveResult, candidate: SolveResult) -> bool:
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


def _review_farmer_forms(result, recipe, problem, ferts, mm, water_profile_data, water_profile_path):
    """Try the existing relative optimizer, preserving original targets and fixed doses."""
    if not farmer_form_review_enabled(recipe):
        return result
    config = {
        **problem.solver_config,
        "solver_model": "relative_minimax",
        "nitrogen_objective_mode": "as_targets",
        "s_objective_enabled": True,
    }
    candidate = solve_recipe_data(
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
        alternatives["specified_n_forms"] = solve_recipe_data(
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


def solve_recipe_data(
    recipe: dict,
    *,
    ferts: Dict[str, Fertilizer] | None = None,
    mm: Dict[str, float] | None = None,
    water_profile_data: dict | None = None,
    water_profile_path: Path | None = None,
    evaluate_remedies: bool = False,
    balance_farmer_draft: bool = False,
) -> SolveResult:
    problem = _prepare_solve_problem(
        recipe,
        ferts=ferts,
        mm=mm,
        water_profile_data=water_profile_data,
        water_profile_path=water_profile_path,
    )
    problem.dose_constraints = _declared_dose_constraints(problem)
    if problem.dose_constraints is not None and problem.dose_constraints.seed is None:
        result = _minimum_violation_result(problem, problem.dose_constraints)
    elif problem.solver_config["solver_model"] == "relative_minimax":
        result = _solve_relative_minimax(problem)
    elif problem.solver_config["balanced_nutrients"]:
        result = _solve_balanced_nutrients(problem)
    elif problem.solver_config["solver_model"] == "mass_nnls":
        result = _solve_mass_nnls(problem)
    elif problem.solver_config["solver_model"] == "hierarchical":
        result = _solve_hierarchical(problem)
    else:
        result = _build_solve_result(problem, _select_solver_variant(problem, _VariantRunner(problem)))
    result = _validate_solve_result(result)
    _review_manual_report(result)
    feasibility = result.nutrient_diagnostics["feasibility"]
    if balance_farmer_draft and farmer_form_review_enabled(recipe):
        result = _review_farmer_forms(result, recipe, problem, ferts, mm, water_profile_data, water_profile_path)
    elif (
        # Retain the explicitly requested legacy balanced-macro review only.
        # Never silently replace other specialist algorithms or N objectives.
        balance_farmer_draft
        and problem.solver_config["balanced_nutrients"]
        and problem.solver_config["solver_model"] == "nnls_tuning"
        and feasibility["application_status"] == "draft_only"
        and any(warning["code"] == "water_excess" for warning in feasibility["warnings"])
        and len({"N_total", "P", "K", "Ca", "Mg"} & problem.targets.keys()) > 1
        and problem.targets.get("N_total", 0) > 0
        and problem.solver_config["nitrogen_objective_mode"] != "n_forms_only"
        and not problem.solver_config["target_priorities"]
        and (problem.dose_constraints is None or problem.dose_constraints.seed is not None)
    ):
        candidate = solve_recipe_data(
            {
                **recipe,
                "solver_config": {
                    **problem.solver_config,
                    "solver_model": "relative_minimax",
                    "nitrogen_objective_mode": "n_total_only",
                    "s_objective_enabled": True,
                },
            },
            ferts=ferts,
            mm=mm,
            water_profile_data=water_profile_data,
            water_profile_path=water_profile_path,
        )
        if _prefer_balanced_macro_draft(result, candidate):
            candidate.nutrient_diagnostics["feasibility"]["application_status"] = "draft_only"
            result = candidate
            _review_manual_report(result)
    if evaluate_remedies:
        result.nutrient_diagnostics["evaluated_remedies"] = _evaluate_ammonium_remedies(problem, result)
    return result


def solve_recipe(
    recipe_path: Path,
    water_profile_path: Path | None = None,
    solver_config_overrides: dict | None = None,
) -> SolveResult:
    recipe = load_recipe(recipe_path)
    if solver_config_overrides:
        recipe = dict(recipe)
        solver_config = dict(recipe.get("solver_config") or {})
        solver_config.update(solver_config_overrides)
        recipe["solver_config"] = solver_config
    return solve_recipe_data(recipe, water_profile_path=water_profile_path)
