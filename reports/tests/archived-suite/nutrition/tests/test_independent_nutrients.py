import pytest

from horticalc.nutrition.data_io import Fertilizer, load_molar_masses
from tests.test_solver_validation import _check_fit_and_screen


@pytest.mark.parametrize("model", ["nnls_tuning", "mass_nnls", "hierarchical"])
def test_independent_nitrogen_and_sulfur_respect_source_water(model):
    fertilizers = {
        name: Fertilizer(name=name, liquid=False, weight_factor=1.0, comp={element: 1.0})
        for name, element in (("nitrate", "NO3"), ("ammonium", "NH4"), ("sulfur", "SO4"))
    }
    result = _check_fit_and_screen(
        {
            "liters": 1000,
            "targets": {"N_total": 30, "N_NO3": 20, "N_NH4": 10, "S": 12},
            "fertilizers_allowed": list(fertilizers),
            "solver_config": {
                "solver_model": model,
                "nitrogen_objective_mode": "n_forms_only",
                "s_objective_enabled": True,
            },
        },
        ferts=fertilizers,
        mm=load_molar_masses(),
        water_profile_data={"mg_per_l": {"NO3": 10, "NH4": 0, "S": 3}},
    )
    assert set(result.objective_elements) == {"N_NO3", "N_NH4", "S"}
    assert result.achieved_elements_mg_l["N_NO3"] == pytest.approx(20)
    assert result.achieved_elements_mg_l["N_NH4"] == pytest.approx(10)
    assert result.achieved_elements_mg_l["S"] == pytest.approx(12)
    row = result.nutrient_diagnostics["elements"]["S"]
    assert row["water_mg_per_l"] == pytest.approx(3)
    assert row["fertilizer_mg_per_l"] == pytest.approx(9)
