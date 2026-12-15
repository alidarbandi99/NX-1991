"""One reproducible baseline, not a field prescription. Existing owner anonymized water bank."""
import json
from pathlib import Path
import yaml

OUT = Path("/tmp/nut06")
def test_yara_stock_acid_baseline(api_client):
    def checked(response, label):
        (OUT / (label + ".json")).write_text(response.text, encoding="utf-8")
        assert response.status_code == 200, response.text
        return response.json()
    profile = checked(api_client.get("/nutrient-solutions/AGR001_Yara2026_p53_Base"), "profile")
    raw = yaml.safe_load(Path("data/water_profiles/agrinest_test_well.yml").read_text(encoding="utf-8"))
    water = {"mg_per_l": raw["mg_per_l"], "osmosis_percent": raw["osmosis_percent"]}
    catalogue = checked(api_client.get("/fertilizers"), "catalogue-before")
    available = {item["name"] for item in catalogue}
    chosen = ["Yara Tera CALCINIT", "Yara Tera KRISTA MAG", "KNO₃", "NH₄NO₃",
              "Haifa SOP Bio Kaliumsulfat wasserlöslich 0-0-52", "ICL Nova PeKacid 0-60-20",
              "FeSO4·7H2O", "Cu(NO3)2·6H2O", "Mn(NO3)2", "CuSO₄·5H₂O",
              "Haifa Monokaliumphosphat MKP", "MnSO₄·H₂O", "H₃BO₃", "ZnSO₄·7H₂O"]
    chosen = [name for name in chosen if name in available]
    assert "KNO₃" in chosen and "Yara Tera CALCINIT" in chosen
    # Preparation water inputs are explicitly synthetic separate RO-treatment
    # scenario values, not measurements from the well-water laboratory report.
    tanks = {letter: {"liters": 1000, "factor": 100} for letter in "ABCDEF"}
    settings = {"mode": "multi", "tanks": tanks, "water_acid_advice": {
        "A": {"chemical": "HNO3", "concentration_wt_percent": 31.7, "density_g_ml": 1.21,
              "water_liters": 900, "alkalinity_meq_l": 0.6, "residual_meq_l": 0.2}
    }}
    payload = {"liters": 100000, "targets": profile["targets_mg_per_l"],
               "water_profile": water, "fertilizers_allowed": chosen,
               "stock_settings": settings, "balance_farmer_draft": True, "auto_stock_acid": True,
               "solver_config": {"nitrogen_objective_mode": "n_forms_only", "s_objective_enabled": True}}
    (OUT / "input.json").write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    print("NUT06 INPUT", json.dumps(payload, ensure_ascii=False), flush=True)
    result = checked(api_client.post("/solve", json=payload), "result")
    checked(api_client.get("/fertilizers"), "catalogue")
    plan = result.get("delivery_plan") or {}
    print("NUT06 CHECKS", json.dumps(result.get("delivery_checks"), ensure_ascii=False), flush=True)
    print("NUT06 ACID", json.dumps(plan.get("delivery", {}).get("manual_ph"), ensure_ascii=False), flush=True)
    print("NUT06 DOSES", json.dumps(result.get("fertilizers"), ensure_ascii=False), flush=True)
    print("NUT06 FIXED ACID", json.dumps(result.get("stock_acid_fixed_doses"), ensure_ascii=False), flush=True)
    assert result.get("fertilizers")
