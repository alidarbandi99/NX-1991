"""Automatic allocation must use the same solubility screen as final review."""

import pytest

from horticalc.industrial.stock_solutions import StockSettings, StockWater, plan_stock_solutions
from horticalc.nutrition.data_io import load_fertilizers, load_molar_masses


KN = "KNO₃"


def plan(doses, tanks, **settings):
    return plan_stock_solutions(
        {"liters": 1000, "fertilizers": [{"name": name, "grams": dose} for name, dose in doses.items()]},
        StockWater(mg_per_l={}),
        StockSettings(mode="ab", temperature_policy="research_range", tanks=tanks, **settings),
        load_fertilizers(),
        load_molar_masses(),
        suggest_assignments=True,
        assess_chemistry=False,
    )


def test_cold_stock_is_avoided_when_warm_stock_fits():
    tanks = {
        "A": {"liters": 10, "factor": 100, "temperature_c": 10},
        "B": {"liters": 10, "factor": 100, "temperature_c": 25},
    }
    result = plan({KN: 2000}, tanks)
    assert result["settings"]["assignments"][KN] == "B"
    assert result["tanks"][0]["ingredients"][0]["solubility"]["limit_g_per_l"] == 277
    assert not any(f["code"] == "solubility_exceeds_screen" for f in result["findings"])


def test_minimum_temperature_is_used_and_manual_pin_is_preserved():
    tanks = {
        "A": {"liters": 10, "factor": 100, "temperature_min_c": 10, "temperature_c": 25, "temperature_max_c": 30},
        "B": {"liters": 10, "factor": 100, "temperature_c": 25},
    }
    auto = plan({KN: 2000}, tanks)
    assert auto["settings"]["assignments"][KN] == "B"
    manual = plan({KN: 2000}, tanks, assignments={KN: "A"})
    assert manual["settings"]["assignments"][KN] == "A"
    assert any(f["code"] == "solubility_exceeds_screen" for f in manual["findings"])


def test_nitrate_split_respects_cold_reference():
    # Existing occupied tanks; unconstrained equal load would exceed A's cold limit.
    tanks = {
        "A": {"liters": 10, "factor": 100, "temperature_c": 10},
        "B": {"liters": 10, "factor": 100, "temperature_c": 25},
    }
    doses = {KN: 4000, "Ca(NO₃)₂·4H₂O": 100, "MgSO₄·7H₂O": 100}
    result = plan(doses, tanks, assignments={"Ca(NO₃)₂·4H₂O": "A", "MgSO₄·7H₂O": "B"}, fractional_allocation=True)
    parts = result["settings"]["fractions"][KN]
    assert sum(parts.values()) == pytest.approx(1)
    assert parts["A"] == pytest.approx(1760 / 4000)
    assert parts["B"] == pytest.approx(2240 / 4000)
    for tank in result["tanks"]:
        item = next(i for i in tank["ingredients"] if i["name"] == KN)
        assert item["stock_amount_per_l"] <= item["solubility"]["limit_g_per_l"] + 1e-9
    assert result["delivery"]["mass_balance"]["status"] == "balanced"
    assert result["delivery"]["mixed_stock_solubility"] == "not_verified"


def test_known_ph_conflict_is_avoided_without_assuming_unknown_ph_is_safe():
    tanks = {
        "A": {"liters": 10, "factor": 100, "temperature_c": 25, "chemistry_evidence": {"measured_ph": 5.5}},
        "B": {"liters": 10, "factor": 100, "temperature_c": 25, "chemistry_evidence": {"measured_ph": 4.8}},
    }
    mg, phosphate = "MgSO₄·7H₂O", "NH₄H₂PO₄"
    result = plan({mg: 100, phosphate: 100}, tanks, assignments={mg: "A"})
    assert result["settings"]["assignments"][phosphate] == "B"
    assert not any(f["code"] == "pair_risk" for f in result["findings"])


def test_nominal_commercial_reference_is_guidance_not_approval():
    from horticalc.industrial.stock_solubility import preparation_solubility_screen
    from horticalc.nutrition.assay_v1 import audit_material

    material = load_fertilizers()["Yara Tera KRISTA MAP"]
    quality = audit_material(material, load_molar_masses())
    screen = preparation_solubility_screen(
        material, quality, {"liters": 10, "temperature_c": 20, "preparation_water_liters": 8}, 100
    )
    assert screen["reason"] == "product_document_required"
    assert screen["limit_g_per_l"] is None
    candidate = screen["nominal_document_reference"]
    assert candidate["document_id"] == "yara-krista-map-uk-12-61"
    assert candidate["screen"]["limit_g_per_l"] == pytest.approx(560)
    assert not candidate["operational_approval"]
    assert not screen["mixture_approved"]


def test_mismatched_commercial_grade_is_not_assumed():
    from horticalc.industrial.stock_solubility import stock_material_solubility_evidence

    material = load_fertilizers()["K+S soluMOP Kaliumchlorid 60"]
    screen = stock_material_solubility_evidence(material, load_molar_masses())
    assert screen["reason"] == "product_document_required"
    assert "nominal_document_reference" not in screen


def test_nominal_reference_steers_away_from_potential_overload():
    name = "Yara Tera KRISTA MAP"
    tanks = {
        "A": {"liters": 10, "factor": 100, "temperature_c": 20, "preparation_water_liters": 4},
        "B": {"liters": 10, "factor": 100, "temperature_c": 20, "preparation_water_liters": 8},
    }
    result = plan({name: 4000}, tanks)
    assert result["settings"]["assignments"][name] == "B"
    screen = result["tanks"][0]["ingredients"][0]["solubility"]
    assert screen["status"] == "not_checked"
    assert not screen["nominal_document_reference"]["operational_approval"]
