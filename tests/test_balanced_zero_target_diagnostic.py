"""An irreducible zero-target excess must not suppress all other nutrients."""

import pytest

from horticalc.nutrition.data_io import Fertilizer, load_molar_masses
from horticalc.nutrition.solver import solve_recipe_data


@pytest.mark.parametrize("water_manganese,fixed", [(30.0, False), (30.0, True), (0.0, True)])
def test_implicit_zero_target_infeasibility_preserves_other_targets(water_manganese, fixed):
    ferts = {
        "Potassium": Fertilizer(name="Potassium", liquid=False, weight_factor=1, comp={"K2O": 0.46}),
        "Manganese material": Fertilizer(name="Manganese material", liquid=False, weight_factor=1, comp={"Mn": 0.1}),
    }
    recipe = {
        "liters": 1000,
        "targets": {"Mn": 0, "K": 80},
        "fertilizers_allowed": list(ferts),
        "solver_config": {"balanced_nutrients": True},
    }
    if fixed:
        recipe["fixed_grams"] = {"Manganese material": 10}
    result = solve_recipe_data(
        recipe, ferts=ferts, mm=load_molar_masses(), water_profile_data={"mg_per_l": {"Mn": water_manganese, "K": 0}}
    )
    assert result.achieved_elements_mg_l["K"] == pytest.approx(80, abs=1e-7)
    assert result.achieved_elements_mg_l["Mn"] == pytest.approx(water_manganese + (1 if fixed else 0), abs=1e-7)
    assert result.targets_mg_l["Mn"] == 0
    assert result.nutrient_diagnostics["constraint_fit"]["status"] == "constraints_infeasible"
    assert result.nutrient_diagnostics["balanced_nutrients"]["status"] == "constraints_infeasible"
    assert result.nutrient_diagnostics["feasibility"]["application_status"] == "draft_only"
    assert result.nutrient_diagnostics["feasibility"]["constraint_checks"]["Mn"]["status"] == "outside"
    assert result.nutrient_diagnostics["constraint_fit"]["normalized_violation"] == pytest.approx(
        water_manganese + (1 if fixed else 0)
    )
