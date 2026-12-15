"""Recipe scaling and composition-based stock preparation suggestions."""

from __future__ import annotations

import json
import math
from itertools import combinations

from . import stock_solubility
from .core import compute_solution
from .data_io import Fertilizer
from .material_quality import (
    assay_fingerprint,
    audit_material,
    catalogue_reference_material,
    material_family,
)
from .stock_acid import AcidProduct as AcidProduct
from .stock_acid import IrrigationAcidAdvice as IrrigationAcidAdvice
from .stock_acid import SupplementalAcidProduct as SupplementalAcidProduct
from .stock_acid import UreaSulfuricEndpoint as UreaSulfuricEndpoint
from .stock_acid import WaterAcidAdvice as WaterAcidAdvice
from .stock_acid import _allocate_stock_water_acid, _manual_acid_accounting, _manual_water_treatments
from .stock_allocation import _apply_prepared_stock, _portions, _stock_parts, _suggest_assignments
from .stock_chemistry import InventoryChemistryEvidence as InventoryChemistryEvidence
from .stock_chemistry import StockChemistryPoint as StockChemistryPoint
from .stock_chemistry import PREPARATION_TEMPERATURE_C as PREPARATION_TEMPERATURE_C
from .stock_chemistry import _effective_liquid_state, _recipe_linked_chemistry, assess_stock_points
from .stock_compatibility import CHELATES as CHELATES
from .stock_compatibility import METAL_SALTS as METAL_SALTS
from .stock_compatibility import _family, _pair_risks, _preparation_guide
from .stock_compatibility import metal_form as metal_form
from .stock_delivery_balance import _stock_delivery_mass_balance
from .stock_delivery_balance import dilute_stock_water as dilute_stock_water
from .stock_injection import _controller_draft as _controller_draft
from .stock_injection import _pump_target as _pump_target
from .stock_injection import _simultaneous_capacity as _simultaneous_capacity
from .stock_injection import plan_stock_injection as plan_stock_injection
from .stock_models import Assignment as Assignment
from .stock_models import InjectionSettings as InjectionSettings
from .stock_models import MaterialName as MaterialName
from .stock_models import PreparationECMeasurements as PreparationECMeasurements
from .stock_models import PreparedStock as PreparedStock
from .stock_models import PumpOperatingPoint as PumpOperatingPoint
from .stock_models import StockSettings as StockSettings
from .stock_models import StockTank as StockTank
from .stock_models import StockWater as StockWater
from .stock_models import TankId as TankId
from .stock_models import TemperatureRange as TemperatureRange
from .stock_models import migrate_stock_settings as migrate_stock_settings
from .stock_preparation_evidence import material_fingerprint
from .stock_preparation_evidence import preparation_ec_report
from .stock_preparation_evidence import preparation_snapshot as preparation_snapshot
from .stock_preparation_evidence import prepared_acid_receipt
from .stock_preparation_evidence import verify_prepared_acid_receipt as verify_prepared_acid_receipt
from .stock_solubility import screen_stock_solubility, screen_stock_temperature_range
from .validation import non_negative_float, positive_float

def _solubility_comparison_signature(material):
    family = material_family(material)
    return {
        "family_id": family["id"] if family else None,
        "comp": material.comp,
        "unit": "mL" if material.liquid else "g",
        "weight_factor": material.weight_factor,
    }


def stock_material_solubility_evidence(material, molar_masses):
    quality = audit_material(material, molar_masses)
    reference = catalogue_reference_material(material, stock_solubility._references())
    result = screen_stock_solubility(
        reference.name,
        "mL" if material.liquid else "g",
        0,
        None,
        material_fingerprint(reference),
        assay_fingerprint=assay_fingerprint(reference),
        product_document_id=quality.get("commercial_evidence", {}).get("selected_document_id"),
        comparison_signature=_solubility_comparison_signature(material),
    )
    result["catalogue_status"] = (
        "reference_available" if result.get("reason") == "missing_temperature" else "unresolved"
    )
    return result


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
    if suggest_assignments:
        _suggest_assignments(assignments, pairs, fertilizers, tanks, doses, liters, settings.fractions)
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
            "material_quality": audit_material(material, molar_masses),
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
            reference = catalogue_reference_material(material, stock_solubility._references())
            reference_fingerprint = material_fingerprint(reference)
            reference_options = {
                "assay_fingerprint": assay_fingerprint(reference),
                "comparison_signature": _solubility_comparison_signature(material),
                "reference_temperatures": (
                    tank.get("temperature_min_c"),
                    tank.get("temperature_c"),
                    tank.get("temperature_max_c"),
                ),
                "product_document_id": item["material_quality"]
                .get("commercial_evidence", {})
                .get("selected_document_id"),
                "water_mass_kg_per_l": (
                    tank["preparation_water_mass_kg"] / tank["liters"]
                    if tank.get("preparation_water_mass_kg")
                    else None
                ),
                "water_liters_per_l": (
                    tank["preparation_water_liters"] / tank["liters"] if tank.get("preparation_water_liters") else None
                ),
            }
            item["solubility"] = screen_stock_solubility(
                reference.name,
                item["unit"],
                per_liter,
                tank.get("temperature_c"),
                reference_fingerprint,
                **reference_options,
            )
            screen = item["solubility"]
            if tank.get("temperature_min_c") is not None or tank.get("temperature_max_c") is not None:
                screen["temperature_range"] = screen_stock_temperature_range(
                    reference.name,
                    item["unit"],
                    per_liter,
                    tank.get("temperature_min_c"),
                    tank.get("temperature_c"),
                    tank.get("temperature_max_c"),
                    reference_fingerprint,
                    **reference_options,
                )
            samples = [screen, *screen.get("temperature_range", {}).get("samples", [])]
            for sample in samples:
                if sample.get("aqueous_dose"):
                    sample["aqueous_dose"]["nominal_mass_g_in_tank"] = (
                        sample["aqueous_dose"]["nominal_mass_g_per_l"] * tank["liters"]
                    )
                for prefix in ("reference", "analogue", "comparison"):
                    limit_key = "limit_g_per_l" if prefix == "reference" else f"{prefix}_limit_g_per_l"
                    limit = sample.get(limit_key)
                    if limit is not None:
                        sample[f"{prefix}_limit_g_in_tank"] = limit * tank["liters"]
                        sample[f"{prefix}_headroom_g_in_tank"] = (limit - per_liter) * tank["liters"]
            exceeded = [sample for sample in samples if sample["status"] == "above_reference"]
            if exceeded:
                issue = finding("solubility_exceeds_screen", [name], tank=assignment)
                documented = [
                    sample for sample in exceeded if sample["reference_limit_kind"] != "historical_density_one_screen"
                ]
                issue["blocks_export"] = bool(documented)
                worst = min(documented or exceeded, key=lambda sample: sample["limit_g_per_l"])
                issue["actual_g_per_l"] = per_liter
                issue["limit_g_per_l"] = worst["limit_g_per_l"]
                issue["temperature_c"] = worst["temperature_c"]
                issue["reference_limit_kind"] = worst["reference_limit_kind"]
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
        names = {i["name"] for i in tank["ingredients"]}
        ph = (tank.get("chemistry_evidence") or {}).get("measured_ph")
        if not tank.get("prepared") and tank.get("role", "fertilizer") == "fertilizer":
            tank["preparation_guide"] = _preparation_guide(names, fertilizers)
        for name in sorted(names):
            if metal_form(fertilizers[name]) in CHELATES and ph is not None and ph <= 3.5:
                finding("chelate_low_ph", [name], tank["id"])["blocks_export"] = True
        for (left, right), risks in pairs.items():
            if left in names and right in names:
                issue = finding("pair_risk", [left, right], tank["id"], risks)
                if risks == ["magnesium_phosphorus"] and any(
                    _family(fertilizers[n]) == "magnesium_sulfate" for n in (left, right)
                ):
                    issue["measured_stock_ph"] = ph
                    issue["ph_condition"] = "unknown" if ph is None else ("met" if ph <= 5 else "exceeded")
                    issue["evidence"] = "Haifa two-tank MgSO4 + P; pH condition only"
                    if ph is not None and ph > 5:
                        issue["blocks_export"] = True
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
            "final_flow_l_per_h": settings.final_flow_l_per_h,
            "duration_h": liters / settings.final_flow_l_per_h if settings.final_flow_l_per_h else None,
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
            item["code"] in {"material_changed", "insufficient_stock", "injection_flow_mismatch"}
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
            result, recipe, source_water, settings, fertilizers, molar_masses, assess_chemistry
        )
    if preview_dilution and not shares:
        result["dilution_preview"] = _preview_dilution(
            result, recipe, source_water, settings, fertilizers, molar_masses, assess_chemistry
        )
    json.dumps(result, allow_nan=False)
    return result


def _preview_separation(plan, recipe, source_water, settings, fertilizers, mm, assess_chemistry):
    """Evaluate a separate candidate with the original planner; never commit it."""
    risks = [item for item in plan["findings"] if item["code"] == "pair_risk"]
    if not risks or not plan["complete"]:
        return {"status": "not_applicable"}
    if any(tank.prepared is not None for tank in settings.tanks.values()):
        return {"status": "not_applicable", "reason": "prepared_stock_requires_explicit_replacement"}
    original_assignments = dict(plan["settings"]["assignments"])
    assignments = dict(original_assignments)
    for item in risks:
        for name in item["materials"]:
            assignments[name] = None
    doses = {item["name"]: item["recipe_amount"] for item in plan["ingredients"]}
    pairs = {
        (left, right): pair_risks
        for left, right in combinations(sorted(doses), 2)
        if (pair_risks := _pair_risks(fertilizers[left], fertilizers[right]))
    }
    _suggest_assignments(
        assignments,
        pairs,
        fertilizers,
        {key: tank.model_dump() for key, tank in settings.tanks.items()},
        doses,
        plan["liters"],
    )
    changed_tanks = {
        assignment
        for name, old in original_assignments.items()
        if old != assignments[name]
        for assignment in (old, assignments[name])
        if assignment in settings.tanks
    }
    # The original measured water and pH belong to the old preparation.
    tanks = {
        key: tank.model_copy(
            update={
                "preparation_water_mass_kg": None,
                "preparation_water_liters": None,
                "chemistry_evidence": None,
            }
        )
        if key in changed_tanks
        else tank
        for key, tank in settings.tanks.items()
    }
    final_temperature = settings.final_temperature
    if changed_tanks and final_temperature is not None:
        final_temperature = final_temperature.model_copy(update={"chemistry_evidence": None})
    trial = settings.model_copy(
        update={"assignments": assignments, "tanks": tanks, "final_temperature": final_temperature}
    )
    try:
        candidate = plan_stock_solutions(
            recipe, source_water, trial, fertilizers, mm, assess_chemistry=assess_chemistry
        )
    except (ValueError, OverflowError) as exc:
        return {"status": "invalid_candidate", "reason": str(exc)}
    remaining = sum(item["code"] == "pair_risk" for item in candidate["findings"])
    return {
        "status": "ready"
        if candidate["complete"] and candidate["exportable"] and remaining < len(risks)
        else "no_verified_improvement",
        "pair_findings_before": len(risks),
        "pair_findings_after": remaining,
        "candidate": candidate,
    }


def _screen_samples(ingredient):
    screen = ingredient.get("solubility") or {}
    return [screen, *screen.get("temperature_range", {}).get("samples", [])]


def _preview_dilution(plan, recipe, source_water, settings, fertilizers, mm, assess_chemistry):
    """Try half concentration and twice finished stock volume, not a pump recommendation."""
    risks = [item for item in plan["findings"] if item["code"] == "solubility_exceeds_screen"]
    if not risks or not plan["complete"]:
        return {"status": "not_applicable"}
    affected = {item["tank"] for item in risks}
    if any(settings.tanks[key].prepared is not None for key in affected):
        return {"status": "not_applicable", "reason": "prepared_stock_requires_explicit_replacement"}
    tanks = dict(settings.tanks)
    for tank_id in affected:
        tank = tanks[tank_id]
        if tank.factor <= 2:
            return {"status": "no_verified_improvement", "reason": "trial_factor_must_exceed_one"}
        # New mixture preparation measurements cannot be copied as measured facts.
        # Preserve any entered injector flow so an incompatible pump is visible.
        tanks[tank_id] = tank.model_copy(
            update={
                "liters": tank.liters * 2,
                "factor": tank.factor / 2,
                "preparation_water_mass_kg": None,
                "preparation_water_liters": None,
                "chemistry_evidence": None,
            }
        )
    trial = settings.model_copy(
        update={
            "tanks": tanks,
            "assignments": dict(plan["settings"]["assignments"]),
            "final_temperature": (
                settings.final_temperature.model_copy(update={"chemistry_evidence": None})
                if settings.final_temperature is not None
                else None
            ),
        }
    )
    try:
        candidate = plan_stock_solutions(
            recipe, source_water, trial, fertilizers, mm, assess_chemistry=assess_chemistry
        )
    except (ValueError, OverflowError) as exc:
        return {"status": "invalid_candidate", "reason": str(exc)}
    original = {item["name"]: item for item in plan["ingredients"]}
    revised = {item["name"]: item for item in candidate["ingredients"]}
    checked = True
    for risk in risks:
        for name in risk["materials"]:
            original_exceedances = [
                sample for sample in _screen_samples(original[name]) if sample["status"] == "above_reference"
            ]
            trial_samples = {sample.get("temperature_c"): sample for sample in _screen_samples(revised[name])}
            for sample in original_exceedances:
                result = trial_samples.get(sample["temperature_c"], {})
                checked = (
                    checked
                    and sample["qualification"]["qualified_reference_screen"]
                    and result.get("qualification", {}).get("qualified_reference_screen", False)
                    and result.get("status") == "within_reference"
                )
    remaining = sum(item["code"] == "solubility_exceeds_screen" for item in candidate["findings"])
    return {
        "status": "ready" if checked and candidate["exportable"] and remaining == 0 else "review_required",
        "solubility_findings_before": len(risks),
        "solubility_findings_after": remaining,
        "candidate": candidate,
    }
