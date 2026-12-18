"""Prepare the existing solver problem from validated water, targets, material assays and declared constraints."""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
from typing import Any, Dict, List

import numpy as np

from .chemistry import (
    ALLOWED_TARGET_KEYS,
    FERTILIZER_N_FORM_OUTPUT_KEYS,
    N_FORM_KEYS,
    OTHER_ELEMENT_FORMS,
    OXIDE_ELEMENT_FORMS,
    Fertilizer,
)
from .data_io import load_fertilizers, load_molar_masses, resolve_recipe_water
from .material_quality import validate_assay_mass
from .nutrient_conversion import _form_to_element, _oxide_to_element
from .nutrient_diagnostics import normalize_nutrient_bounds
from .nutrition_calculation import compute_solution
from .solver_config import DEFAULT_TARGET_PRIORITY, NITROGEN_OBJECTIVE_MODES, resolve_solver_config
from .solver_numeric import _bounded_nnls
from .validation import non_negative_float, percentage_float, positive_float, unique_strings
from .water_evidence import WaterValue, validate_water_values

ALWAYS_IGNORED_TARGETS: frozenset[str] = frozenset()
S_TARGETS = {"S"}

# Conservative hydroponic solver policy, not measured crop-specific thresholds.
# Fractions use elemental N in the delivered solution. No unrequested urea.
# Cl in mg/L, carbonate-equivalent screening budget in meq/L, final solution pH.
MAX_N_FRACTIONS = {"N_NH4": 0.20, "N_UREA": 0.05}
MAX_CHLORIDE = 70.0
MAX_ALKALINITY = 2.0
PH_RANGE = (5.5, 7.0)


def _normalize_targets(targets: Dict[str, float]) -> Dict[str, float]:
    cleaned: Dict[str, float] = {}
    for key, value in (targets or {}).items():
        if key is None:
            continue
        key_text = str(key)
        if key_text not in ALLOWED_TARGET_KEYS:
            raise ValueError(f"Invalid target key: {key_text}")
        target_value = non_negative_float(value, f"target {key_text}")
        cleaned[key_text] = target_value
    return cleaned


def _objective_keys(
    targets: Dict[str, float],
    *,
    nitrogen_objective_mode: str = "as_targets",
    s_objective_enabled: bool = True,
    include_zero_n_forms: bool = False,
) -> List[str]:
    if nitrogen_objective_mode not in NITROGEN_OBJECTIVE_MODES:
        allowed = ", ".join(sorted(NITROGEN_OBJECTIVE_MODES))
        raise ValueError(f"Unknown nitrogen_objective_mode: {nitrogen_objective_mode!r}; expected one of {allowed}")
    keys = []
    for key, val in targets.items():
        include_zero_n_form = (nitrogen_objective_mode == "n_forms_only" or include_zero_n_forms) and key in N_FORM_KEYS
        if val == 0 and not include_zero_n_form:
            continue
        key_upper = key.upper()
        if key_upper in ALWAYS_IGNORED_TARGETS:
            continue
        if key_upper in S_TARGETS and not s_objective_enabled:
            continue
        keys.append(key)
    if nitrogen_objective_mode == "n_total_only":
        return [key for key in keys if key not in N_FORM_KEYS]
    if nitrogen_objective_mode == "n_forms_only":
        return [key for key in keys if key != "N_total"]
    return keys


def _fertilizer_element_contrib_per_g(
    fert: Fertilizer, mm: Dict[str, float], *, urea_as_nh4: bool = False
) -> Dict[str, float]:
    validate_assay_mass(fert.comp, mm)
    elements: Dict[str, float] = {}
    wf = positive_float(fert.weight_factor, f"weight_factor for {fert.name}")

    def add(key: str, value: float) -> None:
        if value == 0:
            return
        elements[key] = elements.get(key, 0.0) + value

    for form, frac in fert.comp.items():
        mg_per_g = float(frac) * 1000.0 * wf
        n_form_key = FERTILIZER_N_FORM_OUTPUT_KEYS.get("NH4" if form == "UREA" and urea_as_nh4 else form)
        if n_form_key is not None:
            add("N_total", mg_per_g)
            add(n_form_key, mg_per_g)
            continue
        if form in OXIDE_ELEMENT_FORMS:
            element, mg_el = _oxide_to_element(mg_per_g, mm, form)
            add(element, mg_el)
            continue
        if form in OTHER_ELEMENT_FORMS:
            element, mg_el = _form_to_element(mg_per_g, mm, form)
            add(element, mg_el)
            continue
        if form == "HCO3":
            add("HCO3", mg_per_g)
            continue

    return elements


def _build_matrix(
    fertilizers: List[Fertilizer],
    mm: Dict[str, float],
    keys: List[str],
    liters: float,
    *,
    urea_as_nh4: bool = False,
) -> np.ndarray:
    matrix = np.zeros((len(keys), len(fertilizers)))
    for col, fert in enumerate(fertilizers):
        contrib = _fertilizer_element_contrib_per_g(fert, mm, urea_as_nh4=urea_as_nh4)
        for row, key in enumerate(keys):
            value = contrib.get(key, 0.0) / liters
            if not np.isfinite(value):
                raise ValueError("Solver contribution matrix must be finite")
            matrix[row, col] = value
    return matrix


@dataclass
class _PreparedProblem:
    recipe: dict
    fertilizers: Dict[str, Fertilizer]
    molar_masses: Dict[str, float]
    liters: float
    water_mg_l: Dict[str, WaterValue]
    water_elements_mg_l: Dict[str, float]
    ro_water_mg_l: Dict[str, WaterValue] | None
    water_blend: dict[str, Any]
    osmosis_percent: float
    targets: Dict[str, float]
    objective_keys: List[str]
    ignored_elements: List[str]
    target_priorities: Dict[str, Dict[str, int]]
    allowed: List[Fertilizer]
    fixed_weights: np.ndarray
    variable_mask: np.ndarray
    upper_bounds: np.ndarray
    matrix: np.ndarray
    remaining_targets: np.ndarray
    solver_config: dict[str, Any]
    dose_constraints: _DoseConstraints | None = None


@dataclass(frozen=True)
class _DoseConstraints:
    matrix: np.ndarray
    rhs: np.ndarray
    scales: np.ndarray
    seed: np.ndarray | None
    labels: tuple[str, ...] = ()

    def accepts(self, doses: np.ndarray) -> bool:
        return bool(np.all(self.matrix @ doses <= self.rhs + 1e-8 * self.scales))


def _declared_dose_constraints(problem: _PreparedProblem) -> _DoseConstraints | None:
    from scipy.optimize import linprog

    scope = normalize_nutrient_bounds(problem.recipe.get("nutrient_bounds_mg_per_l"))
    scope.setdefault("Cl", {})
    scope["Cl"]["maximum"] = min(scope["Cl"].get("maximum", MAX_CHLORIDE), MAX_CHLORIDE)
    # An explicit zero target retains its existing absolute tolerance.
    for key, target in problem.targets.items():
        if target == 0 and key not in problem.ignored_elements:
            limits = scope.setdefault(key, {})
            limits["maximum"] = min(limits.get("maximum", 1e-7), 1e-7)
    keys = list(scope)
    full = _build_matrix(
        problem.allowed,
        problem.molar_masses,
        keys,
        problem.liters,
        urea_as_nh4=bool(problem.recipe.get("urea_as_nh4", False)),
    )
    base = full @ problem.fixed_weights + np.array([problem.water_elements_mg_l.get(key, 0.0) for key in keys])
    variable = full[:, problem.variable_mask]
    rows, rhs, scales, labels = [], [], [], []
    for i, key in enumerate(keys):
        for side, sign in (("maximum", 1.0), ("minimum", -1.0)):
            if side in scope[key]:
                limit = scope[key][side]
                labels.append(f"{key} {'≤' if side == 'maximum' else '≥'} {limit:g} mg/L")
                rows.append(sign * variable[i])
                rhs.append(sign * (limit - base[i]))
                scales.append(max(1.0, limit))
    # Use original N forms even if the display combines urea with ammonium.
    nitrogen = _build_matrix(problem.allowed, problem.molar_masses, ["N_total", *MAX_N_FRACTIONS], problem.liters)
    water_n = problem.water_elements_mg_l
    for (form, share), vector in zip(MAX_N_FRACTIONS.items(), nitrogen[1:], strict=True):
        labels.append(f"{form} ≤ {share:.0%} N")
        row = vector - share * nitrogen[0]
        rows.append(row[problem.variable_mask])
        rhs.append(share * water_n.get("N_total", 0) - water_n.get(form, 0) - row @ problem.fixed_weights)
        scales.append(1.0)
    matrix, rhs, scales = np.asarray(rows), np.asarray(rhs), np.asarray(scales)
    caps = problem.upper_bounds[problem.variable_mask]
    if not len(caps):
        seed = np.zeros(0) if np.all(rhs >= -1e-8 * scales) else None
    else:
        # Seek an exact feasible seed first. Prefer nitrate and low chloride
        # among exact fits. Fall back to the original bounded fit if incompatible.
        equality = problem.matrix[:, problem.variable_mask]
        target = problem.remaining_targets - problem.matrix @ problem.fixed_weights
        # Constant residuals (e.g. unavailable Si) cannot change the optimum.
        active = np.any(equality != 0, axis=1)
        equality, target = equality[active], target[active]
        penalty = (nitrogen[1] + 2 * nitrogen[2] + full[keys.index("Cl")])[problem.variable_mask]
        bounds = [(0.0, None if np.isinf(cap) else float(cap)) for cap in caps]
        fit = linprog(
            penalty,
            A_ub=matrix / scales[:, None],
            b_ub=rhs / scales,
            A_eq=equality,
            b_eq=target,
            bounds=bounds,
            method="highs",
            options={"primal_feasibility_tolerance": 1e-9},
        )
        if not fit.success:
            fit = linprog(
                np.zeros(len(caps)),
                A_ub=matrix / scales[:, None],
                b_ub=rhs / scales,
                bounds=bounds,
                method="highs",
                options={"primal_feasibility_tolerance": 1e-9, "dual_feasibility_tolerance": 1e-9},
            )
        if not fit.success and fit.status != 2:
            raise ValueError(f"Nutrient constraint feasibility could not be determined: {fit.message}")
        seed = np.clip(fit.x, 0.0, caps) if fit.success else None
    result = _DoseConstraints(matrix, rhs, scales, seed, tuple(labels))
    if seed is not None and not result.accepts(seed):
        raise ValueError("Nutrient constraint feasibility certificate failed independent review")
    return result


def _constrained_nnls(A, b, caps, *, constraints: _DoseConstraints, tol=1e-10):
    """Minimize the existing weighted squared error over the declared polytope."""
    from scipy.optimize import Bounds, LinearConstraint, minimize

    active = np.any(A != 0, axis=1)
    if constraints.seed is not None and np.allclose(A[active] @ constraints.seed, b[active], atol=1e-10, rtol=1e-10):
        return constraints.seed.copy()
    initial = _bounded_nnls(A, b, caps, tol=tol)
    if constraints.accepts(initial):
        return initial
    seed = constraints.seed
    if seed is None:
        raise ValueError("Declared nutrient constraints are infeasible")
    scale = np.maximum(1.0, np.maximum(initial, seed))
    design = A * scale
    normalizer = max(1.0, float(np.linalg.norm(b)), float(np.linalg.norm(A @ seed)))
    design, target = design / normalizer, b / normalizer
    # Positive column scaling improves conditioning; the physical dose and bounds are unchanged.
    matrix = constraints.matrix * scale / constraints.scales[:, None]
    rhs = constraints.rhs / constraints.scales

    def objective(x):
        residual = design @ x - target
        return float(0.5 * (residual @ residual))

    def gradient(x):
        return design.T @ (design @ x - target)

    fit = minimize(
        objective,
        seed / scale,
        jac=gradient,
        method="SLSQP",
        bounds=Bounds(np.zeros(len(caps)), caps / scale),
        constraints=[LinearConstraint(matrix, -np.inf, rhs)],
        options={"ftol": 1e-13, "maxiter": 2000},
    )
    doses = np.clip(fit.x * scale, 0.0, caps)
    if not fit.success or not np.all(np.isfinite(doses)) or not constraints.accepts(doses):
        raise ValueError(f"Constrained least squares could not be verified: {fit.message}")
    return doses


def _fertilizer_stock_kg(values, fertilizers) -> dict[str, float]:
    if values is None:
        return {}
    if not isinstance(values, dict) or set(values) - fertilizers.keys():
        raise ValueError("Fertilizer stock must map known products to kilograms")
    return {name: non_negative_float(kg, f"stock kilograms for {name}") for name, kg in values.items()}


def _stock_dose_cap(fertilizer: Fertilizer, stock: dict[str, float]) -> float:
    factor = positive_float(fertilizer.weight_factor, f"weight_factor for {fertilizer.name}")
    return stock.get(fertilizer.name, float("inf")) * 1000 / factor


def _prepare_solve_problem(
    recipe: dict,
    *,
    ferts: Dict[str, Fertilizer] | None,
    mm: Dict[str, float] | None,
    water_profile_data: dict | None,
    water_profile_path: Path | None,
) -> _PreparedProblem:
    fertilizers = load_fertilizers() if ferts is None else ferts
    molar_masses = load_molar_masses() if mm is None else mm

    liters_value = recipe.get("liters", 10.0)
    liters = positive_float(10.0 if liters_value is None else liters_value, "liters")
    water_profile, frozen = resolve_recipe_water(recipe, water_profile_data, water_profile_path)
    osmosis_value = None if frozen else recipe.get("osmosis_percent")
    if osmosis_value is None:
        osmosis_value = water_profile.get("osmosis_percent", 0.0)
    osmosis_percent = percentage_float(osmosis_value, "osmosis_percent")
    raw_water = water_profile.get("mg_per_l")
    water_mg_l = validate_water_values({} if raw_water is None else raw_water)
    ro_water_mg_l = water_profile.get("ro_mg_per_l")
    if ro_water_mg_l is not None:
        ro_water_mg_l = validate_water_values(ro_water_mg_l)

    targets = _normalize_targets(recipe.get("targets") or recipe.get("targets_mg_per_l") or {})
    requested_config = recipe.get("solver_config")
    solver_config = resolve_solver_config(requested_config)
    objective_config = requested_config or {}
    uses_mass_objective = solver_config["solver_model"] in {"mass_nnls", "hierarchical"}
    # FlahaX fits each declared nitrogen form independently. An explicit
    # selection must reach every solver; preserve defaults for old recipes.
    nitrogen_mode = solver_config["nitrogen_objective_mode"]
    sulfur_enabled = solver_config["s_objective_enabled"]
    if uses_mass_objective:
        if "nitrogen_objective_mode" not in objective_config and targets.get("N_total", 0.0) == 0.0:
            nitrogen_mode = "as_targets"
        if "s_objective_enabled" not in objective_config:
            sulfur_enabled = True
    if solver_config["balanced_nutrients"]:
        nitrogen_mode = objective_config.get("nitrogen_objective_mode", "as_targets")
        sulfur_enabled = True
    if solver_config["solver_model"] == "relative_minimax":
        nitrogen_mode = objective_config.get("nitrogen_objective_mode", "as_targets")
        sulfur_enabled = objective_config.get("s_objective_enabled", True)
    objective_keys = _objective_keys(
        targets,
        nitrogen_objective_mode=nitrogen_mode,
        s_objective_enabled=sulfur_enabled,
        include_zero_n_forms=nitrogen_mode == "as_targets",
    )
    configured_ignored_elements = list(solver_config["ignored_elements"])
    ignored_element_set = set(configured_ignored_elements)
    target_priorities: dict[str, dict[str, int]] = {}
    if solver_config["solver_model"] in {"hierarchical", "relative_minimax"}:
        configured_priorities = solver_config["target_priorities"]
        active_objective_keys: list[str] = []
        ignored_elements: list[str] = []
        for key in objective_keys:
            configured = configured_priorities.get(key, {})
            under = int(configured.get("under", DEFAULT_TARGET_PRIORITY))
            over = int(configured.get("over", DEFAULT_TARGET_PRIORITY))
            if key in ignored_element_set:
                under = 0
                over = 0
            target_priorities[key] = {"under": under, "over": over}
            if under > 0 or over > 0:
                active_objective_keys.append(key)
            else:
                ignored_elements.append(key)
        objective_keys = active_objective_keys
    else:
        ignored_elements = configured_ignored_elements
        objective_keys = [key for key in objective_keys if key not in ignored_element_set]
    if not objective_keys:
        raise ValueError(
            "No solvable targets defined (all active targets are ignored, report-only, or disabled for this model)."
        )

    allowed_names = unique_strings(
        recipe.get("fertilizers_allowed", []),
        "fertilizers_allowed",
    )
    if not allowed_names:
        raise ValueError("fertilizers_allowed must list at least one fertilizer")
    allowed: list[Fertilizer] = []
    for name in allowed_names:
        if name not in fertilizers:
            raise KeyError(f"Unknown fertilizer in fertilizers_allowed: '{name}'")
        allowed.append(fertilizers[name])

    fixed_grams: dict[str, float] = {}
    for raw_name, value in (recipe.get("fixed_grams") or {}).items():
        name = str(raw_name)
        try:
            fixed_grams[name] = non_negative_float(value, "fixed_grams")
        except ValueError as exc:
            raise ValueError(f"{exc}: {name}") from exc
    adjusters = recipe.get("ph_adjuster_names", [])
    if not isinstance(adjusters, list) or not all(isinstance(name, str) for name in adjusters):
        raise ValueError("ph_adjuster_names must be a list of product names")
    if set(unique_strings(adjusters, "ph_adjuster_names")) - fixed_grams.keys():
        raise ValueError("ph_adjuster_names must be fixed doses in the solver")
    unknown_fixed = sorted(set(fixed_grams) - {fert.name for fert in allowed})
    if unknown_fixed:
        raise ValueError(f"fixed_grams not in fertilizers_allowed: {unknown_fixed}")

    fixed_weights = np.array(
        [fixed_grams.get(fert.name, 0.0) for fert in allowed],
        dtype=float,
    )
    stock = _fertilizer_stock_kg(recipe.get("fertilizer_stock_kg"), fertilizers)
    stock_caps = np.array([_stock_dose_cap(fert, stock) for fert in allowed], dtype=float)
    for fert, fixed, stock_cap in zip(allowed, fixed_weights, stock_caps, strict=True):
        if fixed > stock_cap:
            raise ValueError(f"Fixed dose exceeds declared stock for {fert.name}")
    upper_bounds = np.minimum(
        stock_caps,
        np.array(
            [
                np.inf
                if fert.name in fixed_grams or fert.solver_max_dose_per_l is None
                else non_negative_float(fert.solver_max_dose_per_l, f"solver_max_dose_per_l for {fert.name}") * liters
                for fert in allowed
            ],
            dtype=float,
        ),
    )
    for i, fert in enumerate(allowed):
        if fert.name in fixed_grams:
            continue
        if fert.catalogue_id in {"fert-0026", "fert-0027", "fert-0028", "fert-0029", "fert-0068"}:
            # Strong acid/base additions require explicit fixed pH adjustment.
            upper_bounds[i] = 0.0
        # HCO3 is the existing explicit alkalinity target. A carbonate assay
        # is not interchangeable with a bicarbonate dose.
        if (fert.comp.get("CO3", 0) or fert.comp.get("HCO3", 0)) and not targets.get("HCO3"):
            upper_bounds[i] = 0.0
        if fert.comp.get("UREA", 0) and not targets.get("N_UREA"):
            upper_bounds[i] = 0.0
    variable_mask = np.array(
        [fert.name not in fixed_grams and cap > 0 for fert, cap in zip(allowed, upper_bounds, strict=True)],
        dtype=bool,
    )

    water_only_recipe = {
        "liters": liters,
        "fertilizers": [],
        "urea_as_nh4": bool(recipe.get("urea_as_nh4", False)),
    }
    water_only = compute_solution(
        water_only_recipe,
        fertilizers,
        molar_masses,
        water_mg_l,
        osmosis_percent=osmosis_percent,
        ro_water_mg_l=ro_water_mg_l,
    )
    remaining_targets = np.array(
        [targets.get(key, 0.0) - water_only.elements_mg_l.get(key, 0.0) for key in objective_keys],
        dtype=float,
    )
    matrix = _build_matrix(
        allowed, molar_masses, objective_keys, liters, urea_as_nh4=bool(recipe.get("urea_as_nh4", False))
    )

    return _PreparedProblem(
        recipe=recipe,
        fertilizers=fertilizers,
        molar_masses=molar_masses,
        liters=liters,
        water_mg_l=water_mg_l,
        water_elements_mg_l=water_only.elements_mg_l,
        ro_water_mg_l=ro_water_mg_l,
        water_blend=water_only.water_blend_report(),
        osmosis_percent=osmosis_percent,
        targets=targets,
        objective_keys=objective_keys,
        ignored_elements=ignored_elements,
        target_priorities=target_priorities,
        allowed=allowed,
        fixed_weights=fixed_weights,
        variable_mask=variable_mask,
        upper_bounds=upper_bounds,
        matrix=matrix,
        remaining_targets=remaining_targets,
        solver_config=solver_config,
    )
