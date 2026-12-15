"""Recipe scaling and composition-based stock preparation suggestions."""

from __future__ import annotations

import hashlib
import json
import math
from itertools import combinations

from . import stock_solubility
from .core import compute_solution, normalize_water_profile
from .data_io import Fertilizer
from .material_quality import (
    assay_fingerprint,
    audit_material,
    catalogue_reference_material,
    material_family,
)
from .solution_chemistry import source_water_chemistry
from .solution_equilibrium import DeliveryError
from .solver_history import snapshot_fingerprint
from .stock_acid import AcidProduct as AcidProduct
from .stock_acid import IrrigationAcidAdvice as IrrigationAcidAdvice
from .stock_acid import SupplementalAcidProduct as SupplementalAcidProduct
from .stock_acid import UreaSulfuricEndpoint as UreaSulfuricEndpoint
from .stock_acid import WaterAcidAdvice as WaterAcidAdvice
from .stock_chemistry import InventoryChemistryEvidence as InventoryChemistryEvidence
from .stock_chemistry import StockChemistryPoint as StockChemistryPoint
from .stock_chemistry import assess_recipe_inventory, assess_stock_points, derive_complete_mix_evidence
from .stock_delivery_balance import _stock_delivery_mass_balance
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
from .stock_solubility import screen_stock_solubility, screen_stock_temperature_range
from .validation import non_negative_float, positive_float
from .water_evidence import WaterValue, parse_water_value, validate_water_values

PREPARATION_TEMPERATURE_C = 25.0


def _family(material):
    return (material_family(material) or {}).get("id") or ""


def metal_form(material):
    """Use the catalogue identity, never infer complexation from a metal percentage."""
    if not any(material.comp.get(k, 0) > 0 for k in ("Fe", "Mn", "Zn", "Cu")):
        return None
    form = _family(material).rsplit("_", 1)[-1]
    if form in {"edta", "dtpa", "eddha", "hbed", "nitrate", "sulfate", "chloride"}:
        return form
    return "unknown"


CHELATES = {"edta", "dtpa", "eddha", "hbed"}
METAL_SALTS = {"sulfate", "nitrate", "chloride"}


def _preparation_guide(names, fertilizers):
    """Haifa two-tank preparation table. Partial order only, never a compatibility decision."""
    nitrate = ("ammonium_nitrate", "magnesium_nitrate", "calcium_nitrate", "potassium_nitrate")
    phosphate = ("potassium_sulfate", "mkp", "map", "potassium_nitrate", "magnesium_sulfate")
    families = {n: _family(fertilizers[n]) for n in sorted(names)}
    # Greenhouse calcium nitrate double salt, Haifa Cal GG SDS section 1.
    families = {n: "calcium_nitrate" if f == "calcium_ammonium_nitrate" else f for n, f in families.items()}
    present = set(families.values())
    a = bool(present.intersection(nitrate[:-1]))
    b = bool(present.intersection(phosphate) - {"potassium_nitrate"})
    chelates = [n for n in families if metal_form(fertilizers[n]) in CHELATES]
    order = nitrate if a and not b else phosphate if b and not a else ()
    ordered = [n for family in order for n, value in families.items() if value == family]
    # Do not prescribe a pH range for mixed or unidentified bulk products.
    known = all(
        n in ordered or n in chelates or f in {"borax", "boron_acid", "molybdate_sodium"} for n, f in families.items()
    )
    return {
        "source": "https://www.haifa-group.com/how-prepare-fertilizer-solutions-two-tank-system",
        "ordered": ordered if len(ordered) > 1 else [],
        "chelates": chelates,
        "profile": ("nitrate" if a else "phosphate_sulfate") if known and order else None,
    }


def _stock_parts(settings, assignments, doses, tanks, fertilizers, liters, suggest, adjusters):
    """Water-fill compatible nitrate stocks by delivered concentration (Yara 2026 p.32).

    Only reuse occupied tanks, so this cannot silently change the water withdrawal.
    Independently check every resulting concentration with the normal stock screen.
    """
    shares = dict(settings.fractions)
    if shares.keys() - doses.keys():
        raise ValueError("Fractional material missing from recipe")
    for name in shares:
        if fertilizers[name].liquid or name in adjusters:
            raise ValueError("Only solid fertilizers may be split")
    if suggest and settings.fractional_allocation and settings.mode in ("ab", "multi"):
        eligible = {"potassium_nitrate", "ammonium_nitrate"}
        for name in sorted(doses):
            original = assignments[name]
            if (
                original not in tanks
                or settings.assignments.get(name) is not None
                or name in shares
                or name in adjusters
                or fertilizers[name].liquid
                or _family(fertilizers[name]) not in eligible
            ):
                continue
            loads = {}
            for key, tank in tanks.items():
                if (
                    tank.get("role", "fertilizer") != "fertilizer"
                    or tank.get("prepared")
                    or tank["factor"] * tank["liters"] < liters
                ):
                    continue
                occupants = [n for n in doses if n != name and (assignments[n] == key or key in shares.get(n, {}))]
                if not occupants or any(_pair_risks(fertilizers[name], fertilizers[n]) for n in occupants):
                    continue
                loads[key] = math.fsum(
                    doses[n] * shares.get(n, {}).get(key, 1) for n in occupants if not fertilizers[n].liquid
                )
            if original not in loads or len(loads) < 2:
                continue
            active = sorted(loads)
            while active:
                level = (doses[name] + math.fsum(loads[k] for k in active)) / math.fsum(
                    1 / tanks[k]["factor"] for k in active
                )
                valid = [k for k in active if level / tanks[k]["factor"] > loads[k]]
                if valid == active:
                    break
                active = valid
            if len(active) > 1:
                parts = {k: (level / tanks[k]["factor"] - loads[k]) / doses[name] for k in active}
                if (
                    min(parts.values()) > 0
                    and max(parts.values()) < 1
                    and math.isclose(math.fsum(parts.values()), 1, rel_tol=0, abs_tol=1e-12)
                ):
                    shares[name] = parts
                    assignments[name] = None
    return shares


def _portions(doses, assignments, shares):
    for name, dose in doses.items():
        if name not in shares:
            yield name, dose, assignments[name]
            continue
        keys = sorted(shares[name], key=lambda k: (shares[name][k], k))
        amounts = [dose * shares[name][key] for key in keys[:-1]]
        amounts.append(dose - math.fsum(amounts))
        for key, amount in zip(keys, amounts, strict=True):
            yield name, positive_float(amount, "split dose"), key


def _pair_risks(left: Fertilizer, right: Fertilizer) -> list[str]:
    risks = set()
    for source, partner in ((left, right), (right, left)):
        first, second = source.comp, partner.comp
        if second.get("P2O5", 0) > 0 and metal_form(source) in METAL_SALTS:
            risks.add("metal_phosphate")
        if first.get("CaO", 0) > 0:
            if second.get("P2O5", 0) > 0:
                risks.add("calcium_phosphorus")
            if second.get("SO4", 0) > 0:
                risks.add("calcium_sulfate")
        if first.get("MgO", 0) > 0 and second.get("P2O5", 0) > 0:
            risks.add("magnesium_phosphorus")
        if (first.get("CaO", 0) > 0 or first.get("MgO", 0) > 0) and (
            second.get("CO3", 0) > 0 or second.get("HCO3", 0) > 0
        ):
            risks.add("carbonate")
        if first.get("SiO2", 0) > 0:
            risks.add("silicon")
    return sorted(risks)


def _suggest_assignments(
    assignments: dict[str, Assignment],
    pairs: dict[tuple[str, str], list[str]],
    fertilizers: dict[str, Fertilizer],
    tanks: dict,
    doses: dict[str, float],
    batch_liters: float,
    pinned=None,
) -> None:
    pinned = pinned or {}
    neighbors: dict[str, set[str]] = {name: set() for name in assignments}
    conditional: dict[str, set[str]] = {name: set() for name in assignments}
    for (left, right), risks in pairs.items():
        if any(risk not in {"magnesium_phosphorus", "metal_phosphate"} for risk in risks):
            neighbors[left].add(right)
            neighbors[right].add(left)
        else:
            conditional[left].add(right)
            conditional[right].add(left)
    order = sorted(assignments, key=lambda name: (-len(neighbors[name]), -fertilizers[name].comp.get("CaO", 0), name))
    loads = {tank: sum(doses[name] for name, assignment in assignments.items() if assignment == tank) for tank in tanks}
    for name in order:
        if name in pinned or assignments[name] is not None or fertilizers[name].liquid or not fertilizers[name].comp:
            continue
        occupied = {assignments[other] for other in neighbors[name]}
        occupied.update(key for other in neighbors[name] for key in pinned.get(other, {}))
        available = [
            tank
            for tank in tanks
            if tank not in occupied
            and tanks[tank].get("role", "fertilizer") == "fertilizer"
            and tanks[tank].get("prepared") is None
        ]
        # Yara pp.32,36: avoid a strongly acidic or phosphate-rich location for chelates.
        chelated = metal_form(fertilizers[name]) in CHELATES

        phosphate = fertilizers[name].comp.get("P2O5", 0) > 0

        def placement(key, chelated=chelated, phosphate=phosphate):
            if not (chelated or phosphate):
                return (False, False)
            ph = (tanks[key].get("chemistry_evidence") or {}).get("measured_ph")
            return (
                chelated and ph is not None and ph <= 3.5,
                any(
                    (a == key or key in pinned.get(n, {}))
                    and (
                        (chelated and fertilizers[n].comp.get("P2O5", 0) > 0)
                        or (phosphate and metal_form(fertilizers[n]) in CHELATES)
                    )
                    for n, a in assignments.items()
                ),
            )

        assignments[name] = min(
            available,
            key=lambda tank: (
                tanks[tank]["liters"] * tanks[tank]["factor"] < batch_liters,
                placement(tank)[0],
                sum(assignments[other] == tank or tank in pinned.get(other, {}) for other in conditional[name]),
                placement(tank)[1],
                loads[tank] == 0,
                (loads[tank] + doses[name]) * tanks[tank]["factor"],
                tank,
            ),
            default=None,
        )
        if assignments[name] is not None:
            loads[assignments[name]] += doses[name]


def material_fingerprint(material: Fertilizer) -> str:
    definition = {
        "name": material.name,
        "liquid": material.liquid,
        "weight_factor": float(material.weight_factor),
        "comp": {key: float(value) for key, value in material.comp.items() if value},
    }
    if material.chemistry_identity is not None:
        definition["chemistry_identity"] = material.chemistry_identity
    return hashlib.sha256(json.dumps(definition, sort_keys=True, ensure_ascii=False).encode("utf-8")).hexdigest()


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


def _effective_liquid_state(state, policy):
    """Plan at the reference temperature without relabeling old measurements."""
    data = state.model_dump() if state is not None else {}
    if policy == "research_range":
        return data
    current = data.get("temperature_c")
    evidence = data.get("chemistry_evidence") or {}
    if current != PREPARATION_TEMPERATURE_C:
        # A planning setpoint is not evidence of the measurement temperature.
        evidence = {**evidence, "measured_ph": None}
    data.pop("temperature_min_c", None)
    data.pop("temperature_max_c", None)
    return {**data, "temperature_c": PREPARATION_TEMPERATURE_C, "chemistry_evidence": evidence}


def _apply_prepared_stock(tanks, assignments, doses, liters):
    """Derive effective factors from actual stock without changing the saved recipe."""
    for tank_id, tank in tanks.items():
        names = {name for name, assigned in assignments.items() if assigned == tank_id}
        role = tank.get("role", "fertilizer")
        if role == "inactive" and names:
            raise ValueError(f"Inactive tank {tank_id} has assigned materials")
        if role in {"acid", "organic", "other"} and len(names) > 1:
            raise ValueError(f"Dedicated tank {tank_id} requires a single explicitly assigned product")
        prepared = tank.get("prepared")
        if prepared is None or not names:
            continue
        concentrations = prepared["amounts_per_l"]
        if set(concentrations) != names:
            raise ValueError(f"Prepared stock {tank_id} does not match assigned materials")
        recipe_concentrations = {name: positive_float(doses[name] / liters, "recipe concentration") for name in names}
        factors = [concentrations[name] / recipe_concentrations[name] for name in sorted(names)]
        factor = factors[0]
        if factor <= 1 or not math.isfinite(factor):
            raise ValueError(f"Prepared stock {tank_id} cannot be used as a concentrate for this recipe")
        if any(not math.isclose(value, factor, rel_tol=1e-8) for value in factors):
            raise ValueError(f"Prepared stock {tank_id} cannot deliver this recipe with one withdrawal ratio")
        tank["factor"] = factor
        tank["dose_ml_per_l"] = 1000 / factor


def _preparation_acid_pair_risks(tank, advice, fertilizers, mm):
    if tank["id"] == "direct":
        return {}
    acid = Fertilizer(advice.chemical, True, advice.density_g_ml, advice.assay(mm))
    return {
        item["name"]: risks
        for item in tank.get("ingredients", [])
        if (risks := _pair_risks(acid, fertilizers[item["name"]]))
    }


def _manual_water_treatments(settings, treatment_tanks, liters, fertilizers, mm, adjusters, overlapping):
    """Report each treatment against its own preparation volume and withdrawal."""
    reports = {}
    if overlapping:
        return reports
    for tank in treatment_tanks:
        scope = tank["id"]
        advice = settings.water_acid_advice.get(scope)
        if advice is None:
            continue
        report = {"chemical": advice.chemical, "status": "unavailable"}
        preparation_liters = max(advice.water_liters, tank.get("preparation_water_liters") or 0.0)
        if preparation_liters > tank["liters"]:
            report["reason"] = "preparation_water_exceeds_volume"
        elif advice.residual_meq_l > advice.alkalinity_meq_l:
            report["reason"] = "acid_cannot_raise_alkalinity"
        else:
            fraction = tank.get("dose_ml", liters * 1000) / (1000 * tank["liters"])
            try:
                treatment = advice.estimate(mm, fraction, liters)
                matched = advice.matching_product(fertilizers, mm)
                risks = (
                    _preparation_acid_pair_risks(tank, advice, fertilizers, mm)
                    if treatment["estimated_product_ml"] > 0
                    else {}
                )
                other_liquid_ml = sum(
                    item["stock_amount"]
                    for item in tank.get("ingredients", [])
                    if item["unit"] == "mL" and not (item["name"] == matched and matched in adjusters)
                )
                if treatment["estimated_product_ml"] > 0 and tank.get("prepared") is not None:
                    report["reason"] = "material_changed"
                elif risks:
                    report["reason"] = "pair_risk"
                    report["incompatible_materials"] = risks
                elif preparation_liters + (other_liquid_ml + treatment["estimated_product_ml"]) / 1000 > tank["liters"]:
                    report["reason"] = "preparation_water_exceeds_volume"
                else:
                    report = {
                        **treatment,
                        "status": "estimated",
                        "water_liters": advice.water_liters,
                        "delivered_fraction": fraction,
                        "matched_solver_product": matched,
                    }
            except (DeliveryError, OverflowError, ZeroDivisionError):
                report["reason"] = "acid_product_out_of_numeric_range"
        reports[scope] = report
    return reports


def _allocate_stock_water_acid(ingredients, active_tanks, treatments, adjusters):
    """Account for declared pretreatment inside the stock rather than injecting its volume twice."""
    by_name = {item["name"]: item for item in ingredients if item["name"] in adjusters and item["unit"] == "mL"}
    tanks = {tank["id"]: tank for tank in active_tanks}
    grouped = {}
    for scope, treatment in treatments.items():
        name = treatment.get("matched_solver_product")
        if scope not in tanks or name not in by_name or treatment.get("status") != "estimated":
            continue
        item = by_name[name]
        if item["assignment"] == "separate":
            grouped.setdefault(name, []).append((scope, treatment))
        elif item["assignment"] == scope and math.isclose(
            item["stock_amount"], treatment["estimated_product_ml"], rel_tol=1e-8, abs_tol=1e-9
        ):
            treatment["accounted_in_stock"] = True
        else:
            treatment["placement_review_required"] = True
    for name, entries in grouped.items():
        item = by_name[name]
        amount = math.fsum(row["delivered_product_ml"] for _, row in entries)
        dose = item["recipe_amount"]
        if amount > dose and not math.isclose(amount, dose, rel_tol=1e-8, abs_tol=1e-9):
            for _, row in entries:
                row["placement_review_required"] = True
            continue
        item["stock_water_treatment_ml"] = min(amount, dose)
        item["separate_delivery_ml"] = max(0.0, dose - amount)
        for scope, row in entries:
            row["accounted_in_stock"] = True
            tanks[scope]["water_treatment_material"] = {"name": name, "stock_amount": row["estimated_product_ml"]}
            tanks[scope]["total_liquid_ml"] += row["estimated_product_ml"]


def _manual_acid_accounting(treatments, irrigation, ingredients, adjusters):
    """Compare the entire proposed dose with the recipe; never interpret it as an extra dose."""
    rows = list(treatments.items()) + ([("carrier", irrigation)] if irrigation is not None else [])
    if not rows:
        return None
    existing = {item["name"]: item for item in ingredients}
    expected = {}
    details = []
    for scope, row in rows:
        name = row.get("matched_solver_product")
        amount = row.get("delivered_recipe_amount", row.get("delivered_product_ml"))
        unit = row.get("delivered_recipe_unit", "mL")
        if row.get("status") == "unavailable" or amount is None:
            details.append({"scope": scope, "chemical": row["chemical"], "status": "unavailable"})
        elif amount > 0 and name is None:
            details.append({"scope": scope, "chemical": row["chemical"], "status": "not_registered"})
        elif name:
            aggregate = expected.setdefault(name, {"amount": 0.0, "unit": unit, "placement_review_required": False})
            aggregate["amount"] += amount
            aggregate["placement_review_required"] |= row.get("placement_review_required", False)
    for name, value in expected.items():
        item = existing.get(name, {})
        actual = item.get("recipe_amount", 0.0)
        planned = value["amount"]
        unit = value["unit"]
        matches = (
            name in adjusters and item.get("unit") == unit and math.isclose(actual, planned, rel_tol=1e-8, abs_tol=1e-9)
        )
        status = (
            "review_difference"
            if value["placement_review_required"] or (actual and not matches)
            else "included"
            if matches or (actual == planned == 0)
            else "not_in_recipe"
        )
        quantities = (
            {"expected_ml": planned, "recipe_ml": actual}
            if unit == "mL"
            else {"expected_g": planned, "recipe_g": actual}
        )
        details.append({"name": name, **quantities, "status": status})
    unknown_demand = any(row["status"] in {"unavailable", "not_registered"} for row in details)
    for name in sorted(adjusters - expected.keys()):
        item = existing.get(name, {})
        actual = item.get("recipe_amount", 0)
        if actual > 0:
            proposed = None if unknown_demand else 0.0
            quantities = (
                {"expected_ml": proposed, "recipe_ml": actual}
                if item["unit"] == "mL"
                else {"expected_g": proposed, "recipe_g": actual}
            )
            details.append({"name": name, **quantities, "status": "review_difference"})
    return {
        "basis": "total_estimated_vs_declared_recipe_not_additional_dose",
        "rows": details,
        "requires_review": any(row["status"] != "included" for row in details),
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


def _pump_target(channel, required_liters, duration, operating_point, stock_available_liters=None):
    required_flow = positive_float(required_liters / duration, "required pump flow")
    findings = []
    pump_inventory = operating_point.available_liters if operating_point is not None else None
    if (
        stock_available_liters is not None
        and pump_inventory is not None
        and not math.isclose(stock_available_liters, pump_inventory, rel_tol=1e-9, abs_tol=1e-9)
    ):
        raise ValueError(f"Pump inventory for channel {channel} disagrees with prepared stock inventory")
    available = stock_available_liters if stock_available_liters is not None else pump_inventory
    if operating_point is None:
        findings.append("equipment_not_declared")
    else:
        if not operating_point.min_flow_l_per_h <= required_flow <= operating_point.max_flow_l_per_h:
            findings.append("outside_declared_flow_range")
        if not math.isclose(
            operating_point.operating_pressure_bar, operating_point.calibrated_pressure_bar, rel_tol=1e-9, abs_tol=1e-9
        ):
            findings.append("pressure_not_at_calibrated_point")
        if available is None:
            findings.append("inventory_not_declared")
    if available is not None and available < required_liters:
        findings.append("insufficient_available_inventory")
    return {
        "channel_id": channel,
        "required_flow_l_per_h": required_flow,
        "required_liters": required_liters,
        "operating_point": operating_point.model_dump() if operating_point is not None else None,
        "available_liters": available,
        "available_runtime_h": available / required_flow if available is not None else None,
        "findings": findings,
    }


def _simultaneous_capacity(channels, settings, final_flow):
    """Check declared shared throughput and intersect calibrated channel ranges."""
    total = math.fsum(channel["required_flow_l_per_h"] for channel in channels)
    limit = settings.simultaneous_max_flow_l_per_h
    findings = []
    if len(channels) > 1 and limit is None:
        findings.append("simultaneous_capacity_not_declared")
    if limit is not None and total > limit:
        findings.append("simultaneous_capacity_exceeded")
    lower, upper = [], []
    for channel in channels:
        point = channel["operating_point"]
        if point is None or "pressure_not_at_calibrated_point" in channel["findings"]:
            break
        fraction = channel["required_flow_l_per_h"] / final_flow
        lower.append(point["min_flow_l_per_h"] / fraction)
        upper.append(point["max_flow_l_per_h"] / fraction)
    else:
        if upper and (len(channels) == 1 or limit is not None):
            if limit is not None:
                upper.append(limit / (total / final_flow))
            if max(lower) > min(upper):
                findings.append("no_common_calibrated_flow_range")
            else:
                return {
                    "total_target_flow_l_per_h": total,
                    "declared_max_flow_l_per_h": limit,
                    "min_final_flow_l_per_h": max(lower),
                    "max_final_flow_l_per_h": min(upper),
                }, findings
    return {
        "total_target_flow_l_per_h": total,
        "declared_max_flow_l_per_h": limit,
        "min_final_flow_l_per_h": None,
        "max_final_flow_l_per_h": None,
    }, findings


def preparation_snapshot(plan):
    """Canonical stock preparation identity shared by industrial reviews and targets."""
    materials = [
        {key: item[key] for key in ("name", "unit", "assignment", "recipe_amount", "stock_amount_per_l")}
        for item in plan["ingredients"]
    ]
    preparation = {
        "mode": plan["mode"],
        "final_volume_liters": plan["liters"],
        "settings": {key: value for key, value in plan["settings"].items() if key != "manual_ec_measurements"},
        "materials": materials,
    }
    return preparation


def preparation_ec_report(plan, settings, fertilizers):
    """Bind optional manual observations to this preparation, not to an executable control request."""
    scopes = [tank["id"] for tank in plan["tanks"]] + ["final"]
    identity = snapshot_fingerprint(
        {
            "preparation": preparation_snapshot(plan),
            "materials": {
                item["name"]: material_fingerprint(fertilizers[item["name"]]) for item in plan["ingredients"]
            },
            "elements": plan["final_solution"]["elements_mg_per_l"],
        }
    )
    recorded = settings.manual_ec_measurements
    valid = (
        recorded is not None
        and recorded.preparation_fingerprint == identity
        and set(recorded.values_mS_cm_at_25) <= set(scopes)
    )
    return {
        "preparation_fingerprint": identity,
        "scopes": scopes,
        "status": "recorded" if valid else "stale" if recorded is not None else "not_recorded",
        "values_mS_cm_at_25": recorded.values_mS_cm_at_25 if valid else {},
        "temperature_basis_c": 25,
        "source": "operator_entered",
        "live_measurement": False,
        "hardware_command": False,
    }


def prepared_acid_receipt(plan):
    """C16.1: receive upstream evidence without equipment or a second acid calculation."""
    delivery = plan["delivery"]
    advice = delivery.get("irrigation_acid") or {}
    settings = plan["settings"]
    declaration = advice.get("product_declaration") or settings.get("irrigation_acid") or {}
    accounting = delivery.get("acid_accounting")
    name = advice.get("matched_solver_product")
    amount = advice.get("delivered_product_ml") if advice.get("status") == "estimated" else None
    target = advice.get("target_ph", (settings.get("irrigation_acid") or {}).get("target_ph"))
    material = next((row for row in plan["ingredients"] if row["name"] == name), None)
    balance = (plan.get("final_solution") or {}).get("contribution_balance") or {}
    sources = balance.get("material_sources", {})
    treatments = {
        scope: reading["water_treatment"]
        for scope, reading in delivery.get("manual_ph", {}).items()
        if "water_treatment" in reading
    }
    reasons = []
    route = "unknown"
    independent_liters = None
    if not plan["complete"] or not plan["exportable"]:
        reasons.append("preparation_not_ready")
    if accounting is None or accounting["requires_review"]:
        reasons.append("upstream_reconciliation_required")
    if target is None:
        reasons.append("target_ph_unknown")
    if amount is None:
        reasons.append("volumetric_dose_unknown")
        if not settings.get("irrigation_acid") and treatments and accounting and not accounting["requires_review"]:
            route = "direct_preparation" if plan["mode"] == "direct" else "stock_preparation"
    elif amount == 0:
        route = "zero"
        independent_liters = 0.0
    elif (
        material is None
        or material["unit"] != "mL"
        or sources.get(name, {}).get("role") != "ph_adjuster"
        or not balance.get("balanced")
        or material["assignment"] != "separate"
        or not math.isclose(
            material.get("separate_delivery_ml", material["recipe_amount"]), amount, rel_tol=1e-8, abs_tol=1e-9
        )
    ):
        reasons.append("acid_placement_or_identity_unreconciled")
    elif plan["mode"] == "direct":
        route = "direct_preparation"
        independent_liters = 0.0
    else:
        route = "independent"
        independent_liters = amount / 1000
    if reasons:
        independent_liters = None
    body = {
        "schema_version": 1,
        "preparation_fingerprint": snapshot_fingerprint(preparation_snapshot(plan)),
        "status": "blocked" if reasons else "received",
        "target_ph": target,
        "product": declaration,
        "product_name": name,
        "product_fingerprint": settings.get("material_fingerprints", {}).get(name),
        "alkalinity_basis": advice.get("alkalinity_basis"),
        "water_evidence": (settings.get("carrier_temperature") or {}).get("chemistry_evidence"),
        "source_water": settings.get("source_water"),
        "carrier_liters": delivery["carrier_water_liters"],
        "final_liters": plan["liters"],
        "upstream_dose_liters": amount / 1000 if amount is not None else None,
        "independent_dose_liters": independent_liters,
        "route": route,
        "stock_treatments": treatments,
        "placements": [
            {
                "name": item["name"],
                "assignment": item["assignment"],
                "unit": item["unit"],
                "recipe_amount": item["recipe_amount"],
                "stock_water_treatment_ml": item.get("stock_water_treatment_ml"),
                "separate_delivery_ml": item.get("separate_delivery_ml"),
            }
            for item in plan["ingredients"]
            if sources.get(item["name"], {}).get("role") == "ph_adjuster"
        ],
        "accounting": accounting,
        "reasons": reasons,
        "hardware_command": False,
        "execution_authorized": False,
    }
    return {**body, "fingerprint": snapshot_fingerprint(body)}


def verify_prepared_acid_receipt(plan, expected_fingerprint):
    """Confirm a reconciled receipt against the current preparation, never authorize hardware."""
    receipt = plan["delivery"].get("acid_receipt")
    if receipt is None or receipt["status"] != "received":
        raise ValueError("Prepared acid receipt is unavailable or blocked")
    if receipt["fingerprint"] != expected_fingerprint or prepared_acid_receipt(plan) != receipt:
        raise ValueError("Prepared acid receipt changed; review the current recipe")
    return receipt["fingerprint"]


def _controller_draft(plan, injection, settings):
    """Bind the non-executable target data to its preparation and declared equipment."""
    preparation = preparation_snapshot(plan)
    preparation_id = snapshot_fingerprint(preparation)
    draft = {
        "schema": "agrinest.injection-targets",
        "schema_version": 1,
        "hardware_command": False,
        "authorization": "not_authorized",
        "requires_operator_review": True,
        "preparation_fingerprint": preparation_id,
        "preparation": preparation,
        "flow_basis": settings.flow_basis,
        "final_flow_l_per_h": injection["final_flow_l_per_h"],
        "carrier_flow_l_per_h": injection["carrier_flow_l_per_h"],
        "duration_h": injection["duration_h"],
        "channels": injection["channels"],
        "simultaneous_capacity": injection["simultaneous_capacity"],
        "status": injection["status"],
        "findings": injection["findings"],
        "separate_materials": injection["separate_materials"],
    }
    if settings.equipment_profile is not None:
        draft["equipment_profile"] = settings.equipment_profile.descriptor()
    draft["draft_fingerprint"] = snapshot_fingerprint(draft)
    return draft


def plan_stock_injection(plan: dict, settings: InjectionSettings) -> dict:
    """Size a draft using the existing plan's volume balance; no hardware I/O."""
    if not plan["complete"]:
        return {"status": "incomplete_preparation", "hardware_command": False, "channels": []}
    direct = plan["mode"] == "direct"
    delivery = plan["delivery"]
    volume = plan["liters"]
    carrier_fraction = delivery["carrier_water_liters"] / volume
    if direct and settings.flow_basis != "final":
        raise ValueError("Direct transfer requires the flow of the finished nutrient solution")
    final_flow = settings.flow_l_per_h if settings.flow_basis == "final" else settings.flow_l_per_h / carrier_fraction
    final_flow = positive_float(final_flow, "final flow")
    duration = positive_float(volume / final_flow, "delivery duration")
    required = {"direct": volume} if direct else {tank["id"]: tank["dose_ml"] / 1000 for tank in plan["tanks"]}
    if set(settings.pumps) - set(required):
        raise ValueError("Pump details refer to an inactive delivery channel")
    profile = settings.equipment_profile
    if profile is not None:
        for channel, point in settings.pumps.items():
            calibration = profile.pumps.get(channel)
            if calibration is None or any(
                getattr(point, key) != value for key, value in calibration.model_dump().items()
            ):
                raise ValueError(f"Pump calibration for channel {channel} disagrees with equipment profile")
        if profile.simultaneous_max_flow_l_per_h is not None:
            if settings.simultaneous_max_flow_l_per_h not in (None, profile.simultaneous_max_flow_l_per_h):
                raise ValueError("Shared pump capacity disagrees with equipment profile")
            settings = settings.model_copy(
                update={"simultaneous_max_flow_l_per_h": profile.simultaneous_max_flow_l_per_h}
            )
    stock_inventory = {tank["id"]: tank["available_liters"] for tank in plan["tanks"] if "available_liters" in tank}
    channels = [
        _pump_target(channel, amount, duration, settings.pumps.get(channel), stock_inventory.get(channel))
        for channel, amount in required.items()
    ]
    separate = [] if direct else [item["name"] for item in plan["ingredients"] if item["assignment"] == "separate"]
    findings = []
    if not plan["exportable"]:
        findings.append("preparation_not_exportable")
    if separate:
        findings.append("separate_material_additions_not_in_pump_targets")
    if any(channel["findings"] for channel in channels):
        findings.append("equipment_or_inventory_review")
    capacity, capacity_findings = _simultaneous_capacity(channels, settings, final_flow)
    findings.extend(capacity_findings)
    report = {
        "schema_version": 1,
        "status": "review_required" if findings else "calculated_draft",
        "hardware_command": False,
        "mode": "direct_transfer" if direct else "concentrate_injection",
        "input_flow_basis": settings.flow_basis,
        "input_flow_l_per_h": settings.flow_l_per_h,
        "final_flow_l_per_h": final_flow,
        "carrier_flow_l_per_h": None if direct else final_flow * carrier_fraction,
        "direct_liquid_flow_l_per_h": None if direct else delivery["direct_liquid_liters"] / duration,
        "duration_h": duration,
        "channels": channels,
        "simultaneous_capacity": capacity,
        "separate_materials": separate,
        "findings": findings,
        "assumptions": ["constant_flow", "additive_volume", "no_hydraulic_or_hardware_approval"],
    }
    report["controller_draft"] = _controller_draft(plan, report, settings)
    return report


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


def _recipe_linked_chemistry(
    plan, recipe, final_calculation, settings, source_water, fertilizers, mm, mixed_water, mixed_ro
):
    """Use the existing nutrient calculation for every actual delivered inventory."""
    carrier = _effective_liquid_state(settings.carrier_temperature, settings.temperature_policy)
    final_state = _effective_liquid_state(settings.final_temperature, settings.temperature_policy)
    carrier_volume = plan["delivery"]["carrier_water_liters"]
    carrier_calc = compute_solution(
        {"liters": carrier_volume, "fertilizers": []},
        fertilizers,
        mm,
        source_water.mg_per_l,
        osmosis_percent=source_water.osmosis_percent,
        ro_water_mg_l=source_water.ro_mg_per_l,
    )
    carrier_balance = {}
    if carrier.get("temperature_c") is not None:
        carrier_balance = source_water_chemistry(
            carrier_calc, mm, carrier.get("chemistry_evidence") or {}, temperature_c=carrier["temperature_c"]
        )
    carrier_derived = carrier_balance.get("derived_evidence", {})
    carrier_report = assess_recipe_inventory(
        carrier_calc, mm, carrier, derived_evidence=carrier_derived, provisional_water=bool(carrier_derived)
    )
    if carrier_balance:
        carrier_report["source_water_balance"] = carrier_balance
    tank_reports = {}
    tank_calcs = {}
    streams = [("carrier", carrier_volume, carrier.get("chemistry_evidence") or {})]
    for tank in plan["tanks"]:
        tank_id = tank["id"]
        tank_recipe = {
            "liters": tank["liters"],
            "fertilizers": [{"name": item["name"], "grams": item["stock_amount"]} for item in tank["ingredients"]],
        }
        if tank.get("water_treatment_material"):
            treatment = tank["water_treatment_material"]
            tank_recipe["fertilizers"].append({"name": treatment["name"], "grams": treatment["stock_amount"]})
        try:
            calc = compute_solution(tank_recipe, fertilizers, mm, {}, osmosis_percent=100)
            tank_calcs[tank_id] = calc
            tank_reports[tank_id] = assess_recipe_inventory(calc, mm, tank)
            tank_reports[tank_id]["preparation_water_basis"] = "ion_free_assumption"
            if tank_id in settings.water_acid_advice:
                tank_reports[tank_id]["manual_treatment_inventory_limit"] = "preparation_water_ions_not_measured"
        except (ValueError, OverflowError) as exc:
            tank_reports[tank_id] = {"status": "incomplete", "reason": str(exc), "physical_approval": False}
        streams.append((tank_id, tank["dose_ml"] / 1000, tank.get("chemistry_evidence") or {}))
    has_separate = any(item["assignment"] == "separate" for item in plan["ingredients"])
    incomplete_delivery = not plan["complete"] or any(
        item["code"] in {"material_changed", "insufficient_stock", "injection_flow_mismatch"}
        for item in plan["findings"]
    )
    mixture = {"status": "not_derived", "reason": "no_complete_stock_stream_inventory"}
    if plan["tanks"] and not has_separate and not incomplete_delivery and len(tank_calcs) == len(plan["tanks"]):
        mixture = derive_complete_mix_evidence(streams, plan["liters"])
        if final_calculation is not None and not recipe.get("urea_as_nh4"):
            errors = {}
            for key, final_value in final_calculation.elements_mg_l.items():
                amount = math.fsum(
                    [carrier_calc.elements_mg_l.get(key, 0) * carrier_volume]
                    + [
                        tank_calcs[tank["id"]].elements_mg_l.get(key, 0) * tank["dose_ml"] / 1000
                        for tank in plan["tanks"]
                    ]
                )
                errors[key] = amount / plan["liters"] - final_value
            mixture["known_component_balance_residuals_mg_per_l"] = errors
    derived = mixture.get("derived_evidence", {})
    auto_source = False
    if not derived and carrier_derived and final_calculation is not None and not incomplete_delivery:
        # Source carbon and charge are carried by volume; the ordinary plan assumes
        # ion-free stock water and no undeclared carbon from fertilizers. A finished
        # dilute solution uses the explicitly labeled 1 kg/L approximation.
        no_extra_carbon = not any(final_calculation.fertilizer_forms_mg_l.get(key, 0) > 0 for key in ("HCO3", "CO3"))
        explicit_stock_charge_or_carbon = any(
            (tank.get("chemistry_evidence") or {}).get(key) not in (None, 0)
            for tank in plan["tanks"]
            for key in ("inorganic_carbon_mmol_per_l", "residual_charge_eq_per_kg_water")
        )
        if (
            no_extra_carbon
            and not explicit_stock_charge_or_carbon
            and plan["delivery"]["direct_liquid_liters"] == 0
            and not settings.water_acid_advice
            and not any(item["unit"] == "mL" for tank in plan["tanks"] for item in tank["ingredients"])
        ):
            final_solvent = (final_state.get("chemistry_evidence") or {}).get("solvent_kg_per_l") or 1
            fraction = carrier_volume / plan["liters"]
            derived = {
                "solvent_kg_per_l": final_solvent,
                "inorganic_carbon_mmol_per_l": carrier_derived["inorganic_carbon_mmol_per_l"] * fraction,
                "residual_charge_eq_per_kg_water": (
                    carrier_derived["residual_charge_eq_per_kg_water"]
                    * carrier_derived["solvent_kg_per_l"]
                    * fraction
                    / final_solvent
                ),
            }
            auto_source = True
            mixture["source_water_estimate"] = {
                "basis": "ion_free_stock_water_no_undeclared_fertilizer_carbon_closed_carbon",
                "derived_evidence": derived,
                "physical_approval": False,
            }
    final_evidence = final_state.get("chemistry_evidence") or {}
    differences = {
        key: final_evidence[key] - value
        for key, value in derived.items()
        if final_evidence.get(key) is not None
        and not math.isclose(final_evidence[key], value, rel_tol=1e-6, abs_tol=1e-9)
    }
    if differences:
        mixture["status"] = "inconsistent_final_evidence"
        mixture["final_evidence_differences"] = differences
        derived = {}
        auto_source = False
    final_report = {"status": "incomplete", "physical_approval": False}
    if final_calculation is not None:
        if recipe.get("urea_as_nh4"):
            # A nutrient-accounting conversion is not a chemical hydrolysis measurement.
            final_calculation = compute_solution(
                {**recipe, "urea_as_nh4": False, "solution_chemistry": None},
                fertilizers,
                mm,
                mixed_water,
                osmosis_percent=source_water.osmosis_percent,
                ro_water_mg_l=mixed_ro,
            )
        final_report = assess_recipe_inventory(
            final_calculation, mm, final_state, derived_evidence=derived, provisional_water=auto_source
        )
    return {
        "temperature_policy": settings.temperature_policy,
        "carrier": carrier_report,
        "tanks": tank_reports,
        "fully_mixed_final": final_report,
        "complete_mix": mixture,
        "local_mixing": "not_inferred_without_geometry_and_local_temperatures",
        "physical_approval": False,
    }
