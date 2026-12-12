"""Three anonymized laboratory reports, classified by published numerical bands."""

import pytest

KEYS = ["EC", "pH", "OC", "N_total", "P", "K", "Zn", "Fe", "Cu", "Mn", "TNV", "sand", "silt", "clay"]
METHODS = [
    "saturated_paste_extract_25c",
    "saturated_paste_extract",
    "walkley_black",
    "kjeldahl",
    "olsen",
    "lab_reported_flame_photometry",
    *["lab_reported_atomic_absorption"] * 4,
    "back_titration",
    *["hydrometer"] * 3,
]
UNITS = ["dS/m", "pH", "%", "%", *["mg/kg_dry_soil"] * 6, *["%"] * 4]
CASES = [
    (
        [7.92, 8, 3.74, 0.37, 202.67, 800, 6.55, 14.85, 3.94, 25.22, 24.5, 66, 24, 10],
        "saline alkaline adequate adequate high high high high high high lime_high",
        "sandy_loam",
    ),
    (
        [2.38, 7.52, 0.43, 0.04, 49.74, 355, 3.96, 8.32, 1.04, 3.12, 7.5, 76, 14, 10],
        "non_saline alkaline low low adequate adequate adequate low adequate low lime_low",
        "sandy_loam",
    ),
    (
        [2.85, 7.44, 0.39, 0.04, 48.16, 300, 4.89, 3.18, 0.84, 5.77, 3, 82, 12, 6],
        "non_saline slightly_alkaline low low adequate adequate high low adequate low lime_low",
        "loamy_sand",
    ),
]


def payload_for(values, methods):
    return {
        "data": {
            "profile": "iran_lab_general",
            "lab_reference_profile": "royan_report_examples",
            "sample_depth_cm": [0, 30],
            "measurements": {
                k: {"value": v, "method": m, "unit": u} for k, v, m, u in zip(KEYS, values, methods, UNITS, strict=True)
            },
        }
    }


@pytest.mark.parametrize("values,expected,texture", CASES, ids=["7282", "7283", "7281"])
@pytest.mark.parametrize("known", [True, False], ids=["reported-methods", "numbers-only"])
def test_real_royan_samples(api_client, values, expected, texture, known):
    payload = payload_for(values, METHODS if known else ["unknown"] * len(KEYS))
    response = api_client.post("/soil-test/diagnose", json=payload)
    assert response.status_code == 200, response.text
    report = response.json()
    lab = report["laboratory_report"]
    rows = {r["key"]: r for r in lab["rows"]}
    assert [rows[k]["status"] for k in KEYS[:11]] == expected.split()
    assert lab["texture_code"] == texture
    assert all(rows[k]["method_assumed"] is (not known) for k in KEYS[:11])
    assert all(not r["toxicity_confirmed"] for r in rows.values())
    assert report["numeric_fertilizer_recommendation"] is None
    assert report["measurements"] == payload["data"]["measurements"]
    assert lab["summary_fa"] and lab["recommendations_fa"]
    high = [rows[k]["name_fa"] for k in ("P", "K", "Zn", "Fe", "Cu", "Mn") if rows[k]["status"] == "high"]
    assert all(any(name in item for item in lab["recommendations_fa"]) for name in high)
    if not known:
        assert report["fertility_screen"]["score_percent"] is None
    print("ROYAN ACTUAL:", lab["summary_fa"])


@pytest.mark.parametrize("value,status", [(2.99, "non_saline"), (3, "saline"), (3.01, "saline")])
def test_royan_ec_boundary(api_client, value, status):
    payload = payload_for(CASES[0][0], METHODS)
    payload["data"]["measurements"]["EC"]["value"] = value
    response = api_client.post("/soil-test/diagnose", json=payload)
    assert response.status_code == 200, response.text
    assert next(r for r in response.json()["laboratory_report"]["rows"] if r["key"] == "EC")["status"] == status


def test_explicit_incompatible_method_is_not_assumed(api_client):
    payload = payload_for(CASES[0][0], METHODS)
    payload["data"]["measurements"]["EC"]["method"] = "water_1_5"
    response = api_client.post("/soil-test/diagnose", json=payload)
    assert response.status_code == 200, response.text
    row = next(r for r in response.json()["laboratory_report"]["rows"] if r["key"] == "EC")
    assert not row["method_assumed"]
    assert row["status"] != "saline"
