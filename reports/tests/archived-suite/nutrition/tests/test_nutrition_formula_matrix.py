"""Acceptance matrix for documented nutrition profiles and delivery layouts.

Test water blends are fixtures, not field prescriptions. Never equate an
exportable planning draft with permission to inject on real equipment.
"""

import json
import math

import pytest

from tests.test_agrinest_yara_soil import FERTILIZERS, WATER

PROFILES = (
    "AGR001_CORNELL_CEA2013_LETTUCE_DWC_01",
    "AGR001_UF_HS1113_PEPPER_01",
    "AGR001_UF_HS1113_PEPPER_02",
    "AGR001_UF_HS787_CUCUMBER_01",
    "AGR001_UF_HS796_TOMATO_01",
    "AGR001_UF_HS796_TOMATO_05",
    "AGR001_Yara2026_p53_Base",
    "AGR001_Yara2026_p54_Base",
)
LAYOUTS = (
    pytest.param("direct", 0, id="direct"),
    pytest.param("ab", 2, id="AB"),
    pytest.param("multi", 12, id="12-tanks"),
)
ALLOWED = [*FERTILIZERS, "MnSO₄·H₂O", "ZnSO₄·7H₂O", "CuSO₄·5H₂O", "H₃BO₃", "Yara Tera KRISTA MAP"]


@pytest.mark.parametrize("profile", PROFILES)
@pytest.mark.parametrize("ro_percent", (0, 25, 100))
@pytest.mark.parametrize("mode,count", LAYOUTS)
def test_documented_formula_delivery_matrix(api_client, profile, ro_percent, mode, count):
    response = api_client.get("/nutrient-solutions/" + profile)
    assert response.status_code == 200, response.text
    targets = response.json()["targets_mg_per_l"]
    assert targets
    ro = {key: value * 0.1 for key, value in WATER.items()}
    water = {"mg_per_l": WATER, "ro_mg_per_l": ro, "osmosis_percent": ro_percent}
    settings = {
        "schema_version": 2,
        "mode": mode,
        "tanks": {
            tank: {"liters": 10, "factor": 100, "temperature_c": 25}
            for tank in "ABCDEFGHIJKL"[:count]
        },
    }
    solved = api_client.post(
        "/solve",
        json={
            "liters": 1000,
            "targets": targets,
            "water_profile": water,
            "fertilizers_allowed": ALLOWED,
            "solver_config": {"balanced_nutrients": True},
            "stock_settings": settings,
        },
    )
    assert solved.status_code == 200, solved.text
    result = solved.json()
    doses = result["fertilizers"]
    assert doses
    assert all(math.isfinite(row["grams"]) and row["grams"] >= 0 for row in doses)
    recipe = {
        "liters": 1000,
        "fertilizers": doses,
        "water_mg_l": WATER,
        "ro_mg_per_l": ro,
        "osmosis_percent": ro_percent,
    }
    nominal = api_client.post("/calculate", json=recipe)
    assert nominal.status_code == 200, nominal.text
    response = api_client.post(
        "/stock-solutions/plan",
        json={"recipe": recipe, "settings": settings, "suggest_assignments": count > 0},
    )
    assert response.status_code == 200, response.text
    plan = response.json()
    reviewed = result["delivery_plan"]
    assert reviewed["mode"] == mode
    assert reviewed["final_solution"]["elements_mg_per_l"] == pytest.approx(plan["final_solution"]["elements_mg_per_l"])
    assert plan["mode"] == mode
    assert len(plan["settings"]["tanks"]) == count
    assert plan["complete"], plan["findings"]
    final = plan["final_solution"]
    delivery = plan["delivery"]
    assert delivery["carrier_water_liters"] + delivery["stock_injected_liters"] + delivery[
        "direct_liquid_liters"
    ] == pytest.approx(1000)
    assert final["fertilizer_elements_mg_per_l"] == pytest.approx(nominal.json()["fertilizer_elements_mg_per_l"])
    expected = {row["name"]: row["grams"] for row in doses if row["grams"] > 0}
    reconstructed = {
        row["name"]: row.get("reconstructed_batch_amount", row["recipe_amount"]) for row in plan["ingredients"]
    }
    assert reconstructed == pytest.approx(expected)
    water_fraction = delivery["carrier_water_liters"] / 1000
    for key, value in nominal.json()["water_elements_mg_per_l"].items():
        assert final["water_elements_mg_per_l"][key] == pytest.approx(value * water_fraction)
    assert not plan["precipitation_chemistry"]["recipe_linked"]["physical_approval"]
    # Report each outcome, including blocks: a safe rejection is not a field-ready formula.
    print(
        "NUTRITION_MATRIX "
        + json.dumps(
            {
                "profile": profile,
                "ro_percent": ro_percent,
                "mode": mode,
                "configured_tanks": count,
                "used_tanks": len(plan["tanks"]),
                "targets": targets,
                "achieved": final["elements_mg_per_l"],
                "doses": doses,
                "exportable": plan["exportable"],
                "findings": plan["findings"],
                "field_approved": False,
            },
            ensure_ascii=False,
        ),
        flush=True,
    )
