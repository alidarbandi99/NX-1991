"""Five documented formulas x five water analyses x eight batch sizes per delivery method."""

import json
import os
from pathlib import Path

import pytest

from tests.test_agrinest_yara_soil import FERTILIZERS
from tests.test_nutrition_journey_cases import farmer_journeys

CASES = farmer_journeys()
PRODUCTS = FERTILIZERS + ["MnSO₄·H₂O", "ZnSO₄·7H₂O", "CuSO₄·5H₂O", "H₃BO₃", "Yara Tera KRISTA MAP"]


@pytest.mark.parametrize("index", range(200))
def test_three_delivery_routes(api_client, index):
    case = CASES[index]
    liters = (1000, 500, 2000, 5000, 750, 1500, 3000, 10000)[case["variant"]]
    water = CASES[index - index % 8]["water"]

    def post(path, body):
        result = api_client.post(path, json=body)
        assert result.status_code == 200, result.text[:500]
        return result.json()

    targets = api_client.get("/nutrient-solutions/" + case["profile"]).json()["targets_mg_per_l"]
    solution = post(
        "/solve",
        {
            "liters": liters,
            "targets": targets,
            "water_profile": {"mg_per_l": water},
            "fertilizers_allowed": PRODUCTS,
            "solver_config": {"balanced_nutrients": True},
        },
    )
    assert solution["fertilizers"]
    recipe = {"liters": liters, "fertilizers": solution["fertilizers"], "water_mg_l": water, "osmosis_percent": 0}
    nominal = post("/calculate", recipe)
    recipe["calculation_identity"] = nominal["calculation_identity"]
    evidence = {
        "name": case["water_name"],
        "profile": case["profile"],
        "recipe": recipe,
        "targets": targets,
        "achieved": nominal["elements_mg_per_l"],
        "plans": {},
    }
    for mode, count in (("direct", 0), ("ab", 2), ("multi", 12)):
        factor = (50, 100, 200)[index % 3]
        tanks = {k: {"liters": liters / factor, "factor": factor} for k in "ABCDEFGHIJKL"[:count]}
        settings = {"schema_version": 2, "mode": mode, "tanks": tanks}
        if mode == "multi":
            # Keep each material isolated. Split the delivered mass across spare channels.
            names = [row["name"] for row in recipe["fertilizers"] if row["grams"] > 0]
            assert 0 < len(names) <= count
            settings.update(assignments={}, fractions={}, fractional_allocation=True)
            for position, name in enumerate(names):
                group = list(tanks)[position :: len(names)]
                if len(group) == 1:
                    settings["assignments"][name] = group[0]
                else:
                    settings["fractions"][name] = dict.fromkeys(group, 1 / len(group))
        # Industrial execution fields are forbidden in Nutrition. Preserve the
        # old request as a negative boundary test before testing preparation.
        blocked = api_client.post("/stock-solutions/plan", json={
            "recipe": recipe, "preparation_version": 1,
            "suggest_assignments": mode == "ab", "settings": settings,
            "injection": {"flow_basis": "final", "flow_l_per_h": 1000},
        })
        assert blocked.status_code == 422, blocked.text
        assert any(error["loc"] == ["body", "injection"] and error["type"] == "extra_forbidden"
                   for error in blocked.json()["detail"])
        plan = post(
            "/stock-solutions/plan",
            {
                "recipe": recipe,
                "preparation_version": 1,
                "suggest_assignments": mode == "ab",
                "settings": settings,
            },
        )
        assert plan["preparation_review"]["execution"] is False
        assert plan["preparation_review"]["input_fingerprint"] == recipe["calculation_identity"]["input_fingerprint"]
        assert plan["settings"]["mode"] == mode
        assert set(plan["settings"]["tanks"]) == set(tanks)
        assert plan["complete"]
        assert len(plan["tanks"]) == count
        fraction = 1 - len(plan["tanks"]) / factor
        assert plan["makeup_water_liters"] == pytest.approx(liters * fraction)
        expected = {
            key: value - (1 - fraction) * nominal["water_elements_mg_per_l"].get(key, 0)
            for key, value in nominal["elements_mg_per_l"].items()
        }
        assert plan["final_solution"]["elements_mg_per_l"] == pytest.approx(expected)
        evidence["plans"][mode] = plan
    if destination := os.getenv("AGRINEST_MATRIX_OUTPUT"):
        (Path(destination) / f"{index:03}.json").write_text(json.dumps(evidence, ensure_ascii=False), encoding="utf-8")
