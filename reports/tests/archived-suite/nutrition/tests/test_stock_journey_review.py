"""HTTP delivery regression on the same 200 inputs as the browser suite."""

import math

import pytest

from horticalc.nutrition.data_io import load_nutrient_solution_data
from tests.test_nutrition_journey_cases import ROOT, farmer_journeys


@pytest.mark.parametrize("case", farmer_journeys(), ids=lambda case: case["id"])
def test_delivery_review(api_client, case):
    names = [
        "KNO₃",
        "KH₂PO₄",
        "MgSO₄·7H₂O",
        "K₂SO₄",
        "Yara Tera CALCINIT",
        "NH₄NO₃",
        "H₃BO₃",
        "MnSO₄·H₂O",
        "ZnSO₄·7H₂O",
        "CuSO₄·5H₂O",
    ]
    settings = {
        "mode": case["mode"],
        "temperature_policy": "research_range",
        "tanks": {k: {**v, "temperature_c": case["temperature"]} for k, v in case["tanks"].items()},
    }
    if case["irrigation_acid"] or case["preparation_acid"]:
        nitric = case["irrigation_acid"]
        settings["water_acid_advice"] = {
            "A" if case["count"] else "direct": {
                "chemical": "HNO3" if nitric else "H3PO4",
                "water_liters": min(case["volume"] / 2, 100),
                "alkalinity_meq_l": 2.4,
                "residual_meq_l": 0.5,
                "concentration_wt_percent": 38 if nitric else 85,
                "density_g_ml": 1.2335 if nitric else 1.68,
            }
        }
    profile = load_nutrient_solution_data(ROOT / "data/nutrient_solutions" / case["profile"])
    request = {
        "liters": case["liters"],
        "targets": profile["targets_mg_per_l"],
        "fertilizers_allowed": names,
        "water_profile": {"mg_per_l": case["water"], "osmosis_percent": case["ro_percent"], "ro_mg_per_l": case["ro"]},
        "stock_settings": settings,
        "balance_farmer_draft": True,
        "auto_stock_acid": bool(settings.get("water_acid_advice")),
    }
    if case["economics"]:
        request["fertilizer_prices_per_kg"] = {name: 3.5 + i for i, name in enumerate(names)}
        request["fertilizer_stock_kg"] = {"KNO₃": 2 if case["variant"] == 7 else 500}
    if case["fixed"]:
        request["fixed_grams"] = {"KNO₃": 20}
    if case["automatic"]:
        response = api_client.post("/solve/recommend", json={**request, "fertilizers_allowed": []})
        assert response.status_code == 200, response.text
        request["fertilizers_allowed"] = response.json()["recommended_names"]
    response = api_client.post("/solve", json=request)
    assert response.status_code == 200, response.text
    result = response.json()
    checks = result["delivery_checks"]
    assert not checks["acceptance"]["operational"]
    assert result["fertilizers"]
    plan = result["delivery_plan"]
    if not plan or not plan["complete"]:
        assert not checks["can_apply"] and checks["blocking_reasons"]
        return
    assert plan["delivery"]["mass_balance"]["status"] == "balanced"
    assert plan["mode"] == case["mode"]
    assert len(plan["settings"]["tanks"]) == case["count"]
    volume = plan["delivery"]["carrier_water_liters"] + plan["delivery"]["direct_liquid_liters"]
    assert volume + math.fsum(t["dose_ml"] / 1000 for t in plan["tanks"]) == pytest.approx(case["liters"])
    for item in plan["ingredients"]:
        if item["assignment"] == "separate":
            continue
        actual = math.fsum(
            row["stock_amount"] * tank["dose_ml"] / 1000 / tank["liters"]
            for tank in plan["tanks"]
            for row in tank["ingredients"]
            if row["name"] == item["name"]
        )
        assert actual == pytest.approx(item["recipe_amount"], rel=1e-8)
