"""Three real irrigation samples; preserve units, scientific equivalence and reported-ion totals."""

import math

import pytest

from horticalc.water_lab.analytics import load_molar_masses
from horticalc.water_lab.report import EQUIVALENT_CHARGES

CASES = [
    (1.05, 7.15, [3.9, 2.2, 4.8, 4.3, 2.2, 4.3], 10.8, 10.9, "usual", "moderate", "adequate", "none"),
    (0.71, 7.80, [2.4, 1.8, 3.3, 0.7, 0.4, 6.4], 7.5, 7.5, "alkaline", "none", "low", "moderate"),
    (0.77, 7.58, [2.4, 1.5, 4.3, 2.4, 1.3, 4.4], 8.1, 8.2, "alkaline", "none", "adequate", "moderate"),
]
KEYS = ["HCO3", "Cl", "SO4", "Ca", "Mg", "Na"]


@pytest.mark.parametrize("case", CASES, ids=["7292", "7291", "7293"])
def test_real_royan_water_units_and_report(api_client, case):
    ec, ph, values, ct, at, ph_status, cl_status, hardness_status, sar_status = case
    ions = dict(zip(KEYS, values, strict=True))
    data = {"ECw": ec, "pH": ph, **ions}
    units = dict.fromkeys(KEYS, "meq/L")
    first = api_client.post("/water-test/diagnose", json={"measurements": data, "units": units, "use": "surface"})
    assert first.status_code == 200, first.text
    report = first.json()
    masses = load_molar_masses()
    mg = {k: v * masses[k] / EQUIVALENT_CHARGES[k] for k, v in ions.items()}
    second = api_client.post(
        "/water-test/diagnose", json={"measurements": {"ECw": ec, "pH": ph, **mg}, "use": "surface"}
    )
    assert second.status_code == 200, second.text
    assert report["analytics"] == second.json()["analytics"]
    assert report["laboratory_report"] == second.json()["laboratory_report"]
    assert report["reported_measurements"]["Ca"] == {"value": ions["Ca"], "unit": "meq/L"}
    lab = report["laboratory_report"]
    rows = {r["key"]: r for r in lab["rows"]}
    assert [rows[k]["status"] for k in ("ECw", "pH", "HCO3", "Cl", "SO4", "Na", "Ca_Mg", "SAR")] == [
        "non_saline",
        ph_status,
        "moderate",
        cl_status,
        "none",
        "moderate",
        hardness_status,
        sar_status,
    ]
    assert report["analytics"]["sar"] == pytest.approx(ions["Na"] / math.sqrt((ions["Ca"] + ions["Mg"]) / 2))
    assert lab["balance"]["cations"] == pytest.approx(ct)
    assert lab["balance"]["anions"] == pytest.approx(at)
    assert lab["balance"]["complete"] is False
    assert report["analytics"]["major_ion_groups"] is None
    print("ROYAN WATER:", lab)


def test_water_units_preserve_detection_limit_and_reject_undefined_charge(api_client):
    first = api_client.post(
        "/water-test/diagnose", json={"measurements": {"Ca": "<0.2"}, "units": {"Ca": "meq/L"}, "use": "surface"}
    )
    assert first.status_code == 200, first.text
    assert first.json()["measurements"][0]["status"] == "below_detection_limit"
    assert first.json()["reported_measurements"]["Ca"]["value"] == "<0.2"
    second = api_client.post(
        "/water-test/diagnose", json={"measurements": {"Fe": 1}, "units": {"Fe": "meq/L"}, "use": "surface"}
    )
    assert second.status_code == 422
