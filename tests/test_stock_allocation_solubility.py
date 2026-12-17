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
