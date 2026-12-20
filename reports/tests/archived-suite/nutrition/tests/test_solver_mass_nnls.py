from __future__ import annotations

import pytest

from horticalc.nutrition.data_io import Fertilizer, load_molar_masses
from horticalc.nutrition.solver import solve_recipe_data

MOLAR_MASSES = load_molar_masses()


def _fertilizer(name: str, form: str, fraction: float) -> Fertilizer:
    return Fertilizer(
        name=name,
        liquid=False,
        weight_factor=1.0,
        comp={form: fraction},
    )


def test_mass_nnls_uses_raw_mg_per_l_squared_error() -> None:
    result = solve_recipe_data(
        {
            "liters": 10.0,
            "targets_mg_per_l": {"N_total": 100.0, "K": 100.0},
            "fertilizers_allowed": ["N", "K"],
            "solver_config": {"solver_model": "mass_nnls"},
        },
        ferts={
            "N": _fertilizer("N", "NO3", 0.1),
            "K": _fertilizer("K", "K2O", 0.1),
        },
        mm=MOLAR_MASSES,
        water_profile_data={"mg_per_l": {}},
    )

    assert result.solver_model == "mass_nnls"
    assert result.errors_mg_l["N_total"] == pytest.approx(0.0, abs=1e-7)
    assert result.errors_mg_l["K"] == pytest.approx(0.0, abs=1e-7)


def test_mass_nnls_ignores_selected_elements_but_still_reports_their_result() -> None:
    result = solve_recipe_data(
        {
            "liters": 10.0,
            "targets_mg_per_l": {"N_total": 100.0, "Cu": 0.1},
            "fertilizers_allowed": ["Coupled"],
            "solver_config": {"solver_model": "mass_nnls", "ignored_elements": ["Cu"]},
        },
        ferts={
            "Coupled": Fertilizer(
                name="Coupled",
                liquid=False,
                weight_factor=1.0,
                comp={"NO3": 0.1, "Cu": 0.01},
            )
        },
        mm=MOLAR_MASSES,
        water_profile_data={"mg_per_l": {}},
    )

    assert result.objective_elements == ["N_total"]
    assert result.ignored_elements == ["Cu"]
    assert result.targets_mg_l["Cu"] == pytest.approx(0.1)
    assert result.achieved_elements_mg_l["Cu"] == pytest.approx(10.0)
    assert "Cu" not in result.errors_mg_l
    assert result.errors_mg_l["N_total"] == pytest.approx(0.0, abs=1e-7)


def test_mass_nnls_rejects_ignoring_every_active_objective() -> None:
    with pytest.raises(ValueError, match="all active targets are ignored"):
        solve_recipe_data(
            {
                "liters": 10.0,
                "targets_mg_per_l": {"N_total": 100.0},
                "fertilizers_allowed": ["N"],
                "solver_config": {"solver_model": "mass_nnls", "ignored_elements": ["N_total"]},
            },
            ferts={"N": _fertilizer("N", "NO3", 0.1)},
            mm=MOLAR_MASSES,
            water_profile_data={"mg_per_l": {}},
        )


def test_mass_nnls_respects_explicit_nitrogen_and_sulfur_settings() -> None:
    result = solve_recipe_data(
        {
            "liters": 10.0,
            "targets_mg_per_l": {"N_total": 100.0, "N_NO3": 80.0, "S": 20.0},
            "fertilizers_allowed": ["N", "S"],
            "solver_config": {
                "solver_model": "mass_nnls",
                "nitrogen_objective_mode": "n_forms_only",
                "s_objective_enabled": False,
            },
        },
        ferts={
            "N": _fertilizer("N", "NO3", 0.1),
            "S": _fertilizer("S", "SO4", 0.1),
        },
        mm=MOLAR_MASSES,
        water_profile_data={"mg_per_l": {}},
    )

    assert result.objective_elements == ["N_NO3"]
    assert result.errors_mg_l["N_NO3"] == pytest.approx(0.0, abs=1e-7)
    assert "S" not in result.objective_elements
    assert result.errors_mg_l["S"] == pytest.approx(-20)


@pytest.mark.parametrize("liters", [1.0, 10.0, 1_000.0, 50_000.0])
@pytest.mark.parametrize("target", [0.01, 1.0, 100.0, 280.0])
@pytest.mark.parametrize("fraction", [0.01, 0.1, 0.45])
def test_mass_nnls_reconstructs_independent_assay_across_scales(liters, target, fraction):
    """Reconstruct elemental Cu directly from grams, independent of solver diagnostics."""
    result = solve_recipe_data(
        {
            "liters": liters,
            "targets_mg_per_l": {"Cu": target},
            "fertilizers_allowed": ["single"],
            "solver_config": {"solver_model": "mass_nnls"},
        },
        ferts={"single": _fertilizer("single", "Cu", fraction)},
        mm=MOLAR_MASSES,
        water_profile_data={"mg_per_l": {}},
    )
    grams = next(row["grams"] for row in result.fertilizers if row["name"] == "single")
    assert grams >= 0
    assert grams * fraction * 1000 / liters == pytest.approx(target, rel=1e-7, abs=1e-9)
    assert result.achieved_elements_mg_l["Cu"] == pytest.approx(target, rel=1e-7, abs=1e-9)
