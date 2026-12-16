"""Existing numerical variant selection and independent dose reconstruction."""

from __future__ import annotations

from typing import Dict, List

import numpy as np

from .chemistry import Fertilizer
from .nutrition_calculation import compute_solution
from .solver_config import SOLVER_CONFIG_DEFAULTS
from .solver_numeric import (
    _bounded_nnls,
    _default_portfolio_score,
    _score_percent_errors,
    _singleton_supplier_pass,
    _solve_weights,
)
from .solver_problem import _PreparedProblem, _constrained_nnls

DEFAULT_SOLVER_CONFIG = dict(SOLVER_CONFIG_DEFAULTS)
SOLVER_OUTPUT_DOSE_EPSILON = 1e-10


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
