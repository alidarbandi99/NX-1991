import pytest

from horticalc.water_lab.analytics import load_molar_masses
from horticalc.water_lab import interpret_water_sample
from horticalc.water_lab.analytics import iwqi, ussl


def test_iwqi_published_weights_and_exact_interior():
    report = iwqi({"EC": 475, "SAR": 2.5, "Na": 2.5, "Cl": 2.5, "HCO3": 1.25})
    assert report["status"] == "exact"
    assert report["value"] == pytest.approx(92.5)
    assert sum(x["weight"] for x in report["contributions"].values()) == pytest.approx(1)
    assert report["class_lower"] == "NR"


def test_iwqi_tail_is_bounded_and_missing_is_not_zero():
    result = iwqi({"EC": 475, "SAR": 2.5, "Na": 2.5, "Cl": 2.5, "HCO3": 10})
    assert result["status"] == "bounded"
    assert result["value"] is None
    assert result["lower"] == pytest.approx(92.5 * 0.798)
    assert result["upper"] == pytest.approx(92.5 * 0.798 + 35 * 0.202)
    assert iwqi({"EC": 400})["status"] == "insufficient"


@pytest.mark.parametrize(
    ("ec", "sar", "expected"),
    [
        (0.2, 1, "C1–S1"),
        (0.25, 1, "C2–S1"),
        (0.75, 1, "C3–S1"),
        (1.32, 2.03, "C3–S1"),
        (2.25, 2, "C4–S1"),
        (1, 7, "C3–S2"),
        (1, 13, "C3–S3"),
        (1, 20, "C3–S4"),
    ],
)
def test_ussl_diagram_boundaries(ec, sar, expected):
    assert ussl(ec, sar)["classification"] == expected


def test_ussl_rejects_extrapolation():
    assert ussl(6, 1)["status"] == "outside_domain"
    assert ussl(1, 31)["status"] == "outside_domain"


def test_balanced_water_equivalents_and_indices():
    mm = load_molar_masses()
    equivalents = {"Ca": 4, "Mg": 2, "Na": 3, "K": 1, "HCO3": 4, "CO3": 0, "Cl": 4, "SO4": 2}
    divalent = {"Ca", "Mg", "CO3", "SO4"}
    raw = {k: v * mm[k] / (2 if k in divalent else 1) for k, v in equivalents.items()}
    report = interpret_water_sample({**raw, "ECw": 1.32, "pH": 7.5, "Fe": 1.6, "bacteria": 50000}, "drip", mm)
    a = report["analytics"]
    assert a["scope"] == "independent_water_lab_report_only"
    assert a["ions_meq_L"] == pytest.approx(equivalents)
    assert a["major_ion_groups"]["major_ion_balance_percent"] == pytest.approx(0, abs=1e-10)
    assert a["major_ion_groups"]["cation_percent"] == pytest.approx([40, 20, 40])
    assert a["major_ion_groups"]["anion_percent"] == pytest.approx([40, 20, 40])
    assert a["indices"]["kelly_ratio"] == pytest.approx(0.5)
    assert a["indices"]["magnesium_hazard_percent"] == pytest.approx(100 / 3)
    assert a["indices"]["sodium_percent_including_K"] == pytest.approx(40)
    assert a["indices"]["carbonate_alkalinity_as_CaCO3"] == pytest.approx(2 * mm["CaCO3"])
    assert a["sar"] == pytest.approx(3 / 3**0.5)
    assert a["ussl"]["classification"] == "C3–S1"
    assert {row["key"]: row["status"] for row in a["clogging"]} == {
        "pH": "moderate",
        "Fe": "severe",
        "bacteria": "moderate",
    }
    assert "TDS" in a["clogging_missing"]
    assert "nutrition_mg_per_l" not in report


def test_partial_and_hydroponic_scope_and_conflicting_sar():
    mm = load_molar_masses()
    a = interpret_water_sample(
        {"Ca": 40, "Mg": 24, "Na": 23, "ECw": 1, "SAR": 20, "CO3": "Trace", "Cl": "<1"}, "surface", mm
    )["analytics"]
    assert a["sar"] is None
    assert a["major_ion_groups"] is None
    assert "Cl" in a["missing_major_ions"]
    assert a["ussl"]["status"] == "insufficient"
    a = interpret_water_sample({"Ca": 40, "ECw": 1, "SAR": 2}, "hydroponic", mm)["analytics"]
    assert a["ussl"]["status"] == a["iwqi"]["status"] == "not_applicable"
    assert not a["clogging"]


def test_dashboard_alkalinity_uses_shared_mass_and_does_not_substitute_kh():
    mm = load_molar_masses()
    r = interpret_water_sample({"CaCO3": 100}, "surface", mm)["analytics"]
    assert r["alkalinity_meq_L"] == pytest.approx(200 / mm["CaCO3"])
    r = interpret_water_sample({"HCO3": 2 * mm["HCO3"], "CO3": 0}, "surface", mm)["analytics"]
    assert r["alkalinity_meq_L"] == pytest.approx(2)
    r = interpret_water_sample({"KH": 4}, "surface", mm)["analytics"]
    assert r["alkalinity_meq_L"] is None
