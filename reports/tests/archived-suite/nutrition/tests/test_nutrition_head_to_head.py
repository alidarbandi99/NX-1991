"""Controlled comparison: existing engine vs independent analytical LP.

Test-only. Both methods receive the same measured sample, published formula,
1000 L, and available dry fertilizer inventory. No inferred water values,
prices, RO assay, or physical approval are introduced.
"""

import csv
from pathlib import Path
import json

import numpy as np
import pytest
from scipy.optimize import linprog

from horticalc.nutrition.stock_solutions import StockSettings
from horticalc.nutrition.data_io import load_fertilizers, load_molar_masses, load_water_profile_data
from horticalc.nutrition.recommendation import recommend_fertilizers
from horticalc.nutrition.solver import farmer_fit_score, solve_recipe_data

AVAILABLE = (
    "CaCl₂·2H₂O",
    "CO(NH₂)₂",
    "CuSO₄·5H₂O",
    "FeSO4·7H2O",
    "H₃BO₃",
    "Kaliumcarbonat K2CO3 100%rein",
    "MgSO₄·7H₂O",
    "MnSO₄·H₂O",
    "NH₄H₂PO₄",
    "ZnSO4·H2O",
    "Yara Tera CALCINIT",
    "Kaliumnitrat Multi-K RECI 13,5 - 0 - 46,5",
    "Haifa Monokaliumphosphat MKP",
    "Haifa MAG Magnesiumnitrat 11-0-0+16MgO",
    "K+S EPSO Top Bittersalz 16-39",
    "Haifa SOP Bio Kaliumsulfat wasserlöslich 0-0-52",
    "Biolchim Eisenchelat Fe EDTA 13%",
    "ZnSO₄·7H₂O",
    "Yara Tera KRISTA MAP",
    "NH₄NO₃",
)
# Independent elemental conversion; fertilizer N assay is already elemental N.
CONVERSION = {
    "NO3": ("N_NO3", 1.0),
    "NH4": ("N_NH4", 1.0),
    "UREA": ("N_UREA", 1.0),
    "P2O5": ("P", 2 * 30.973762 / 141.9445),
    "K2O": ("K", 2 * 39.0983 / 94.196),
    "CaO": ("Ca", 40.078 / 56.0774),
    "MgO": ("Mg", 24.305 / 40.3044),
    "SO4": ("S", 32.065 / 96.0626),
    **{key: (key, 1.0) for key in ("Fe", "Mn", "Zn", "Cu", "B", "Mo", "Cl")},
}


def known_water(raw):
    result = {
        key: value
        for key, value in raw.items()
        if key in {"P", "K", "Ca", "Mg", "Fe", "Mn", "Zn", "Cu", "B", "Cl", "Na"}
    }
    result["N_NO3"] = raw["NO3"] * 14.0067 / 62.0049
    result["S"] = raw["SO4"] * 32.065 / 96.0626
    result["N_total"] = result["N_NO3"]
    return result


def independent_assays(csv_path, names):
    with csv_path.open(encoding="utf-8-sig", newline="") as handle:
        rows = {row["Düngername"]: row for row in csv.DictReader(handle)}
    result = {}
    for name in names:
        row = rows[name]
        assert float(row["Liquid"] or 0) == 0
        assert float(row["Gewicht"] or 1) == 1
        assay = {element: float(row[column] or 0) * ratio for column, (element, ratio) in CONVERSION.items()}
        assay["N_total"] = sum(assay[key] for key in ("N_NO3", "N_NH4", "N_UREA"))
        result[name] = assay
    return result


def reconstruct(doses, assays, water, keys):
    return {
        key: water.get(key, 0.0) + sum(assays[name].get(key, 0.0) * dose for name, dose in doses.items())
        for key in keys
    }


def independent_lp(names, assays, water, targets, *, no_added_urea):
    # In 1000 L, grams of product times elemental mass fraction = mg/L.
    keys = [key for key, target in targets.items() if target > 0]
    matrix = np.array([[assays[name].get(key, 0.0) for name in names] for key in keys])
    base = np.array([water.get(key, 0.0) for key in keys])
    target = np.array([targets[key] for key in keys])
    # Only the unavoidable water contribution is removed from the objective;
    # original published targets are preserved for reporting.
    effective = np.maximum(base, target)
    a = matrix / target[:, None]
    b = (effective - base) / target
    bounds = []
    for name in names:
        # Independent strategy: do not add known water-excess elements.
        excluded = any(water.get(key, 0.0) > value and assays[name].get(key, 0.0) > 0 for key, value in targets.items())
        excluded |= no_added_urea and assays[name].get("N_UREA", 0.0) > 0
        bounds.append((0.0, 0.0 if excluded else None))
    n, q = len(names), len(keys)
    first = linprog(
        np.r_[np.zeros(n), 1.0],
        A_ub=np.vstack([np.c_[a, -np.ones(q)], np.c_[-a, -np.ones(q)]]),
        b_ub=np.r_[b, -b],
        bounds=[*bounds, (0.0, None)],
        method="highs",
    )
    assert first.success, first.message
    second = linprog(
        np.r_[np.zeros(n), np.ones(q)],
        A_ub=np.vstack([np.c_[a, -np.eye(q)], np.c_[-a, -np.eye(q)]]),
        b_ub=np.r_[b, -b],
        bounds=[*bounds, *([(0.0, first.x[-1] + 1e-8)] * q)],
        method="highs",
    )
    assert second.success, second.message
    return {name: float(dose) for name, dose in zip(names, second.x[:n], strict=True) if dose > 1e-7}


def summarize(doses, assays, water, targets):
    final = reconstruct(doses, assays, water, (*targets, "N_UREA", "Cl", "Na"))
    avoidable = {
        key: abs(final[key] - max(target, water.get(key, 0.0))) / target
        for key, target in targets.items()
        if target > 0
    }
    return {
        "doses_g": doses,
        "known_final_mg_l": final,
        "max_avoidable_relative_error": max(avoidable.values()),
        "sum_avoidable_relative_error": sum(avoidable.values()),
        "relative_errors": avoidable,
        "added_cl": final["Cl"] - water["Cl"],
        "added_b": final["B"] - water["B"],
        "added_zn": final["Zn"] - water["Zn"],
    }


def test_real_well_pepper_head_to_head(isolated_app_root):
    data = isolated_app_root / "data"
    csv_path = data / "nutrition/fertilizers.csv"
    profile = json.loads((data / "nutrient_solutions/AGR001_Yara2026_p53_Base.yml").read_text(encoding="utf-8"))
    sample = load_water_profile_data(Path(__file__).parent / "fixtures/historical-water/agrinest_test_well.yml")
    targets = profile["targets_mg_per_l"]
    raw = sample["mg_per_l"]
    assert "NH4" not in raw and "Mo" not in raw
    assert sample["osmosis_percent"] == 0
    assert targets["N_total"] == targets["N_NO3"] + targets["N_NH4"]
    catalogue = load_fertilizers(csv_path)
    pool = {name: catalogue[name] for name in AVAILABLE}
    mm = load_molar_masses()
    recipe = {
        "liters": 1000,
        "targets": targets,
        "fixed_grams": {},
        "urea_as_nh4": False,
        "solver_config": {},
    }
    proposal = recommend_fertilizers(
        recipe,
        ferts=pool,
        mm=mm,
        water_profile_data=sample,
        stock_settings=StockSettings(mode="direct", chemistry_screen_enabled=True),
    )
    names = proposal["candidate_names"]
    assert set(names) <= set(AVAILABLE)
    assert names and proposal["recommended_names"]
    assays = independent_assays(csv_path, names)
    water = known_water(raw)
    engine = solve_recipe_data(
        {**recipe, "fertilizers_allowed": proposal["recommended_names"]},
        ferts=pool,
        mm=mm,
        water_profile_data=sample,
        balance_farmer_draft=False,
    ).to_dict()
    improved_proposal = recommend_fertilizers(
        recipe,
        ferts=pool,
        mm=mm,
        water_profile_data=sample,
        stock_settings=StockSettings(mode="direct", chemistry_screen_enabled=True),
        balance_farmer_draft=True,
    )
    improved = solve_recipe_data(
        {**recipe, "fertilizers_allowed": improved_proposal["recommended_names"]},
        ferts=pool,
        mm=mm,
        water_profile_data=sample,
        balance_farmer_draft=True,
    ).to_dict()
    engine_doses = {item["name"]: item["grams"] for item in engine["fertilizers"]}
    reference = independent_lp(names, assays, water, targets, no_added_urea=False)
    form_aware = independent_lp(names, assays, water, targets, no_added_urea=True)
    results = {
        "engine": summarize(engine_doses, assays, water, targets),
        "engine_improved": summarize(
            {item["name"]: item["grams"] for item in improved["fertilizers"]}, assays, water, targets
        ),
        "independent_common_pool": summarize(reference, assays, water, targets),
        "independent_no_added_urea": summarize(form_aware, assays, water, targets),
    }
    # No presumed winner. Verify actual engine amounts independently, and
    # retain the unquantified NH4/Mo evidence rather than approving the draft.
    for result, label in ((engine, "engine"), (improved, "engine_improved")):
        for key in targets:
            assert result["achieved_elements_mg_per_l"].get(key, 0.0) == pytest.approx(
                results[label]["known_final_mg_l"][key], abs=0.005, rel=0.0005
            )
    assert improved["targets_mg_per_l"] == engine["targets_mg_per_l"] == targets
    before, after = results["engine"], results["engine_improved"]
    if farmer_fit_score(improved) == farmer_fit_score(engine):
        assert improved["fertilizers"] == engine["fertilizers"]
        assert after == before
    else:
        assert farmer_fit_score(improved) < farmer_fit_score(engine)
        assert after["max_avoidable_relative_error"] < before["max_avoidable_relative_error"]
        assert after["relative_errors"]["N_NO3"] < before["relative_errors"]["N_NO3"]
    assert after["added_b"] <= before["added_b"] + 1e-7
    assert after["added_zn"] <= before["added_zn"] + 1e-7
    assert improved["nutrient_diagnostics"]["elements"]["N_NH4"]["water_mg_per_l"] is None
    assert improved["nutrient_diagnostics"]["feasibility"]["application_status"] == "draft_only"
    for row in results.values():
        assert all(name in names and dose >= 0 for name, dose in row["doses_g"].items())
    for key in ("added_b", "added_zn"):
        assert results["independent_no_added_urea"][key] == pytest.approx(0.0)
    assert engine["nutrient_diagnostics"]["elements"]["N_NH4"]["water_mg_per_l"] is None
    assert engine["nutrient_diagnostics"]["feasibility"]["application_status"] == "draft_only"
    print(
        "NUTRITION_HEAD_TO_HEAD",
        json.dumps(
            {
                "profile": profile,
                "water": sample,
                "available": AVAILABLE,
                "eligible": names,
                "excluded": proposal["excluded"],
                "engine_selected": proposal["recommended_names"],
                "engine_solver": engine["solver_model"],
                "improved_solver": improved["solver_model"],
                "improved_selected": improved_proposal["recommended_names"],
                "improved_delivery_checks": improved_proposal["delivery_checks"],
                "improved_review": improved["nutrient_diagnostics"].get("farmer_form_review"),
                "engine_diagnostics": engine["nutrient_diagnostics"]["feasibility"],
                "results": results,
                "physical_approval": False,
            },
            ensure_ascii=False,
        ),
        flush=True,
    )
