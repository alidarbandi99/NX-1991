"""Specialized policies for the single nutrition solver.

These modes consume the shared prepared problem, numerical primitives, result
builder and independent review. The public solver owns selection and dispatch.
"""

from __future__ import annotations

import numpy as np

from .nutrient_diagnostics import normalize_nutrient_bounds
from .priority_solver import InfeasiblePriorityProblem, solve_hierarchical_priorities
from .solver_problem import _build_matrix, _DoseConstraints, _PreparedProblem
from .solver_result import SolveResult, _build_solve_result
from .solver_review import _costs_per_dose_unit, _price_result, nutrient_bounds_exceeded
from .solver_selection import _screen_fertilizer_selection
from .solver_variants import _VariantRunner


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
        keys = problem.objective_keys
        if problem.solver_config["balanced_nutrients"]:
            # Keep the balanced solver's original positive-target relative L1
            # objective even in the diagnostic fit. Zero targets are already
            # handled by the first-stage bound violation, not counted twice.
            indices = [i for i, key in enumerate(keys) if problem.targets[key] > 0]
            scales = np.array([problem.targets[keys[i]] for i in indices])
        else:
            indices = list(range(len(keys)))
            scales = np.array(
                [max(abs(problem.targets[key]), problem.solver_config["scale_eps_mg_per_l"]) for key in keys]
            )
        design = problem.matrix[indices][:, problem.variable_mask] / scales[:, None]
        target = (problem.remaining_targets - problem.matrix @ problem.fixed_weights)[indices] / scales
        k = len(indices)
        rows = np.vstack(
            [
                np.c_[hard, -np.eye(m), np.zeros((m, k))],
                np.r_[np.zeros(n), np.ones(m), np.zeros(k)][None, :],
                np.c_[design, np.zeros((k, m)), -np.eye(k)],
                np.c_[-design, np.zeros((k, m)), -np.eye(k)],
            ]
        )
        # A first-stage residual can make its optimum infeasible in stage two.
        # Retry both stages at higher precision without raising the violation budget.
        for options in (None, {"primal_feasibility_tolerance": 1e-10, "dual_feasibility_tolerance": 1e-10}):
            first = linprog(
                np.r_[np.zeros(n), np.ones(m)],
                A_ub=np.c_[hard, -np.eye(m)],
                b_ub=budget,
                bounds=bounds + [(0.0, None)] * m,
                method="highs",
                options=options,
            )
            if not first.success:
                raise ValueError(f"Minimum nutrient violation could not be determined: {first.message}")
            second = linprog(
                np.r_[np.zeros(n + m), np.ones(k)],
                A_ub=rows,
                b_ub=np.r_[budget, first.fun, target, -target],
                bounds=bounds + [(0.0, None)] * (m + k),
                method="highs",
                options=options,
            )
            if second.status != 2:
                break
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
    if status != "optimized" or nutrient_bounds_exceeded(rows, scope):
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
        if fit.status == 2 and problem.dose_constraints is None and scope:
            # A zero target may already be exceeded by water or a fixed dose.
            # The strict LP is infeasible, but its diagnostic counterpart can
            # still fit other nutrients without increasing the minimum excess.
            # Preserve the original target and the blocked application status.
            hard = np.asarray(inequalities[2 * len(keys) :], dtype=float)[:, :columns]
            limits = np.asarray(rhs[2 * len(keys) :], dtype=float)
            if len(limits):
                return _minimum_violation_result(problem, _DoseConstraints(hard, limits, np.ones(len(limits)), None))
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
    if nutrient_bounds_exceeded(final, scope):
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
