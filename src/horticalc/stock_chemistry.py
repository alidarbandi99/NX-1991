"""Explicit local mixing scenarios using the existing FlahaX equilibrium kernel."""

from __future__ import annotations

import math
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, FiniteFloat

from .material_quality import audit_materials
from .nutrition_calculation import compute_solution
from .solution_chemistry import solution_chemistry_report, source_water_chemistry
from .solution_equilibrium import DeliveryError, assess_solution, chemistry


PREPARATION_TEMPERATURE_C = 25.0


class InventoryChemistryEvidence(BaseModel):
    """Measured/explicit liquid-state evidence, not inferred from fertilizer labels."""

    model_config = ConfigDict(extra="forbid")
    solvent_kg_per_l: FiniteFloat | None = Field(default=None, gt=0)
    inorganic_carbon_mmol_per_l: FiniteFloat | None = Field(default=None, ge=0)
    alkalinity_mg_l_as_caco3: FiniteFloat | None = Field(default=None, ge=0)
    measured_ph: FiniteFloat | None = Field(default=None, ge=0, le=14)
    residual_charge_eq_per_kg_water: FiniteFloat | None = None
    allocate_solids: bool = False
    phase_scope: Literal["selected", "all_supported"] = "selected"


class ChemistryStream(BaseModel):
    model_config = ConfigDict(extra="forbid")
    solvent_kg: FiniteFloat = Field(gt=0)
    totals_mol_per_kg_water: dict[str, FiniteFloat] = Field(max_length=32)
    residual_charge_eq_per_kg_water: FiniteFloat = 0


class StockChemistryPoint(BaseModel):
    model_config = ConfigDict(extra="forbid")
    streams: list[ChemistryStream] = Field(min_length=1, max_length=13)
    temperature_c: FiniteFloat
    measured_ph: FiniteFloat | None = Field(default=None, ge=0, le=14)
    allocate_solids: bool = False
    phase_scope: Literal["selected", "all_supported"] = "selected"


def assess_stock_points(points: dict[str, StockChemistryPoint]) -> dict:
    """Mix analytical inventories on a solvent-mass basis, never average pH.

    These are explicit local scenarios, not inferred hydraulic mixing or
    confirmation that the supplied stream analyses match a recipe.
    """
    reports = {}
    bases = set(chemistry()["bases"])
    for name, point in points.items():
        streams = point.streams
        if any(
            set(stream.totals_mol_per_kg_water) - bases
            or any(value < 0 for value in stream.totals_mol_per_kg_water.values())
            or "CO3-2" not in stream.totals_mol_per_kg_water
            for stream in streams
        ):
            reports[name] = {
                "status": "not_screened",
                "reason": "invalid_or_missing_carbon_inventory",
                "temperature_c": point.temperature_c,
            }
            continue
        # Normalize weights first to avoid overflowing inventory products.
        scale = max(stream.solvent_kg for stream in streams)
        weights = [stream.solvent_kg / scale for stream in streams]
        total_weight = math.fsum(weights)
        weights = [weight / total_weight for weight in weights]
        components = set().union(*(stream.totals_mol_per_kg_water for stream in streams))
        totals = {
            component: math.fsum(
                weight * stream.totals_mol_per_kg_water.get(component, 0)
                for stream, weight in zip(streams, weights, strict=True)
            )
            for component in sorted(components)
        }
        residual = math.fsum(
            weight * stream.residual_charge_eq_per_kg_water for stream, weight in zip(streams, weights, strict=True)
        )
        try:
            report = assess_solution(
                totals,
                temperature_c=point.temperature_c,
                measured_ph=point.measured_ph,
                residual_charge=residual,
                allocate_solids=point.allocate_solids,
                phase_scope=point.phase_scope,
            )
        except DeliveryError as exc:
            report = {"status": "not_screened", "reason": exc.code, "details": str(exc)}
        report["temperature_c"] = point.temperature_c
        report["mixed_analytical_totals_mol_per_kg_water"] = totals
        report["solvent_mass_fractions"] = weights
        reports[name] = report
    return {
        "basis": "explicit_local_streams_not_verified_against_recipe",
        "kinetics": "not_computed",
        "points": reports,
    }


def assess_recipe_inventory(
    calculation, molar_masses, liquid_settings, *, derived_evidence=None, provisional_water=False
):
    """Screen the actual nutrient inventory at explicitly supplied liquid temperatures.

    A measured pH applies only at the current temperature. At other temperatures
    a closed-carbon charge-balance calculation needs an explicit residual charge.
    The 5 C grid is a sampled scenario, not proof of a continuous worst case.
    """
    liquid_settings = liquid_settings or {}
    evidence = {**(derived_evidence or {})}
    evidence.update(
        {key: value for key, value in (liquid_settings.get("chemistry_evidence") or {}).items() if value is not None}
    )
    current = liquid_settings.get("temperature_c")
    low = liquid_settings.get("temperature_min_c")
    high = liquid_settings.get("temperature_max_c")
    temperatures = {value for value in (low, current, high) if value is not None}
    if low is not None and high is not None:
        temperatures.update(value for value in range(5, 46, 5) if low <= value <= high)
    samples = []
    worst = {}
    snapshot = calculation.to_dict()
    for temperature in sorted(temperatures):
        measured_ph = evidence.get("measured_ph") if temperature == current else None
        residual = evidence.get("residual_charge_eq_per_kg_water")
        settings = {
            "temperature_c": temperature,
            "solvent_kg_per_l": evidence.get("solvent_kg_per_l"),
            "inorganic_carbon_mmol_per_l": evidence.get("inorganic_carbon_mmol_per_l"),
            "allocate_solids": evidence.get("allocate_solids", False),
            "phase_scope": evidence.get("phase_scope", "selected"),
            "measured_final_ph": measured_ph,
        }
        if residual is not None:
            settings["residual_charge_eq_per_kg_water"] = residual
        if measured_ph is None and residual is None:
            missing = ["residual_charge_eq_per_kg_water"]
            missing.extend(key for key in ("solvent_kg_per_l", "inorganic_carbon_mmol_per_l") if settings[key] is None)
            report = {"status": "insufficient_evidence", "missing": missing}
        else:
            report = solution_chemistry_report(calculation, molar_masses, settings, provisional_water=provisional_water)
        if provisional_water and report["status"] == "screened":
            report["model_limitations"] = (
                *report["model_limitations"],
                {"code": "source_water_derived_preparation_estimate"},
            )
        samples.append({"temperature_c": temperature, **report})
        if report["status"] != "screened":
            continue
        phases = {name: {"saturation_index": si} for name, si in report["all_phase_saturation_indices"].items()}
        for phase, item in phases.items():
            si = item["saturation_index"]
            if si is not None and (phase not in worst or si > worst[phase]["saturation_index"]):
                worst[phase] = {"temperature_c": temperature, "saturation_index": si}
    detected = any(item["saturation_index"] > 1e-7 for item in worst.values())
    full = bool(samples) and all(item["status"] == "screened" and not item.get("model_limitations") for item in samples)
    return {
        "status": "supersaturation_detected" if detected else "sampled_no_supersaturation" if full else "incomplete",
        "coverage": "sampled_points_only",
        "physical_approval": False,
        "temperature_min_c": low,
        "temperature_c": current,
        "temperature_max_c": high,
        "missing": [] if temperatures else ["temperature_c"],
        "material_quality": audit_materials(calculation.used_materials, molar_masses),
        "known_elements_mg_per_l": snapshot["elements_mg_per_l"],
        "fertilizer_elements_mg_per_l": snapshot["fertilizer_elements_mg_per_l"],
        "water_data_status": snapshot["water_data_status"],
        "water_basis": snapshot["water_blend"],
        "samples": samples,
        "worst_checked_by_phase": worst,
    }


def derive_complete_mix_evidence(streams, final_liters):
    """Derive solvent and carbon inventory from delivered stream volumes.

    This is an ideal completely mixed, additive-volume, closed-carbon batch.
    No injection order, local mixing time or pipe geometry is inferred.
    """
    if not streams or any(
        evidence.get("solvent_kg_per_l") is None or evidence.get("inorganic_carbon_mmol_per_l") is None
        for _, _, evidence in streams
    ):
        return {"status": "insufficient_evidence", "missing": ["stream_solvent_mass_or_inorganic_carbon"]}

    def finite_number(value):
        try:
            return isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value)
        except OverflowError:
            return False

    if (
        not finite_number(final_liters)
        or final_liters <= 0
        or len({name for name, _, _ in streams}) != len(streams)
        or any(
            not finite_number(volume)
            or volume <= 0
            or not finite_number(evidence["solvent_kg_per_l"])
            or evidence["solvent_kg_per_l"] <= 0
            or not finite_number(evidence["inorganic_carbon_mmol_per_l"])
            or evidence["inorganic_carbon_mmol_per_l"] < 0
            or (
                evidence.get("residual_charge_eq_per_kg_water") is not None
                and not finite_number(evidence["residual_charge_eq_per_kg_water"])
            )
            for _, volume, evidence in streams
        )
    ):
        return {"status": "inconsistent_stream_inventory", "reason": "invalid_or_duplicate_stream"}

    invalid_arithmetic = {"status": "inconsistent_stream_inventory", "reason": "nonfinite_or_zero_solvent_inventory"}
    try:
        delivered_liters = math.fsum(volume for _, volume, _ in streams)
        if not math.isfinite(delivered_liters):
            return invalid_arithmetic
        if not math.isclose(delivered_liters, final_liters, rel_tol=1e-9, abs_tol=1e-9):
            return {
                "status": "inconsistent_stream_inventory",
                "reason": "stream_volume_balance_failed",
                "delivered_liters": delivered_liters,
                "final_liters": final_liters,
            }
        masses = {name: volume * evidence["solvent_kg_per_l"] for name, volume, evidence in streams}
        if any(not math.isfinite(mass) or mass <= 0 for mass in masses.values()):
            return invalid_arithmetic
        total = math.fsum(masses.values())
        carbon = math.fsum(volume * evidence["inorganic_carbon_mmol_per_l"] for _, volume, evidence in streams)
        derived = {"solvent_kg_per_l": total / final_liters, "inorganic_carbon_mmol_per_l": carbon / final_liters}
        if all(evidence.get("residual_charge_eq_per_kg_water") is not None for _, _, evidence in streams):
            derived["residual_charge_eq_per_kg_water"] = (
                math.fsum(masses[name] * evidence["residual_charge_eq_per_kg_water"] for name, _, evidence in streams)
                / total
            )
        if not all(map(math.isfinite, derived.values())) or derived["solvent_kg_per_l"] <= 0:
            return invalid_arithmetic
    except (OverflowError, ValueError, ZeroDivisionError):
        return invalid_arithmetic
    return {
        "status": "derived",
        "basis": "ideal_complete_mix_closed_carbon_additive_volume",
        "stream_solvent_kg": masses,
        "derived_evidence": derived,
    }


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
