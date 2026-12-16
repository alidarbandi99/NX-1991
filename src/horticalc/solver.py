from __future__ import annotations

from pathlib import Path
from typing import Dict

from .chemistry import Fertilizer
from .data_io import load_recipe
from .material_quality import audit_materials as audit_materials
from .nutrient_diagnostics import assess_target_feasibility as assess_target_feasibility
from .nutrient_diagnostics import build_nutrient_diagnostics as build_nutrient_diagnostics
from .nutrient_diagnostics import normalize_nutrient_bounds as normalize_nutrient_bounds
from .nutrition_calculation import compute_solution as compute_solution
from .priority_solver import InfeasiblePriorityProblem as InfeasiblePriorityProblem
from .priority_solver import solve_hierarchical_priorities as solve_hierarchical_priorities
from .solver_config import SOLVER_CONFIG_DEFAULTS as SOLVER_CONFIG_DEFAULTS
from .solver_config import resolve_solver_config
from .solver_numeric import _bounded_nnls as _bounded_nnls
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
from .solver_numeric import _solve_weights as _solve_weights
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
from .solver_result import SolveResult as SolveResult
from .solver_result import _build_solve_result as _build_solve_result
from .solver_result import _validate_solve_result as _validate_solve_result
from .solver_review import _costs_per_dose_unit as _costs_per_dose_unit
from .solver_review import _nutrient_ratios as _nutrient_ratios
from .solver_review import _prefer_balanced_macro_draft as _prefer_balanced_macro_draft
from .solver_review import _price_result as _price_result
from .solver_review import _review_manual_report as _review_manual_report
from .solver_review import farmer_fit_score as farmer_fit_score
from .solver_review import farmer_form_review_enabled as farmer_form_review_enabled
from .solver_review import unallocated_nitrogen_forms as unallocated_nitrogen_forms
from .solver_review import nutrient_bounds_exceeded as nutrient_bounds_exceeded
from .solver_review import review_farmer_forms
from .solver_selection import _screen_fertilizer_selection as _screen_fertilizer_selection
from .solver_selection import screen_fertilizer_selection as screen_fertilizer_selection
from .solver_selection import evaluate_ammonium_remedies
from .solver_strategies import _minimum_violation_result as _minimum_violation_result
from .solver_strategies import _solve_mass_nnls as _solve_mass_nnls
from .solver_strategies import _solve_relative_minimax as _solve_relative_minimax
from .solver_strategies import _solve_hierarchical as _solve_hierarchical
from .solver_strategies import _solve_balanced_nutrients as _solve_balanced_nutrients
from .solver_variants import DEFAULT_SOLVER_CONFIG as DEFAULT_SOLVER_CONFIG
from .solver_variants import SOLVER_OUTPUT_DOSE_EPSILON as SOLVER_OUTPUT_DOSE_EPSILON
from .solver_variants import _Variant as _Variant
from .solver_variants import _VariantResult as _VariantResult
from .solver_variants import _VariantRunner as _VariantRunner
from .solver_variants import _build_solution_payload as _build_solution_payload
from .solver_variants import _select_solver_variant as _select_solver_variant
from .solver_variants import _solver_config_value_matches_default as _solver_config_value_matches_default
from .solver_variants import _uses_default_solver_portfolio as _uses_default_solver_portfolio

def _evaluate_ammonium_remedies(problem: _PreparedProblem, baseline: SolveResult) -> dict:
    return evaluate_ammonium_remedies(problem, baseline, solve_candidate=solve_recipe_data,
                                       screen_selection=_screen_fertilizer_selection)


def _review_farmer_forms(result, recipe, problem, ferts, mm, water_profile_data, water_profile_path):
    return review_farmer_forms(result, recipe, problem, ferts, mm, water_profile_data, water_profile_path,
                               solve_candidate=solve_recipe_data)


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
