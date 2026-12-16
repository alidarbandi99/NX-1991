"""Independent analytical mass and volume reconstruction for delivered stock plans."""

import math

from ..nutrition.assay_v1 import ALLOWED_TARGET_KEYS
from ..nutrition.analysis_v1 import compute_solution
from ..nutrition.analysis_v1 import normalize_water_profile
from .stock_models import StockWater
from ..validation import non_negative_float, positive_float
from ..water_evidence import WaterValue, parse_water_value, validate_water_values


def _stock_delivery_mass_balance(plan, final_calculation, recipe, source_water, fertilizers, mm):
    """Reconstruct known analytical mass from actual planned withdrawal streams."""
    if final_calculation is None:
        return {"status": "incomplete", "physical_approval": False}
    liters = plan["liters"]
    delivery = plan["delivery"]
    carrier_liters = delivery["carrier_water_liters"]
    urea_as_nh4 = bool(recipe.get("urea_as_nh4"))
    carrier = compute_solution(
        {"liters": carrier_liters, "fertilizers": [], "urea_as_nh4": urea_as_nh4},
        fertilizers,
        mm,
        source_water.mg_per_l,
        osmosis_percent=source_water.osmosis_percent,
        ro_water_mg_l=source_water.ro_mg_per_l,
    )
    streams = {
        "carrier": {
            "volume_liters": carrier_liters,
            "product_doses": {},
            "known_elements_mg": {key: value * carrier_liters for key, value in carrier.elements_mg_l.items()},
        }
    }
    delivered = {}

    def add_stream(name, volume, entries):
        for entry in entries:
            delivered.setdefault(entry["name"], []).append(entry["grams"])
        calculation = compute_solution(
            {"liters": liters, "fertilizers": entries, "urea_as_nh4": urea_as_nh4},
            fertilizers,
            mm,
            {},
            osmosis_percent=100,
        )
        streams[name] = {
            "volume_liters": volume,
            "product_doses": {
                key: {"amount": dose, "unit": "mL" if fertilizers[key].liquid else "g"}
                for key, dose in calculation.material_doses.items()
            },
            "known_elements_mg": {key: value * liters for key, value in calculation.elements_mg_l.items()},
        }

    for tank in plan["tanks"]:
        volume = tank["dose_ml"] / 1000
        withdrawal = volume / tank["liters"]
        entries = [{"name": item["name"], "grams": item["stock_amount"] * withdrawal} for item in tank["ingredients"]]
        treatment = tank.get("water_treatment_material")
        if treatment:
            entries.append({"name": treatment["name"], "grams": treatment["stock_amount"] * withdrawal})
        add_stream(tank["id"], volume, entries)
    separate = [
        {"name": item["name"], "grams": item.get("separate_delivery_ml", item["recipe_amount"])}
        for item in plan["ingredients"]
        if item["assignment"] == "separate"
    ]
    if separate:
        add_stream("separate", delivery["direct_liquid_liters"], separate)
    volume_sum = math.fsum(stream["volume_liters"] for stream in streams.values())
    product_residuals = {
        item["name"]: math.fsum(delivered.get(item["name"], [])) - item["recipe_amount"] for item in plan["ingredients"]
    }
    final = final_calculation.elements_mg_l
    keys = (
        ALLOWED_TARGET_KEYS | set(final) | {key for stream in streams.values() for key in stream["known_elements_mg"]}
    )
    elements = {}
    for key in sorted(keys):
        total = math.fsum(stream["known_elements_mg"].get(key, 0.0) for stream in streams.values())
        expected = final.get(key, 0.0)
        concentration = total / liters
        elements[key] = {
            "known_sum_mg": total,
            "known_sum_mg_per_l": concentration,
            "residual_mg_per_l": concentration - expected,
            "verified_mg_per_l": plan["final_solution"]["final_elements_verified_mg_per_l"].get(key),
            "balanced": math.isclose(concentration, expected, rel_tol=1e-8, abs_tol=1e-9),
        }
    if (
        not math.isclose(volume_sum, liters, rel_tol=1e-9, abs_tol=1e-9)
        or any(
            not math.isclose(
                math.fsum(delivered.get(item["name"], [])), item["recipe_amount"], rel_tol=1e-8, abs_tol=1e-9
            )
            for item in plan["ingredients"]
        )
        or not all(row["balanced"] for row in elements.values())
    ):
        raise ValueError("Stock delivery mass balance failed")
    return {
        "status": "balanced",
        "basis": "planned_additive_volume_known_analytical_inventory_before_reactions",
        "volume_sum_liters": volume_sum,
        "volume_residual_liters": volume_sum - liters,
        "streams": streams,
        "product_dose_residuals": product_residuals,
        "elements": elements,
        "physical_approval": False,
    }


def dilute_stock_water(source_water: StockWater, water_fraction: float, molar_masses: dict[str, float]) -> dict:
    """Apply the delivery carrier fraction to both raw water analyses without inventing evidence."""
    if not 0 < water_fraction <= 1:
        raise ValueError("Invalid carrier water fraction")

    def dilute(analysis: dict[str, WaterValue]) -> dict[str, WaterValue]:
        normalized = validate_water_values(analysis)
        normalize_water_profile(molar_masses, normalized)
        return {
            key: (
                value * water_fraction
                if isinstance(value, float)
                else parse_water_value(f"<{float(value[1:]) * water_fraction!r}", key)
                if isinstance(value, str) and value.startswith("<")
                else value
            )
            for key, value in normalized.items()
        }

    return {
        "mg_per_l": dilute(source_water.mg_per_l),
        "ro_mg_per_l": dilute(source_water.ro_mg_per_l) if source_water.ro_mg_per_l is not None else None,
        "osmosis_percent": source_water.osmosis_percent,
    }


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


def complete_tank_delivery(tank, liters, settings, finding):
    """Calculate the existing tank volume, delivery reconstruction and capacity checks."""
    tank["total_solid_grams"] = math.fsum(
        item["stock_amount"] for item in tank["ingredients"] if item["unit"] == "g"
    )
    tank["total_solid_grams_per_l"] = tank["total_solid_grams"] / tank["liters"]
    liquid_ml = sum(item["stock_amount"] for item in tank["ingredients"] if item["unit"] == "mL")
    tank["total_liquid_ml"] = liquid_ml
    if liquid_ml > tank["liters"] * 1000:
        raise ValueError(f"Liquid ingredients exceed the finished volume of stock {tank['id']}")
    tank["dose_ml"] = positive_float(liters / tank["factor"] * 1000, "stock dose")
    available = tank["prepared"]["available_liters"] if tank.get("prepared") is not None else tank["liters"]
    if tank.get("prepared") is not None:
        tank["available_liters"] = available
        if tank["prepared"].get("actual_liters") is not None:
            tank["actual_liters"] = tank["prepared"]["actual_liters"]
    tank["capacity_liters"] = non_negative_float(available * tank["factor"], "stock capacity")
    tank["capacity_final_m3"] = tank["capacity_liters"] / 1000
    tank["dose_l_per_final_m3"] = tank["dose_ml_per_l"]
    if tank.get("injection_flow_l_per_h") is not None and settings.final_flow_l_per_h is None:
        raise ValueError("Injector flow requires the final solution flow")
    if settings.final_flow_l_per_h is not None:
        expected = settings.final_flow_l_per_h / tank["factor"]
        tank["required_injection_flow_l_per_h"] = expected
        entered = tank.get("injection_flow_l_per_h")
        if entered is not None and abs(entered - expected) > 1e-8 * expected:
            finding("injection_flow_mismatch", [], tank=tank["id"])
    for ingredient in tank["ingredients"]:
        ingredient["reconstructed_batch_amount"] = (
            ingredient["stock_amount"] * (tank["dose_ml"] / 1000) / tank["liters"]
        )
        if (
            abs(ingredient["recipe_amount"] - ingredient["reconstructed_batch_amount"])
            > 1e-8 * ingredient["recipe_amount"]
        ):
            raise ValueError("Stock mass balance failed")
    if tank["dose_ml"] > available * 1000:
        finding("insufficient_stock", [], tank=tank["id"])
