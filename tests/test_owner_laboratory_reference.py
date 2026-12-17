"""Regression checks for owner laboratory evidence; never a potable-water approval."""

import json
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent / "fixtures" / "laboratory"
WATER = json.loads((ROOT / "irrigation-water" / "measurements.json").read_text(encoding="utf-8"))["records"]
SOIL = json.loads((ROOT / "soil" / "measurements.json").read_text(encoding="utf-8"))["records"]


@pytest.mark.parametrize("record", WATER, ids=[f"{r['id']}-{r['unit']}" for r in WATER])
def test_owner_water_reference_preserves_measurement_basis(record):
    assert record["unit"] in {"mg/L", "meq/L"}
    assert 0 < record["ph"] <= 14
    assert record["ec_dS_m"] > 0
    assert {"Ca", "Mg", "Na", "Cl", "HCO3", "SO4"} <= record["reported"].keys()
    assert all(
        isinstance(value, (int, float))
        and value >= 0
        or isinstance(value, str)
        and (value == "Trace" or value.startswith("<"))
        for value in record["reported"].values()
    )


@pytest.mark.parametrize("record", SOIL, ids=[r["id"] for r in SOIL])
def test_owner_soil_reference_preserves_texture_and_depth(record):
    values = record["reported"]
    assert record["depth_cm"] == [0, 30]
    assert sum(values[k] for k in ("sand_percent", "clay_percent", "silt_percent")) == 100
    assert values["ec_dS_m"] > 0


def test_owner_reference_keeps_adversarial_inputs_and_alternate_units():
    by_id = {(r["id"], r["unit"]): r for r in WATER}
    assert by_id["20858", "meq/L"]["ph"] == 3.4
    assert by_id["20858", "meq/L"]["reported"]["HCO3"] == "Trace"
    assert by_id["20933", "mg/L"]["reported"]["B"] == 2.5
    assert by_id["21666", "mg/L"]["reported"]["Mn"] == "<0.01"
    assert by_id["20857", "meq/L"]["alternate_representation"] is True
    assert by_id["20857", "mg/L"]["reported"]["Ca"] == pytest.approx(
        by_id["20857", "meq/L"]["reported"]["Ca"] * 40.078 / 2, rel=0.01
    )
    assert next(r for r in SOIL if r["id"] == "7282")["reported"]["ec_dS_m"] == 7.92
