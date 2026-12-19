"""Single ownership of scientific conversion and water-profile helpers."""

from horticalc.nutrition import core
from horticalc.nutrition import nutrient_conversion, nutrition_water


def test_conversion_ownership():
    for name in ("oxide_to_element_mg_l", "augment_water_profile_with_elements"):
        assert getattr(core, name) is getattr(nutrient_conversion, name)


def test_water_ownership():
    for name in ("normalize_water_profile", "apply_osmosis_mix", "mix_water_profiles"):
        assert getattr(core, name) is getattr(nutrition_water, name)


def test_numeric_laboratory_bridges_locked_at_api(api_client):
    base = {"targets": {"K": 50}, "fertilizers_allowed": ["KNO₃"], "liters": 10}
    for context in (
        {"soil": {"K": {"value": 25, "unit": "mg/kg_dry_soil"}}},
        {"tissue": {"K": {"value": 2, "unit": "%_dry_mass"}}},
    ):
        for route in ("/solve", "/solve/recommend", "/solve/fertilizer-screen"):
            assert api_client.post(route, json={**base, "lab_context": context}).status_code == 422
    assert api_client.post("/solve", json={**base, "tissue_wue": {"composition": {"K": 2}, "wue_g_dry_per_l": 3}}).status_code == 422
    from api.app import app

    assert all(getattr(route, "path", None) != "/industrial/recipe-transfer" for route in app.routes)
    assert api_client.post("/industrial/recipe-transfer", json={"liters": 10}).status_code in (404, 405)


def test_removed_lab_fields_are_absent_from_solve_schema():
    from api.nutrition.payload_v1 import SolveRequest

    assert {"lab_context", "tissue_wue"}.isdisjoint(SolveRequest.model_fields)
