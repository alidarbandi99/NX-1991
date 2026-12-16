"""Published yields are benchmarks, not field or commissioning evidence."""

import json
import math
from pathlib import Path

import pytest

from horticalc.industrial.stock_solutions import StockSettings, StockWater, plan_stock_solutions, preparation_snapshot
from horticalc.nutrition.data_io import Fertilizer, load_fertilizers, load_molar_masses
from horticalc.nutrition.recommendation import recommend_fertilizers, review_solved_delivery, solve_with_delivery_water

CA = "Yara Tera CALCINIT"
KN = "Yara Tera KRISTA K PLUS"
MG = "K+S EPSO Top Bittersalz 16-39"
MAP = "Yara Tera KRISTA MAP"
CL = "CaCl2 anhydrous (Yara 2026 table 5)"
GRADES = {
    "Calcium nitrate solid": CA,
    "Calcium nitrate": CA,
    "Potassium nitrate": KN,
    "Magnesium sulphate 16% MgO": MG,
    "Magnesium sulphate": MG,
    "Monoammonium phosphate": MAP,
    "Monopotassium phosphate": "Haifa Monokaliumphosphat MKP",
    "Potassium sulphate": "K₂SO₄",
    "Magnesium nitrate solid": "Mg(NO₃)₂·6H₂O",
    "Fe6": "Biolchim Eisenchelat Fe EDDHA 6%",
    "Manganese EDTA 13%": "Biolchim Manganchelat Mn EDTA 13%",
    "Zinc EDTA 15%": "Biolchim Zinkchelat Zn EDTA 15%",
    "Copper EDTA 15%": "Biolchim Kupferchelat Cu EDTA 15%",
    "Borax 11.3% B": "Na2B4O7·10H2O (theoretical)",
    "Borax 11.3%": "Na2B4O7·10H2O (theoretical)",
    "Sodium molybdate 39.6%": "Phygenera Natriummolybdat-Dihydrat 39.65%",
    "Urea (CO[NH2]2)": "CO(NH₂)₂",
    "Calcium chloride anhydrous": CL,
}
REFERENCES = json.loads((Path(__file__).parent / "fixtures/yara_stock_2026.json").read_text(encoding="utf-8"))
WATER = {
    "mg_per_l": dict.fromkeys(
        [
            "Ca",
            "Mg",
            "Na",
            "K",
            "Cl",
            "SO4",
            "HCO3",
            "CO3",
            "Fe",
            "Mn",
            "Zn",
            "B",
            "Mo",
            "Cu",
            "NO3",
            "NH4",
            "P",
            "SiO2",
        ],
        0,
    )
}
MM = load_molar_masses()
BANK = load_fertilizers()
# Test-only Table 5 assay. Do not silently substitute dihydrate or change the commercial bank.
REPLAY = {**BANK, CL: Fertilizer(CL, False, 1, {"CaO": 0.36 * MM["CaO"] / MM["Ca"], "Cl": 0.639})}


def reference_case(ref):
    portions = {}
    for tank, rows in ref["grams"].items():
        for label, grams in rows.items():
            if grams:
                portions.setdefault(GRADES[label], {})[tank] = grams
    amounts = {name: sum(row.values()) for name, row in portions.items()}
    settings = StockSettings(
        mode="ab",
        assignments={k: next(iter(v)) for k, v in portions.items() if len(v) == 1},
        fractions={k: {i: g / amounts[k] for i, g in v.items()} for k, v in portions.items() if len(v) > 1},
    )
    targets = {k: v for k, v in ref["feed"].items() if k not in ("pH", "EC")}
    recipe = {"liters": 100000, "targets": targets, "solver_config": {}, "fixed_grams": {}}
    return recipe, settings, amounts


def run_case(ref, mode):
    recipe, pins, amounts = reference_case(ref)
    settings = StockSettings(mode="ab")
    water = StockWater(**WATER)
    if mode == "A":
        dose = [{"name": k, "grams": v} for k, v in amounts.items()]
        plan = plan_stock_solutions({"liters": recipe["liters"], "fertilizers": dose}, water, pins, REPLAY, MM)
        for tank in plan["tanks"]:
            expected = {GRADES[k]: v for k, v in ref["grams"][tank["id"]].items() if v}
            assert {i["name"]: i["stock_amount"] for i in tank["ingredients"]} == pytest.approx(expected)
        return plan, None
    if mode == "B":
        proposal = recommend_fertilizers(
            recipe, ferts=BANK, mm=MM, stock_settings=settings, water_profile_data=WATER, balance_farmer_draft=True
        )
        if ref["page"] == 53:
            # Regression: near-exact baseline still put free salts alongside P.
            baseline = proposal["alternatives"]["all_bank"]
            assert "pair_risk" in baseline["delivery_checks"]["blocking_reasons"]
            assert "pair_risk" not in proposal["delivery_checks"]["blocking_reasons"]
            assert len(proposal["delivery_checks"]["metal_forms"]) == 4
            assert set(proposal["delivery_checks"]["metal_forms"].values()) <= {"edta", "dtpa", "eddha", "hbed"}
        return proposal["delivery_plan"], proposal["delivery_checks"]
    recipe["fertilizers_allowed"] = list(amounts)
    result = solve_with_delivery_water(
        recipe, ferts=REPLAY, mm=MM, water_profile_data=WATER, stock_settings=settings, balance_farmer_draft=True
    )
    review = review_solved_delivery(recipe, result, settings, water, REPLAY, MM)
    assert {row["name"] for row in result["fertilizers"]} <= amounts.keys()
    return review["delivery_plan"], review["delivery_checks"]


@pytest.mark.parametrize("ref", REFERENCES, ids=[str(x["page"]) + "-" + x["stage"] for x in REFERENCES])
@pytest.mark.parametrize("mode", "ABC")
def test_reference(ref, mode):
    plan, checks = run_case(ref, mode)
    assert plan["delivery"]["mass_balance"]["status"] == "balanced"
    assert plan["complete"]
    if checks:
        assert not checks["physical_approval"] and not checks["acceptance"]["operational"]
        assert not checks["acceptance"]["scientific_conditional"]
    known = plan["final_solution"]["elements_mg_per_l"]
    assert all(math.isfinite(v) and v >= 0 for v in known.values())
    if ref["page"] == 53 and mode == "B":
        for key, value in reference_case(ref)[0]["targets"].items():
            if value > 0:
                assert known[key] == pytest.approx(value, rel=1e-6)
    if ref["page"] == 53 and mode == "C":
        assert KN in plan["settings"]["fractions"]
        assert any("magnesium_phosphorus" in issue.get("risks", []) for issue in plan["findings"])


@pytest.mark.parametrize("count", range(2, 13))
@pytest.mark.parametrize("temperature", [10, 15, 20, 25, 30])
def test_split_restore(count, temperature):
    tanks = {
        key: {"liters": 20 + i, "factor": 60 + 10 * i, "temperature_c": temperature}
        for i, key in enumerate("ABCDEFGHIJKL"[:count])
    }
    settings = StockSettings(
        mode="multi", temperature_policy="research_range", tanks=tanks, fractions={KN: dict.fromkeys(tanks, 1 / count)}
    )
    recipe = {"liters": 1000, "fertilizers": [{"name": KN, "grams": 410}]}
    water = StockWater(mg_per_l={"Ca": 30, "HCO3": 73.2, "Na": 57.5})
    plan = plan_stock_solutions(recipe, water, settings, BANK, MM)
    restored = plan_stock_solutions(
        recipe, water, StockSettings.model_validate_json(json.dumps(plan["settings"])), BANK, MM
    )
    assert preparation_snapshot(plan) == preparation_snapshot(restored)
    assert plan["delivery"]["carrier_water_liters"] == pytest.approx(
        1000 * (1 - sum(1 / t["factor"] for t in tanks.values()))
    )
    assert plan["delivery"]["mass_balance"]["status"] == "balanced"
    assert len(plan["tanks"]) == count
    assert math.fsum(t["ingredients"][0]["reconstructed_batch_amount"] for t in plan["tanks"]) == pytest.approx(410)


@pytest.mark.parametrize(("ph", "state"), [(None, "unknown"), (4.9, "met"), (5, "met"), (5.1, "exceeded")])
def test_conditional_stock_ph(ph, state):
    tanks = {
        "A": {"liters": 1000, "temperature_c": 25, "chemistry_evidence": {"measured_ph": ph}},
        "B": {"liters": 1000},
    }
    settings = StockSettings(mode="ab", tanks=tanks, assignments={MG: "A", MAP: "A"})
    recipe = {"liters": 100000, "fertilizers": [{"name": MG, "grams": 25000}, {"name": MAP, "grams": 6000}]}
    plan = plan_stock_solutions(recipe, StockWater(**WATER), settings, BANK, MM)
    assert next(f for f in plan["findings"] if f["code"] == "pair_risk")["ph_condition"] == state
    assert plan["delivery"]["mixed_stock_solubility"] == "not_verified"


@pytest.mark.parametrize("parts", [{"A": 1.1, "B": -0.1}, {"A": 0.1, "B": 0.2}, {"A": 0.5, "C": 0.5}])
def test_bad_fractions(parts):
    with pytest.raises(ValueError):
        StockSettings(mode="ab", fractions={KN: parts})


@pytest.mark.parametrize("page", [47, 53])
def test_free_allocation_at_published_masses(page):
    """Independent CSV reconstruction, without seeding a tank or a fraction."""
    from tests.test_nutrition_head_to_head import independent_assays

    ref = next(x for x in REFERENCES if x["page"] == page)
    _, _, amounts = reference_case(ref)
    recipe = {"liters": 100000, "fertilizers": [{"name": n, "grams": g} for n, g in reversed(list(amounts.items()))]}
    plan = plan_stock_solutions(
        recipe,
        StockWater(**WATER),
        StockSettings(mode="ab", fractional_allocation=True),
        BANK,
        MM,
        suggest_assignments=True,
    )
    assays = independent_assays(Path(__file__).resolve().parents[1] / "data/nutrition/fertilizers.csv", amounts)
    expected = ref["grams"]
    for tank in plan["tanks"]:
        published = {GRADES[k]: g for k, g in expected[tank["id"]].items()}
        actual = {row["name"]: row["stock_amount"] for row in tank["ingredients"]}
        assert actual.keys() == published.keys()
        # Independent equal-load solution on these two equal-volume, equal-factor fixtures.
        other = sum(amounts.values()) / 2 - sum(g for k, g in published.items() if k != KN)
        assert actual == pytest.approx({**published, KN: other})
        for element in ref["feed"].keys() - {"pH", "EC"}:
            delta = math.fsum((actual[k] - published[k]) * assays[k][element] / 100 for k in published)
            assert delta == pytest.approx((other - published[KN]) * assays[KN][element] / 100)
    assert plan["delivery"]["mass_balance"]["status"] == "balanced"
    restored = plan_stock_solutions(recipe, StockWater(**WATER), StockSettings(**plan["settings"]), BANK, MM)
    assert preparation_snapshot(restored) == preparation_snapshot(plan)


@pytest.mark.parametrize("page", [47, 53])
def test_recommend_then_solve_real_http(page, api_client):
    from tests.test_nutrition_head_to_head import independent_assays

    ref = next(x for x in REFERENCES if x["page"] == page)
    recipe, _, _ = reference_case(ref)
    request = {
        **recipe,
        "water_profile": WATER,
        "balance_farmer_draft": True,
        "auto_stock_acid": False,
        "stock_settings": {
            "mode": "ab",
            "tanks": {i: {"liters": 1000, "factor": 100} for i in "AB"},
            "source_water": WATER,
        },
        "fertilizers_allowed": [],
    }
    auto = api_client.post("/solve/recommend", json=request)
    assert auto.status_code == 200, auto.text
    request["fertilizers_allowed"] = auto.json()["recommended_names"]
    solve = api_client.post("/solve", json=request)
    assert solve.status_code == 200, solve.text
    result = solve.json()
    plan = result["delivery_plan"]
    assert result["delivery_checks"]["acceptance"] == {
        "numerical": True,
        "screening_complete": False,
        "scientific_conditional": False,
        "operational": False,
    }
    assert not any(i["code"] == "pair_risk" for i in plan["findings"])
    assays = independent_assays(
        Path(__file__).resolve().parents[1] / "data/nutrition/fertilizers.csv", request["fertilizers_allowed"]
    )
    for key, target in recipe["targets"].items():
        value = math.fsum(
            i["stock_amount"] * assays[i["name"]][key] / 100 for tank in plan["tanks"] for i in tank["ingredients"]
        )
        assert value == pytest.approx(plan["final_solution"]["elements_mg_per_l"].get(key, 0), abs=1e-8)
        assert value == pytest.approx(target, rel=1e-6)


def test_last_magnesium_source_is_not_lost_to_remove_pair_warning():
    from horticalc.nutrition.material_quality import material_family

    recipe, _, _ = reference_case(next(x for x in REFERENCES if x["page"] == 53))
    bank = {
        n: f
        for n, f in BANK.items()
        if n == MG or (material_family(f) or {}).get("id") not in {"magnesium_nitrate", "magnesium_sulfate"}
    }
    result = recommend_fertilizers(
        recipe,
        ferts=bank,
        mm=MM,
        stock_settings=StockSettings(mode="ab"),
        water_profile_data=WATER,
        balance_farmer_draft=True,
    )
    assert MG in result["recommended_names"]
    assert "pair_risk" in result["delivery_checks"]["blocking_reasons"]
    assert not result["delivery_checks"]["acceptance"]["operational"]


def test_stock_preparation_order_follows_composition_in_swapped_tanks():
    ref = next(x for x in REFERENCES if x["page"] == 53)
    recipe, _, amounts = reference_case(ref)
    assignments = {n: ("B" if n in (CA, KN) or "EDTA" in n or "EDDHA" in n else "A") for n in amounts}
    plan = plan_stock_solutions(
        {"liters": recipe["liters"], "fertilizers": [{"name": n, "grams": g} for n, g in amounts.items()]},
        StockWater(**WATER),
        StockSettings(mode="ab", assignments=assignments),
        REPLAY,
        MM,
    )
    guides = {tank["id"]: tank["preparation_guide"] for tank in plan["tanks"]}
    assert guides["B"]["ordered"] == [CA, KN]
    assert guides["B"]["profile"] == "nitrate"
    assert len(guides["B"]["chelates"]) == 4
    assert guides["A"]["ordered"] == [MAP, MG]
    assert guides["A"]["profile"] == "phosphate_sulfate"
    assert not guides["A"]["chelates"]
