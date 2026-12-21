"""Recipe scaling and composition-based stock preparation suggestions."""

from __future__ import annotations

import json
import math
from itertools import combinations

from . import stock_solubility
from .analysis_v1 import compute_solution
from .assay_v1 import Fertilizer, audit_material
from .assay_v1 import assay_fingerprint as assay_fingerprint
from .assay_v1 import catalogue_reference_material as catalogue_reference_material
from .chemistry import material_fingerprint
from .public_v1 import NutritionRecipeV1
from .stock_acid import AcidProduct as AcidProduct
from .stock_acid import IrrigationAcidAdvice as IrrigationAcidAdvice
from .stock_acid import SupplementalAcidProduct as SupplementalAcidProduct
from .stock_acid import UreaSulfuricEndpoint as UreaSulfuricEndpoint
from .stock_acid import WaterAcidAdvice as WaterAcidAdvice
from .stock_acid import _allocate_stock_water_acid, _manual_acid_accounting, _manual_water_treatments
from .stock_allocation import _apply_prepared_stock, _portions, _stock_parts, _suggest_assignments
from .stock_chemistry import PREPARATION_TEMPERATURE_C as PREPARATION_TEMPERATURE_C
from .stock_chemistry import _effective_liquid_state, _recipe_linked_chemistry, assess_stock_points
from .stock_compatibility import CHELATES as CHELATES
from .stock_compatibility import METAL_SALTS as METAL_SALTS
from .stock_compatibility import _family as _family
from .stock_compatibility import _pair_risks, review_tank_compatibility
from .stock_compatibility import _preparation_guide as _preparation_guide
from .stock_compatibility import metal_form as metal_form
from .stock_delivery_balance import _stock_delivery_mass_balance, complete_tank_delivery
from .stock_delivery_balance import dilute_stock_water as dilute_stock_water
from .stock_mitigation import _preview_dilution as _preview_dilution
from .stock_mitigation import _preview_separation as _preview_separation
from .stock_mitigation import _screen_samples as _screen_samples
from .stock_models import Assignment as Assignment
from .stock_models import InventoryChemistryEvidence as InventoryChemistryEvidence
from .stock_models import MaterialName as MaterialName
from .stock_models import PreparationECMeasurements as PreparationECMeasurements
from .stock_models import PreparedStock as PreparedStock
from .stock_models import StockChemistryPoint as StockChemistryPoint
from .stock_models import StockSettings as StockSettings
from .stock_models import StockTank as StockTank
from .stock_models import StockWater as StockWater
from .stock_models import TankId as TankId
from .stock_models import TemperatureRange as TemperatureRange
from .stock_models import migrate_stock_settings as migrate_stock_settings
from .stock_preparation_evidence import preparation_ec_report, prepared_acid_receipt
from .stock_preparation_evidence import preparation_snapshot as preparation_snapshot
from .stock_preparation_evidence import verify_prepared_acid_receipt as verify_prepared_acid_receipt
from .stock_solubility import _solubility_comparison_signature as _solubility_comparison_signature
from .stock_solubility import screen_stock_solubility as screen_stock_solubility
from .stock_solubility import screen_stock_temperature_range as screen_stock_temperature_range
from .stock_solubility import stock_material_solubility_evidence as stock_material_solubility_evidence
from .validation import non_negative_float, positive_float


def plan_stock_solutions(
    recipe: dict,
    source_water: StockWater,
    settings: StockSettings,
    fertilizers: dict[str, Fertilizer],
    molar_masses: dict[str, float],
    *,
    suggest_assignments: bool = False,
    assess_chemistry: bool = True,
    preview_separation: bool = False,
    preview_dilution: bool = False,
) -> dict:
    liters = positive_float(recipe["liters"], "liters")
    doses: dict[str, float] = {}
    for entry in recipe["fertilizers"]:
        dose = non_negative_float(entry["grams"], "dose")
        if dose:
            name = entry["name"]
            if name not in fertilizers:
                raise ValueError(f"Unknown fertilizer: {name}")
            doses[name] = positive_float(doses.get(name, 0) + dose, "combined dose")
    if not doses and settings.mode != "direct":
        raise ValueError("Stock preparation requires at least one positive fertilizer dose")

    direct = settings.mode == "direct"
    findings: list[dict] = []

    def finding(code: str, names: list[str], tank: str | None = None, risks: list[str] | None = None) -> dict:
        item = {"code": code, "materials": names, "severity": "review", "tank": tank}
        if risks:
            item["risks"] = risks
        findings.append(item)
        return item

    tanks = {
        key: {
            "id": key,
            **_effective_liquid_state(tank, settings.temperature_policy),
            "ingredients": [],
            "dose_ml_per_l": 1000 / tank.factor,
        }
        for key, tank in settings.tanks.items()
        if not direct
    }
    ingredients = []
    prepared_names = {
        name for tank in settings.tanks.values() if tank.prepared is not None for name in tank.prepared.amounts_per_l
    }
    fingerprints = {name: value for name, value in settings.material_fingerprints.items() if name in prepared_names}
    for name in prepared_names & fertilizers.keys():
        fingerprints.setdefault(name, material_fingerprint(fertilizers[name]))
    assignments = {name: "separate" if direct else settings.assignments.get(name) for name in doses}
    pairs = {
        (left, right): risks
        for left, right in combinations(sorted(doses), 2)
        if (risks := _pair_risks(fertilizers[left], fertilizers[right]))
    }
    qualities = {name: audit_material(fertilizers[name], molar_masses) for name in doses}
    if suggest_assignments:
        pretreatment_materials = {
            scope: Fertilizer(advice.chemical, True, advice.density_g_ml, advice.assay(molar_masses), family_id=advice.family_id)
            for scope, advice in settings.water_acid_advice.items()
            if scope in tanks and advice.alkalinity_meq_l > advice.residual_meq_l
        }
        _suggest_assignments(
            assignments, pairs, fertilizers, tanks, doses, liters, settings.fractions, qualities,
            prefer_unused=settings.mode == "multi", pretreatment_materials=pretreatment_materials,
        )
    _apply_prepared_stock(tanks, assignments, doses, liters)
    shares = _stock_parts(
        settings,
        assignments,
        doses,
        tanks,
        fertilizers,
        liters,
        suggest_assignments,
        set(recipe.get("ph_adjuster_names") or []),
        qualities,
    )
    split_items = {}
    for name, dose, assignment in _portions(doses, assignments, shares):
        material = fertilizers[name]
        fingerprint = material_fingerprint(material)
        fingerprints[name] = settings.material_fingerprints.get(name, fingerprint)
        if fingerprints[name] != fingerprint:
            finding("material_changed", [name])["fingerprint"] = fingerprint
        if assignment is not None and assignment != "separate" and assignment not in tanks:
            raise ValueError(f"Assignment refers to an unavailable stock: {assignment}")
        item = {
            "name": name,
            "material_quality": qualities[name],
            "assignment": assignment,
            "recipe_amount": dose,
            "unit": "mL" if material.liquid else "g",
            "stock_amount": None,
            "stock_amount_per_l": None,
        }
        if assignment in tanks:
            tank = tanks[assignment]
            per_liter = positive_float(dose / liters * tank["factor"], "stock concentration")
            item["stock_amount"] = positive_float(per_liter * tank["liters"], "stock amount")
            item["stock_amount_per_l"] = per_liter
            stock_solubility.review_preparation_solubility(item, material, tank, per_liter, name, assignment, finding)
            tank["ingredients"].append(item)
        elif assignment is None:
            finding("unassigned", [name])
        if name in shares:
            if name not in split_items:
                split_items[name] = {
                    **item,
                    "assignment": "split",
                    "recipe_amount": doses[name],
                    "stock_amount": None,
                    "stock_amount_per_l": None,
                    "parts": [],
                }
                split_items[name].pop("solubility", None)
                ingredients.append(split_items[name])
            split_items[name]["parts"].append(item)
        else:
            ingredients.append(item)

    active_tanks = [tanks[key] for key in sorted(tanks) if tanks[key]["ingredients"]]
    for tank in active_tanks:
        if tank.get("preparation_water_mass_kg") is not None and tank.get("preparation_water_liters") is not None:
            tank["preparation_water_density_kg_per_l"] = (
                tank["preparation_water_mass_kg"] / tank["preparation_water_liters"]
            )
        review_tank_compatibility(tank, fertilizers, pairs, finding)
        complete_tank_delivery(tank, liters, settings, finding)

    for item in split_items.values():
        item["reconstructed_batch_amount"] = math.fsum(part["reconstructed_batch_amount"] for part in item["parts"])
    overlapping_direct_treatment = (
        direct and settings.irrigation_acid is not None and "direct" in settings.water_acid_advice
    )
    adjusters = set(recipe.get("ph_adjuster_names") or [])
    treatment_tanks = active_tanks
    if direct:
        treatment_tanks = [
            {
                "id": "direct",
                "liters": liters,
                "ingredients": [{**item, "stock_amount": item["recipe_amount"]} for item in ingredients],
            }
        ]
    water_treatments = _manual_water_treatments(
        settings, treatment_tanks, liters, fertilizers, molar_masses, adjusters, overlapping_direct_treatment
    )
    for scope, treatment in water_treatments.items():
        for name, risks in treatment.get("incompatible_materials", {}).items():
            finding("pair_risk", [treatment["chemical"], name], scope, risks)["blocks_export"] = True
    _allocate_stock_water_acid(ingredients, active_tanks, water_treatments, adjusters)
    stock_fraction = sum(1 / tank["factor"] for tank in active_tanks)
    direct_liquid_liters = sum(
        item.get("separate_delivery_ml", item["recipe_amount"]) / 1000
        for item in ingredients
        if item["assignment"] == "separate" and item["unit"] == "mL"
    )
    water_fraction = 1 - stock_fraction - direct_liquid_liters / liters
    if water_fraction <= 0:
        raise ValueError("Stocks and direct liquid additions leave no room for batch water")
    # Share the exact evidence and volume basis with the nutrition optimization.
    diluted = dilute_stock_water(source_water, water_fraction, molar_masses)
    mixed_water = diluted["mg_per_l"]
    mixed_ro = diluted["ro_mg_per_l"]
    complete = all(item["assignment"] is not None for item in ingredients)
    if complete:
        for tank in active_tanks:
            tank["dose_l_per_carrier_m3"] = tank["dose_l_per_final_m3"] / water_fraction
    preparation = {
        "basis": "finished_solution_additive_volume",
        "batch_final_m3": liters / 1000,
        "carrier_water_l_per_final_m3": 1000 * water_fraction if complete else None,
        "stock_l_per_final_m3": 1000 * stock_fraction if complete else None,
        "direct_liquid_l_per_final_m3": 1000 * direct_liquid_liters / liters if complete else None,
        "limiting_stock_final_m3": (
            min((tank["capacity_final_m3"] for tank in active_tanks), default=None) if complete else None
        ),
    }
    reconstructed = {
        **recipe,
        "fertilizers": [
            {"name": item["name"], "grams": item.get("reconstructed_batch_amount", item["recipe_amount"])}
            for item in ingredients
        ],
    }
    if not assess_chemistry or (
        settings.temperature_policy == "fixed_25" and reconstructed.get("solution_chemistry") is not None
    ):
        # The recipe-linked screen owns the operational chemistry report.
        # Do not run a second, potentially off-reference chemistry scenario.
        reconstructed["solution_chemistry"] = None
    final_calculation = (
        compute_solution(
            reconstructed,
            fertilizers,
            molar_masses,
            mixed_water,
            osmosis_percent=source_water.osmosis_percent,
            ro_water_mg_l=mixed_ro,
        )
        if complete
        else None
    )
    final = final_calculation.to_dict() if final_calculation is not None else None
    attachment = settings.model_copy(
        update={
            "source_water": source_water,
            "assignments": assignments,
            "fractions": shares,
            "material_fingerprints": fingerprints,
        }
    ).model_dump()
    result = {
        "liters": liters,
        "mode": settings.mode or "stock",
        "delivery": {
            "temperature_policy": settings.temperature_policy,
            "preparation_temperature_c": PREPARATION_TEMPERATURE_C
            if settings.temperature_policy == "fixed_25"
            else None,
            "temperature_is_assumed": settings.temperature_policy == "fixed_25",
            "carrier_water_liters": liters * water_fraction,
            "stock_injected_liters": liters * stock_fraction,
            "preparation": preparation,
            "mixed_stock_solubility": "not_verified" if active_tanks else "not_applicable",
            "direct_liquid_liters": direct_liquid_liters,
            "stock_water_basis": "ion_free_assumption" if active_tanks else None,
        },
        "ingredients": ingredients,
        "tanks": active_tanks,
        "complete": complete,
        "exportable": complete
        and not any(
            item["code"] in {"material_changed", "insufficient_stock"}
            or item.get("blocks_export", False)
            for item in findings
        ),
        "makeup_water_liters": liters * water_fraction,
        "findings": findings,
        "settings": attachment,
        "final_solution": final,
    }
    result["delivery"]["mass_balance"] = _stock_delivery_mass_balance(
        result, final_calculation, recipe, source_water, fertilizers, molar_masses
    )
    if complete:
        result["delivery"]["manual_ec"] = preparation_ec_report(result, settings, fertilizers)
    if overlapping_direct_treatment:
        result["delivery"]["irrigation_acid"] = {
            "status": "unavailable",
            "reason": "overlapping_direct_treatment",
            "chemical": settings.irrigation_acid.chemical,
            "final_liters": liters,
            "carrier_liters": liters * water_fraction,
            "hardware_command": False,
        }
    elif settings.irrigation_acid and complete:
        selected = settings.irrigation_acid.matching_product(fertilizers, molar_masses)
        carrier_acid_ml = sum(
            item.get("separate_delivery_ml", item["recipe_amount"])
            for item in ingredients
            if item["name"] == selected
            and selected in adjusters
            and item["assignment"] == "separate"
            and item["unit"] == "mL"
        )
        result["delivery"]["irrigation_acid"] = settings.irrigation_acid.plan(
            source_water,
            settings.carrier_temperature,
            fertilizers,
            molar_masses,
            liters * water_fraction,
            liters,
            nutrient_targets=settings.acid_targets_mg_l,
            final=final,
            carrier_pool_liters=liters * water_fraction + carrier_acid_ml / 1000,
            temperature_policy=settings.temperature_policy,
        )
    # Report actual observations at their recorded temperature, independently of model policy.
    manual_states = {tank["id"]: settings.tanks[tank["id"]] for tank in active_tanks}
    manual_states["direct" if direct else "final"] = settings.final_temperature
    result["delivery"]["manual_ph"] = {
        key: {
            "measured_ph": state.chemistry_evidence.measured_ph if state and state.chemistry_evidence else None,
            "temperature_c": state.temperature_c if state else None,
        }
        for key, state in manual_states.items()
    }
    for scope, treatment in water_treatments.items():
        result["delivery"]["manual_ph"][scope]["water_treatment"] = treatment
    acid_accounting = _manual_acid_accounting(
        water_treatments, result["delivery"].get("irrigation_acid"), ingredients, adjusters
    )
    if acid_accounting is not None:
        result["delivery"]["acid_accounting"] = acid_accounting
    if settings.irrigation_acid is not None or settings.water_acid_advice or adjusters:
        result["delivery"]["acid_receipt"] = prepared_acid_receipt(result)
    if assess_chemistry:
        chemistry_report = (
            assess_stock_points(settings.chemistry_points)
            if settings.chemistry_points is not None
            else {"basis": "recipe_linked_inventory", "kinetics": "not_computed", "points": {}}
        )
        chemistry_report["recipe_linked"] = _recipe_linked_chemistry(
            result,
            reconstructed,
            final_calculation,
            settings,
            source_water,
            fertilizers,
            molar_masses,
            mixed_water,
            mixed_ro,
        )
        result["precipitation_chemistry"] = chemistry_report
    else:
        result["precipitation_chemistry"] = {"status": "disabled", "kinetics": "not_computed", "points": {}}
    if shares and (preview_separation or preview_dilution):
        # Old previews assume a single stock per product. Never flatten a split.
        for enabled, key in ((preview_separation, "separation_preview"), (preview_dilution, "dilution_preview")):
            if enabled:
                result[key] = {"status": "not_applicable", "reason": "fractional_assignment"}
    if preview_separation and not shares:
        result["separation_preview"] = _preview_separation(
            result,
            recipe,
            source_water,
            settings,
            fertilizers,
            molar_masses,
            assess_chemistry,
            planner=plan_stock_solutions,
        )
    if preview_dilution and not shares:
        result["dilution_preview"] = _preview_dilution(
            result,
            recipe,
            source_water,
            settings,
            fertilizers,
            molar_masses,
            assess_chemistry,
            planner=plan_stock_solutions,
        )
    json.dumps(result, allow_nan=False)
    return result


def review_recipe_v1(snapshot: NutritionRecipeV1, expected: str, water, settings, fertilizers, mm, **options):
    if not isinstance(snapshot, NutritionRecipeV1):
        raise ValueError("Expected NutritionRecipeV1")
    if not isinstance(water, StockWater) or not isinstance(settings, StockSettings):
        raise ValueError("Expected validated preparation settings and water")
    recipe = snapshot.read(expected, water=water.model_dump(mode="json"), materials=fertilizers)
    return plan_stock_solutions(recipe, water, settings, fertilizers, mm, **options)


def plan_preparation_v1(
    recipe,
    water,
    settings,
    materials,
    molar_masses,
    *,
    suggest_assignments,
    assess_chemistry,
    preview_separation,
    preview_dilution,
    acid_receipt_fingerprint,
) -> dict:
    result = plan_stock_solutions(
        recipe,
        water,
        settings,
        materials,
        molar_masses,
        suggest_assignments=suggest_assignments,
        assess_chemistry=assess_chemistry,
        preview_separation=preview_separation,
        preview_dilution=preview_dilution,
    )
    if acid_receipt_fingerprint is not None:
        result["delivery"]["confirmed_acid_receipt_fingerprint"] = verify_prepared_acid_receipt(
            result, acid_receipt_fingerprint
        )
    return result
