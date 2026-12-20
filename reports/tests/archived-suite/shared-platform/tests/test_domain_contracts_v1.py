"""Offline regression for advisory delivery snapshots and isolation."""

import subprocess
import sys
from dataclasses import replace

import pytest

from horticalc.nutrition.public_v1 import delivery_snapshot_v1


def test_preparation_read_is_isolated():
    result = {"liters": 100, "fertilizers": [{"name": "KNO₃", "grams": 10}]}
    snapshot = delivery_snapshot_v1({}, result)
    snapshot.read(snapshot.fingerprint)["fertilizers"][0]["grams"] = 20
    assert result["fertilizers"][0]["grams"] == 10
    result["liters"] = 50
    assert snapshot.read(snapshot.fingerprint)["liters"] == 100
    with pytest.raises(ValueError, match="Stale"):
        snapshot.read(delivery_snapshot_v1({}, result).fingerprint)
    with pytest.raises(ValueError, match="Unsupported"):
        replace(snapshot, payload=snapshot.payload.replace("RecipeV1", "RecipeV2")).read(snapshot.fingerprint)


@pytest.mark.parametrize("grams", [-1, None, False, float("inf"), float("nan")])
def test_invalid_preparation_quantity(grams):
    with pytest.raises(ValueError):
        snapshot = delivery_snapshot_v1({}, {"liters": 1, "fertilizers": [{"name": "K", "grams": grams}]})
        snapshot.read(snapshot.fingerprint)


def test_manual_solver_imports_and_runs_without_stock_or_plc():
    subprocess.run(
        [
            sys.executable,
            "-c",
            """
import sys
from horticalc.nutrition.data_io import load_molar_masses, load_fertilizers
from horticalc.nutrition.recommendation import solve_nutrition
result = solve_nutrition({"liters":10,"targets":{"K":50},"fertilizers_allowed":["KNO₃"]},
    ferts=load_fertilizers(), mm=load_molar_masses(), water_profile_data={"mg_per_l":{}})
assert result["fertilizers"]
assert not any(k.startswith(("horticalc.stock_", "horticalc.injection_", "horticalc.industrial")) for k in sys.modules)
""",
        ],
        check=True,
    )


def test_scientific_ports_preserve_single_implementation():
    from horticalc.nutrition import (
        analysis_v1,
        assay_v1,
        equilibrium_v1,
        material_quality,
        nutrition_calculation,
        solution_equilibrium,
    )

    assert analysis_v1.compute_solution is nutrition_calculation.compute_solution
    assert assay_v1.validate_assay_mass is material_quality.validate_assay_mass
    assert equilibrium_v1.solve is solution_equilibrium.solve


def test_preparation_http_contract_owned_by_nutrition():
    from api.nutrition import preparation_v1, solver_v1
    from api.nutrition import preparation_payload_v1 as preparation
    from api.nutrition import payload_v1 as nutrition

    assert preparation_v1.StockPlanRequest is preparation.StockPlanRequest
    assert solver_v1.SolveResponse is nutrition.SolveResponse
    assert preparation.StockPlanRequest.model_fields["recipe"].annotation is nutrition.RecipeRequest
