"""Numerical nonnegative least-squares primitives of the existing nutrition solver."""

from __future__ import annotations

from typing import Callable, Dict, List

import numpy as np


def _nnls(A: np.ndarray, b: np.ndarray, tol: float = 1e-10, max_iter: int = 500) -> np.ndarray:
    m, n = A.shape
    x = np.zeros(n)
    passive = np.zeros(n, dtype=bool)
    w = A.T @ (b - A @ x)
    iters = 0
    while np.any(w > tol) and iters < max_iter:
        t = int(np.argmax(w))
        passive[t] = True
        while True:
            Ap = A[:, passive]
            if Ap.size == 0:
                break
            z = np.zeros(n)
            z_passive, *_ = np.linalg.lstsq(Ap, b, rcond=None)
            z[passive] = z_passive
            if np.all(z[passive] > tol):
                x = z
                break
            negative = (z <= tol) & passive
            alpha = np.min(x[negative] / (x[negative] - z[negative]))
            x = x + alpha * (z - x)
            passive[(np.abs(x) <= tol) & passive] = False
        w = A.T @ (b - A @ x)
        iters += 1
    return x


def _bounded_nnls(
    A: np.ndarray,
    b: np.ndarray,
    upper_bounds: np.ndarray,
    *,
    tol: float = 1e-10,
    max_iter: int = 10000,
) -> np.ndarray:
    """Solve non-negative least squares with optional per-column upper bounds."""
    if A.size == 0:
        return np.zeros(A.shape[1])
    upper = np.asarray(upper_bounds, dtype=float)
    if upper.shape != (A.shape[1],):
        raise ValueError("upper_bounds must match the number of fertilizer columns")
    if np.any(np.isnan(upper)) or np.any(upper < 0.0):
        raise ValueError("upper_bounds must be non-negative")
    if np.all(np.isinf(upper)):
        return _nnls(A, b, tol=tol)

    unconstrained = _nnls(A, b, tol=tol)
    x = np.clip(unconstrained, 0.0, upper)
    spectral_norm = float(np.linalg.norm(A, ord=2))
    if spectral_norm <= tol:
        return np.zeros(A.shape[1])
    step = 1.0 / (spectral_norm * spectral_norm)
    y = x.copy()
    momentum = 1.0
    for _ in range(max_iter):
        gradient = A.T @ (A @ y - b)
        updated = np.clip(y - step * gradient, 0.0, upper)
        if np.max(np.abs(updated - x), initial=0.0) <= tol * max(
            1.0,
            np.max(np.abs(x), initial=0.0),
        ):
            x = updated
            break
        next_momentum = (1.0 + np.sqrt(1.0 + 4.0 * momentum * momentum)) / 2.0
        y = updated + ((momentum - 1.0) / next_momentum) * (updated - x)
        x = updated
        momentum = next_momentum
    return np.clip(x, 0.0, upper)


def _build_row_scales(
    objective_keys: List[str],
    targets_raw: Dict[str, float],
    b: np.ndarray,
    *,
    eps_mg_per_l: float = 1.0,
) -> np.ndarray:
    scales = np.zeros(len(objective_keys))
    for idx, key in enumerate(objective_keys):
        target_i = abs(float(targets_raw.get(key, 0.0)))
        b_i = abs(float(b[idx]))
        scales[idx] = max(target_i, b_i, eps_mg_per_l)
    return scales


def _nnls_weighted_irls(
    A: np.ndarray,
    b: np.ndarray,
    *,
    scales: np.ndarray,
    priority_factors: np.ndarray | None,
    overshoot_only_weights: np.ndarray | None,
    overshoot_penalty: float,
    max_outer_iter: int,
    tol: float,
    rtol: float,
    upper_bounds: np.ndarray,
    dose_fit: Callable = _bounded_nnls,
) -> np.ndarray:
    if A.size == 0:
        return np.array([])
    if priority_factors is None:
        priority_factors = np.ones_like(scales)
    base_w = priority_factors / np.maximum(scales, tol)
    overshoot_only = overshoot_only_weights
    if overshoot_only is None:
        overshoot_only = np.zeros_like(base_w)
    A_weighted = A * base_w[:, None]
    b_weighted = b * base_w
    x = dose_fit(A_weighted, b_weighted, upper_bounds, tol=tol)
    for _ in range(max_outer_iter - 1):
        r = A @ x - b
        w = base_w * (1.0 + overshoot_penalty * (r > 0)) + overshoot_only * (r > 0)
        A_weighted = A * w[:, None]
        b_weighted = b * w
        x_new = dose_fit(A_weighted, b_weighted, upper_bounds, tol=tol)
        if np.max(np.abs(x_new - x)) <= rtol * max(1.0, np.max(np.abs(x))):
            x = x_new
            break
        x = x_new
    return x


def _build_base_priority(
    objective_keys: List[str],
    *,
    n_form_priority_weights: Dict[str, float],
) -> np.ndarray:
    base_priority = np.ones(len(objective_keys), dtype=float)
    for idx, key in enumerate(objective_keys):
        if key in n_form_priority_weights:
            base_priority[idx] *= max(0.0, float(n_form_priority_weights[key]))
    n_total_priority = None
    for idx, key in enumerate(objective_keys):
        if key == "N_total":
            n_total_priority = base_priority[idx]
            break
    if n_total_priority is not None:
        for idx, key in enumerate(objective_keys):
            if key in ("N_NO3", "N_NH4", "N_UREA"):
                base_priority[idx] = min(base_priority[idx], n_total_priority)
    return base_priority


def _build_n_total_overshoot_weights(
    objective_keys: List[str],
    scales: np.ndarray,
    base_priority: np.ndarray,
    governor_weight: float,
) -> np.ndarray:
    weights = np.zeros(len(objective_keys), dtype=float)
    for idx, key in enumerate(objective_keys):
        if key == "N_total":
            scale = max(scales[idx], 1e-12)
            weights[idx] = (base_priority[idx] / scale) * max(0.0, float(governor_weight))
    return weights


def _solve_weights(
    A: np.ndarray,
    b: np.ndarray,
    fixed: np.ndarray,
    variable_mask: np.ndarray,
    *,
    relative_weighting: bool = False,
    objective_keys: List[str] | None = None,
    targets_raw: Dict[str, float] | None = None,
    n_form_priority_weights: Dict[str, float] | None = None,
    n_total_governor_enabled: bool = False,
    n_total_governor_weight: float = 1.0,
    overshoot_penalty: float = 1.0,
    irls_max_outer_iter: int = 4,
    scale_eps_mg_per_l: float = 1.0,
    upper_bounds: np.ndarray | None = None,
    dose_fit: Callable = _bounded_nnls,
) -> np.ndarray:
    if A.size == 0:
        return np.array([])
    if fixed.size:
        b = b - A @ fixed
    A_var = A[:, variable_mask]
    if A_var.size == 0:
        return np.zeros(int(variable_mask.sum()))
    variable_upper_bounds = (
        np.full(A_var.shape[1], np.inf)
        if upper_bounds is None
        else np.asarray(upper_bounds, dtype=float)[variable_mask]
    )
    if not relative_weighting:
        return dose_fit(A_var, b, variable_upper_bounds)
    if objective_keys is None or targets_raw is None:
        raise ValueError("objective_keys and targets_raw are required when relative_weighting is enabled")
    scales = _build_row_scales(objective_keys, targets_raw, b, eps_mg_per_l=scale_eps_mg_per_l)
    base_priority = _build_base_priority(
        objective_keys,
        n_form_priority_weights=n_form_priority_weights or {},
    )
    overshoot_only_weights = None
    if n_total_governor_enabled:
        overshoot_only_weights = _build_n_total_overshoot_weights(
            objective_keys,
            scales,
            base_priority,
            n_total_governor_weight,
        )
    return _nnls_weighted_irls(
        A_var,
        b,
        scales=scales,
        priority_factors=base_priority,
        overshoot_only_weights=overshoot_only_weights,
        overshoot_penalty=overshoot_penalty,
        max_outer_iter=irls_max_outer_iter,
        tol=1e-10,
        rtol=1e-6,
        upper_bounds=variable_upper_bounds,
        dose_fit=dose_fit,
    )
