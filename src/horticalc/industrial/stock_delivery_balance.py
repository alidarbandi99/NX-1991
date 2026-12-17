"""Industrial delivery preview and compatibility imports for preparation mass balance."""

import math

from ..nutrition.stock_delivery_balance import (
    _stock_delivery_mass_balance as _stock_delivery_mass_balance,
    complete_tank_delivery as complete_tank_delivery,
    dilute_stock_water as dilute_stock_water,
)


def _session_delivery_plan(plan, mode):
    """Keep preparation immutable and conserve final volume for operator-entered targets."""
    values = mode.channel_targets
    if values is None:
        return plan, None
    if mode.mode not in {"proportional", "fixed_session"} or plan["mode"] == "direct":
        raise ValueError("Independent stock targets require proportional or fixed-session concentrate delivery")
    ids = {tank["id"] for tank in plan["tanks"]}
    if (
        not plan["exportable"]
        or set(values) != ids
        or any(item["assignment"] not in ids for item in plan["ingredients"])
    ):
        raise ValueError("Supply all active stock channels of a complete pump-delivered recipe")
    volume = plan["liters"]
    if mode.mode == "proportional":
        carrier = volume / (1 + math.fsum(values.values()) / 1000)
        required = {key: carrier * (ratio / 1000) for key, ratio in values.items()}
    else:
        required = values
        carrier = volume - math.fsum(required.values())
    if not math.isfinite(carrier) or carrier <= 0:
        raise ValueError("Stock volumes must leave positive carrier water")
    tanks = [{**tank, "dose_ml": required[tank["id"]] * 1000} for tank in plan["tanks"]]
    materials = [
        {
            "name": item["name"],
            "unit": item["unit"],
            "recipe_amount": item["recipe_amount"],
            "session_amount": required[item["assignment"]] * item["stock_amount_per_l"],
        }
        for item in plan["ingredients"]
    ]
    review = {
        "input_unit": "L/m3 carrier" if mode.mode == "proportional" else "L/session",
        "carrier_liters": carrier,
        "stock_liters": required,
        "materials": materials,
    }
    original = plan["final_solution"]
    scale = carrier / plan["delivery"]["carrier_water_liters"]
    projected = {key: value * scale for key, value in original["water_elements_mg_per_l"].items()}
    sources = original["contribution_balance"]["material_sources"]
    for row in materials:
        for key, value in sources[row["name"]]["contribution_mg_per_l"].items():
            projected[key] = projected.get(key, 0) + value * row["session_amount"] / row["recipe_amount"]
    if not all(math.isfinite(value) for value in projected.values()):
        raise ValueError("Non-finite operator delivery projection")
    review["projected_elements_mg_per_l"] = projected
    review["difference_from_recipe_mg_per_l"] = {
        key: projected.get(key, 0) - original["elements_mg_per_l"].get(key, 0)
        for key in projected.keys() | original["elements_mg_per_l"].keys()
    }
    review["water_calculation_provisional"] = original["water_calculation_provisional"]
    delivery = {
        **plan["delivery"],
        "carrier_water_liters": carrier,
        "stock_injected_liters": math.fsum(required.values()),
    }
    return {**plan, "tanks": tanks, "delivery": delivery, "final_solution": None}, review
