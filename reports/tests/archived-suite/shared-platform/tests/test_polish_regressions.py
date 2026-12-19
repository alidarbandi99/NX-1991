import pytest
from fastapi.testclient import TestClient

from horticalc.nutrition.core import compute_solution
from horticalc.nutrition.data_io import Fertilizer, load_fertilizers, load_molar_masses
from horticalc.nutrition.solver import solve_recipe_data


@pytest.mark.parametrize(
    ("route", "original", "changed"),
    [
        ("water-profiles", {"mg_per_l": {"Ca": 10}}, {"mg_per_l": {"Ca": 30}}),
        ("recipes", {"liters": 10}, {"liters": 30}),
    ],
)
@pytest.mark.parametrize(("first", "second"), [("چاه ۱", "چاه_۱"), ("Well A", "well_a")])
def test_distinct_names_cannot_overwrite_saved_resource(
    api_client: TestClient, route, original, changed, first, second
) -> None:
    saved = api_client.post(f"/{route}", json={"name": first, **original})
    assert saved.status_code == 200
    filename = saved.json()["filename"]
    before = api_client.get(f"/{route}/{filename}").json()
    conflict = api_client.post(f"/{route}", json={"name": second, **changed})
    assert conflict.status_code == 409
    assert api_client.get(f"/{route}/{filename}").json() == before
    updated = api_client.post(f"/{route}", json={"name": first, **changed})
    assert updated.status_code == 200
    assert api_client.get(f"/{route}/{filename}").json() != before


@pytest.mark.parametrize("invalid", ["", [], {}, False])
def test_manual_dose_does_not_silently_replace_invalid_values(invalid) -> None:
    ferts = load_fertilizers()
    recipe = {"liters": 10, "fertilizers": [{"name": next(iter(ferts)), "grams": invalid}]}
    with pytest.raises(ValueError, match="grams"):
        compute_solution(recipe, ferts, load_molar_masses())


def test_manual_dose_rejects_nonfinite_concentration() -> None:
    ferts = load_fertilizers()
    recipe = {"liters": 1e-310, "fertilizers": [{"name": "Yara Tera CALCINIT", "grams": 1}]}
    with pytest.raises(ValueError, match="concentration"):
        compute_solution(recipe, ferts, load_molar_masses())


@pytest.mark.parametrize("factor", [0.0, -1.0, float("nan"), float("inf")])
@pytest.mark.parametrize("mode", ["manual", "solver"])
def test_invalid_material_weight_factor_is_not_defaulted(factor, mode):
    ferts = {"K test": Fertilizer("K test", True, factor, {"K2O": 0.1})}
    mm = load_molar_masses()
    with pytest.raises(ValueError, match="weight_factor"):
        if mode == "manual":
            compute_solution({"liters": 10, "fertilizers": [{"name": "K test", "grams": 1}]}, ferts, mm)
        else:
            solve_recipe_data(
                {"liters": 10, "fertilizers_allowed": ["K test"], "targets": {"K": 10}},
                ferts=ferts,
                mm=mm,
                water_profile_data={"mg_per_l": {}},
            )


@pytest.mark.parametrize("bad_water", [[], "", False, 0])
def test_solver_does_not_replace_malformed_water_with_empty_analysis(bad_water):
    ferts = {"K test": Fertilizer("K test", False, 1.0, {"K2O": 0.1})}
    with pytest.raises(ValueError, match="Water values must be a mapping"):
        solve_recipe_data(
            {"liters": 10, "fertilizers_allowed": ["K test"], "targets": {"K": 10}},
            ferts=ferts,
            mm=load_molar_masses(),
            water_profile_data={"mg_per_l": bad_water},
        )


def test_solver_rejects_nonfinite_matrix_before_optimizer():
    ferts = {"K test": Fertilizer("K test", False, 1.0, {"K2O": 0.1})}
    with pytest.raises(ValueError, match="contribution matrix must be finite"):
        solve_recipe_data(
            {"liters": 1e-310, "fertilizers_allowed": ["K test"], "targets": {"K": 10}},
            ferts=ferts,
            mm=load_molar_masses(),
            water_profile_data={"mg_per_l": {}},
        )


def test_solver_does_not_accept_boolean_targets_or_fixed_doses():
    ferts = {"K test": Fertilizer("K test", False, 1.0, {"K2O": 0.1})}
    for overrides in ({"targets": {"K": True}}, {"fixed_grams": {"K test": False}}):
        recipe = {"liters": 10, "fertilizers_allowed": ["K test"], "targets": {"K": 10}, **overrides}
        with pytest.raises(ValueError, match="numeric"):
            solve_recipe_data(recipe, ferts=ferts, mm=load_molar_masses(), water_profile_data={"mg_per_l": {}})


@pytest.mark.parametrize(
    ("route", "payload"),
    [
        ("/calculate", {"liters": True}),
        ("/calculate", {"fertilizers": [{"name": "Yara Tera CALCINIT", "grams": True}]}),
        ("/calculate", {"water_mg_l": {"Ca": True}}),
        ("/calculate", {"osmosis_percent": True}),
        ("/solve", {"targets": {"K": True}, "fertilizers_allowed": ["Yara Tera CALCINIT"]}),
        (
            "/solve",
            {
                "targets": {"K": 10},
                "fertilizers_allowed": ["Yara Tera CALCINIT"],
                "fixed_grams": {"Yara Tera CALCINIT": False},
            },
        ),
        ("/nutrient-solutions", {"name": "invalid bool", "targets_mg_per_l": {"K": True}}),
    ],
)
def test_api_rejects_boolean_scientific_inputs(api_client, route, payload):
    response = api_client.post(route, json=payload)
    assert response.status_code in (400, 422), response.status_code
