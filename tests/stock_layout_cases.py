"""Cross-check planned withdrawal against an independently specified final water fraction.

Test-only fixtures. Four water challenges per published target and layout.
The 12-stock challenge requires twelve real withdrawals, not twelve empty slots.
"""

import math
from collections import Counter

import pytest

from horticalc.nutrition.recommendation import review_solved_delivery, solve_with_delivery_water
from horticalc.nutrition.solver import solve_recipe_data
from horticalc.industrial.stock_solutions import StockSettings, StockWater, dilute_stock_water, plan_stock_solutions
from tests.test_nutrition_journey_cases import farmer_journeys
from tests.test_stock_reference_2026 import MM, REFERENCES, REPLAY, WATER, reference_case

SAMPLES = [x["water"] for x in farmer_journeys()[:40:8]]
WATERS = [
    WATER,
    {"mg_per_l": SAMPLES[0]},
    {"mg_per_l": SAMPLES[2]},
    {"mg_per_l": SAMPLES[3], "ro_mg_per_l": SAMPLES[1], "osmosis_percent": 35},
]
# Fourth scenario uses two documented analyses as a hypothetical blend, not a measured RO outlet.
CASES = [
    pytest.param(i, j, id=f"p{r['page']}-{r['stage'].replace(' ', '-')}-water{j}")
    for i, r in enumerate(REFERENCES)
    for j in range(len(WATERS))
]
assert len(CASES) == 200


def layout_case(mode, index, variant):
    recipe, _, amounts = reference_case(REFERENCES[index])
    source = WATERS[variant]
    water = StockWater(**source)
    count = {"direct": 0, "ab": 2, "multi": 12}[mode]
    liters = (100000, 4800, 12500, 30000)[variant]
    recipe.update(liters=liters, fertilizers_allowed=list(amounts))
    if variant == 3:
        # Explicit test prices in arbitrary units and a binding availability ceiling.
        recipe["fertilizer_prices_per_kg"] = {n: 1 + j for j, n in enumerate(amounts)}
        recipe["fertilizer_stock_kg"] = {next(iter(amounts)): next(iter(amounts.values())) * liters / 100000 / 2000}
    tanks = {}
    for j, key in enumerate("ABCDEFGHIJKL"[:count]):
        factor = (100, 50, 125, 200)[variant] * (1 + (j % 3) if variant else 1)
        tanks[key] = {
            "factor": factor,
            "liters": liters / factor * (1 + (j % 4) / 4),
            "temperature_c": (25, 12, 32, 18)[variant],
        }
    settings = StockSettings(mode=mode, tanks=tanks, temperature_policy="research_range")
    if mode == "multi":
        # A specified twelve-channel design. Solve for the exact carrier volume,
        # then distribute independent single-product streams over all 12 channels.
        carrier = 1 - math.fsum(1 / v["factor"] for v in tanks.values())
        result = solve_recipe_data(
            recipe,
            ferts=REPLAY,
            mm=MM,
            water_profile_data=dilute_stock_water(water, carrier, MM),
            balance_farmer_draft=True,
        ).to_dict()
        rows = sorted((r for r in result["fertilizers"] if r["grams"] > 0), key=lambda r: (-r["grams"], r["name"]))
        groups = {r["name"]: [k] for k, r in zip(tanks, rows, strict=False)}
        for k in list(tanks)[len(groups) :]:
            n = max(groups, key=lambda name: next(r["grams"] for r in rows if r["name"] == name) / len(groups[name]))
            groups[n].append(k)
        pins = {n: keys[0] for n, keys in groups.items() if len(keys) == 1}
        shares = {
            n: {k: (1 / tanks[k]["factor"]) / sum(1 / tanks[t]["factor"] for t in keys) for k in keys}
            for n, keys in groups.items()
            if len(keys) > 1
        }
        settings = StockSettings(
            mode=mode, tanks=tanks, temperature_policy="research_range", assignments=pins, fractions=shares
        )
    else:
        result = solve_with_delivery_water(
            recipe, ferts=REPLAY, mm=MM, water_profile_data=source, stock_settings=settings, balance_farmer_draft=True
        )
    review = review_solved_delivery(recipe, result, settings, water, REPLAY, MM)
    result.update(review)
    return recipe, water, result


def check_layout(mode, index, variant):
    recipe, water, result = layout_case(mode, index, variant)
    plan = result["delivery_plan"]
    checks = result["delivery_checks"]
    assert plan and plan["complete"], (result["delivery_error"], (plan or {}).get("findings"))
    assert not checks["physical_approval"] and not checks["acceptance"]["operational"]
    assert plan["delivery"]["mass_balance"]["status"] == "balanced"
    assert len(plan["tanks"]) == {"direct": 0, "ab": 2, "multi": 12}[mode]
    totals = Counter()
    volume = plan["delivery"]["carrier_water_liters"]
    for tank in plan["tanks"]:
        assert tank["ingredients"]
        withdrawal = recipe["liters"] / tank["factor"]
        assert withdrawal <= tank["liters"] and withdrawal > 0
        assert tank["dose_ml"] == pytest.approx(withdrawal * 1000)
        volume += withdrawal
        for row in tank["ingredients"]:
            assert math.isfinite(row["stock_amount"]) and row["stock_amount"] > 0
            totals[row["name"]] += row["stock_amount"] * withdrawal / tank["liters"]
    for row in plan["ingredients"]:
        if row["assignment"] == "separate":
            totals[row["name"]] += row["recipe_amount"]
    assert totals == pytest.approx({row["name"]: row["grams"] for row in result["fertilizers"]}, rel=1e-8)
    assert volume == pytest.approx(recipe["liters"])
    fraction = plan["delivery"]["carrier_water_liters"] / recipe["liters"]
    for key in ("Ca", "Mg", "Na", "Cl"):
        raw = water.mg_per_l[key]
        ro = (water.ro_mg_per_l or {}).get(key, 0)
        blend = water.osmosis_percent / 100
        assert plan["final_solution"]["water_elements_mg_per_l"].get(key, 0) == pytest.approx(
            (raw * (1 - blend) + ro * blend) * fraction
        )
    assert not checks["can_apply"] or not checks["blocking_reasons"]
    assert not checks["acceptance"]["scientific_conditional"]
    restored = plan_stock_solutions(
        {"liters": recipe["liters"], "fertilizers": result["fertilizers"]},
        water,
        StockSettings.model_validate_json(StockSettings(**plan["settings"]).model_dump_json()),
        REPLAY,
        MM,
        assess_chemistry=False,
    )
    assert restored["delivery"]["mass_balance"]["status"] == "balanced"
    assert restored["final_solution"]["elements_mg_per_l"] == pytest.approx(plan["final_solution"]["elements_mg_per_l"])
