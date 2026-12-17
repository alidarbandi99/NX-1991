"""Owner laboratory samples through real solve and Persian farmer report routes."""

import json
import math
import os
import subprocess
from pathlib import Path

import pytest

from tests.test_nutrition_formula_matrix import ALLOWED

ROOT = Path(__file__).resolve().parents[1]
WATER_REFERENCE = ROOT / "reference-data/laboratory/irrigation-water/measurements.json"
WATERS = json.loads(WATER_REFERENCE.read_text(encoding="utf-8"))["records"]
EQ_MASS = {"Ca": 40.078 / 2, "Mg": 24.305 / 2, "Na": 22.98977, "Cl": 35.45, "HCO3": 61.0168, "SO4": 96.0626 / 2}


def water_mg_l(record):
    values = dict(record["reported"])
    if record["unit"] == "meq/L":
        return {
            key: value * EQ_MASS[key] if isinstance(value, (int, float)) else value for key, value in values.items()
        }
    values["NO3"] = values.pop("N-NO3") * 62.0049 / 14.0067
    values["NH4"] = values.pop("N-NH3")  # Trace only, not a measured zero or a numerical conversion.
    return values


NODE = """
import {buildPracticalFarmerDocument, farmerDocumentText} from "./frontend/app/nutrition/solver_printable.js";
import {translate} from "./frontend/i18n/runtime.js";
let data=""; for await(const chunk of process.stdin) data+=chunk;
const result=JSON.parse(data);
const document=buildPracticalFarmerDocument({result,t:(key,params,opts)=>translate("fa",key,params,opts),locale:"fa",liters:1000});
console.log(JSON.stringify({document,text:farmerDocumentText(document)}));
"""


@pytest.mark.parametrize("record", WATERS, ids=[f"{r['id']}-{r['unit']}" for r in WATERS])
@pytest.mark.parametrize("mode,count", [("direct", 0), ("ab", 2), ("multi", 12)])
def test_owner_real_water_to_farmer_document(api_client, record, mode, count):
    water = water_mg_l(record)
    profile = api_client.get("/nutrient-solutions/AGR001_Yara2026_p53_Base")
    assert profile.status_code == 200
    targets = profile.json()["targets_mg_per_l"]
    settings = {
        "schema_version": 2,
        "mode": mode,
        "carrier_temperature": {"chemistry_evidence": {"measured_ph": record["ph"]}},
        "tanks": {tank: {"liters": 10, "factor": 100, "temperature_c": 25} for tank in "ABCDEFGHIJKL"[:count]},
    }
    response = api_client.post(
        "/solve",
        json={
            "liters": 1000,
            "targets": targets,
            "water_profile": {"mg_per_l": water},
            "fertilizers_allowed": ALLOWED,
            "solver_config": {"balanced_nutrients": True},
            "stock_settings": settings,
        },
    )
    assert response.status_code == 200, response.text
    result = response.json()
    assert result["fertilizers"]
    assert all(math.isfinite(row["grams"]) and row["grams"] >= 0 for row in result["fertilizers"])
    plan = result.get("delivery_plan")
    checks = result["delivery_checks"]
    if plan:
        assert plan["mode"] == mode
        assert len(plan["settings"]["tanks"]) == count
        assert plan["settings"]["carrier_temperature"]["chemistry_evidence"]["measured_ph"] == record["ph"]
        assert not plan["precipitation_chemistry"]["recipe_linked"]["physical_approval"]
        if plan["complete"]:
            delivery = plan["delivery"]
            delivered_liters = (
                delivery["carrier_water_liters"] + delivery["stock_injected_liters"] + delivery["direct_liquid_liters"]
            )
            assert delivered_liters == pytest.approx(1000)
            final = plan["final_solution"]
            for key, value in final["elements_mg_per_l"].items():
                assert value == pytest.approx(
                    final["water_elements_mg_per_l"].get(key, 0) + final["fertilizer_elements_mg_per_l"].get(key, 0)
                )
            for tank in plan["tanks"]:
                for item in tank["ingredients"]:
                    assert item["stock_amount"] * tank["dose_ml"] / (1000 * tank["liters"]) == pytest.approx(
                        item["recipe_amount"]
                    )
        else:
            assert not checks["can_apply"] and checks["blocking_reasons"]
    else:
        assert not checks["can_apply"] and checks["blocking_reasons"]
    output = subprocess.run(
        ["node", "--input-type=module", "-e", NODE],
        cwd=ROOT,
        input=json.dumps(result),
        text=True,
        capture_output=True,
        check=True,
        timeout=30,
    )
    report = json.loads(output.stdout)
    doc = report["document"]
    assert report["text"] and doc["status"] in {"ok", "review", "blocked"}
    sections = {section["key"]: section for section in doc["sections"]}
    assert "preparation" in sections and "doses" in sections
    assert len(sections["doses"]["rows"]) == len(result["fertilizers"])
    if not checks["can_apply"]:
        assert not doc["verified"]
    if plan:
        scopes = {child.get("scope") for child in sections["preparation"]["children"]}
        assert {tank["id"] for tank in plan["tanks"]} <= scopes
    if destination := os.environ.get("AGRINEST_OWNER_REPORT_OUTPUT"):
        folder = Path(destination)
        folder.mkdir(parents=True, exist_ok=True)
        name = f"{record['id']}-{record['unit'].replace('/', '-')}-{mode}"
        (folder / f"{name}.txt").write_text(report["text"], encoding="utf-8")
        report_data = {"status": doc["status"], "delivery_checks": checks, "document": doc}
        (folder / f"{name}.json").write_text(
            json.dumps(report_data, ensure_ascii=False, indent=2), encoding="utf-8"
        )
    print("OWNER_JOURNEY", record["id"], mode, doc["status"], flush=True)
