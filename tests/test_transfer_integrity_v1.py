"""Post-migration boundary probes, no device or network operations."""

import importlib
import json
from dataclasses import replace
from pathlib import Path

import pytest

from horticalc.nutrition.data_io import load_fertilizers
from horticalc.nutrition.public_v1 import delivery_snapshot_v1

ROOT = Path(__file__).resolve().parents[1]
PORTS = json.loads((ROOT / "scripts/architecture-manager/ownership.json").read_text())["public_symbols"]


@pytest.mark.parametrize("module", [path for path in PORTS if path.endswith(".py")])
def test_versioned_python_provider(module):
    owner = importlib.import_module(module.removeprefix("src/").removesuffix(".py").replace("/", "."))
    assert not set(PORTS[module]).difference(vars(owner))


@pytest.mark.parametrize("change", ["source", "assay", "absent", "unbound"])
def test_inputs_are_bound_to_the_preparation_projection(change):
    from horticalc.nutrition.stock_solutions import StockSettings, StockWater, review_recipe_v1

    ferts = load_fertilizers()
    name = "KNO₃"
    water = StockWater(mg_per_l={"Na": 1})
    inputs = {} if change == "unbound" else {"water": water.model_dump(mode="json"), "materials": ferts}
    result = {"liters": 100, "fertilizers": [{"name": name, "grams": 10}]}
    snapshot = delivery_snapshot_v1({}, result, **inputs)
    if change == "source":
        water = StockWater(mg_per_l={"Na": 2})
    if change == "assay":
        ferts = {**ferts, name: replace(ferts[name], comp={})}
    if change == "absent":
        ferts = {}
    with pytest.raises(ValueError, match="Stale preparation inputs|Unknown preparation material"):
        review_recipe_v1(snapshot, snapshot.fingerprint, water, StockSettings(mode="direct"), ferts, {})


def test_router_composition_retains_independent_laboratory_routes():
    from api.app import app

    paths = app.openapi()["paths"]
    for prefix in ("/water-test/", "/soil-test/", "/plant-tissue/"):
        assert any(p.startswith(prefix) for p in paths)
