"""Acid product identity and water-treatment chemistry shared by all delivery modes."""

from __future__ import annotations

import math
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, FiniteFloat, model_validator

from .core import compute_solution
from .data_io import Fertilizer
from .material_quality import new_custom_catalogue_id, validate_assay_mass
from .measured_water import shrink_bracket
from .solution_chemistry import source_water_chemistry
from .solution_equilibrium import DeliveryError, solve
from .solution_temperature import temperature_supported


class AcidProduct(BaseModel):
    """Declared water pretreatment at an explicit residual alkalinity endpoint."""

    model_config = ConfigDict(extra="forbid")
    chemical: Literal["HNO3", "H2SO4", "H3PO4"]
    concentration_wt_percent: FiniteFloat = Field(gt=0, le=100)
    density_g_ml: FiniteFloat = Field(gt=0)

    def assay(self, mm):
        form, ion, mass = {
            "HNO3": ("NO3", "N", 63.012),
            "H2SO4": ("SO4", "SO4", 98.079),
            "H3PO4": ("P2O5", "P2O5", 2 * 97.994),
        }[self.chemical]
        return {form: self.concentration_wt_percent / 100 * mm[ion] / mass}

    @property
    def family_id(self):
        return {"HNO3": "nitric_acid", "H2SO4": "sulfuric_acid", "H3PO4": "phosphoric_acid"}[self.chemical]

    def matching_product(self, fertilizers, mm):
        ((form, expected),) = self.assay(mm).items()
        for product in fertilizers.values():
            if (
                (
                    product.catalogue_id in {"fert-0026", "fert-0027", "fert-0028", "fert-0029"}
                    or (product.family_id == self.family_id and product.solver_max_dose_per_l == 0)
                )
                and product.liquid
                and self.density_g_ml is not None
                and math.isclose(product.weight_factor, self.density_g_ml, rel_tol=1e-6)
                and math.isclose(product.comp.get(form, 0), expected, rel_tol=1e-4)
                and not any(value for key, value in product.comp.items() if key != form)
            ):
                return product.name
        return None

    def catalogue_material(self, mm):
        """Nominal declared aqueous acid assay, not independent chemical identity evidence."""
        if self.density_g_ml is None:
            raise ValueError("Product density is required for a liquid catalogue entry")
        comp = self.assay(mm)
        validate_assay_mass(comp, mm)
        return Fertilizer(
            name=f"{self.chemical} {self.concentration_wt_percent!r}% ({self.density_g_ml!r} g/mL)",
            liquid=True,
            weight_factor=self.density_g_ml,
            comp=comp,
            solver_max_dose_per_l=0,
            family_id=self.family_id,
            label_source="User-declared acid identity, mass concentration and liquid density; nominal assay",
            catalogue_id=new_custom_catalogue_id(),
        )

    def product_report(self, mm, moles, delivered_fraction, final_liters):
        element, molar_mass = {"HNO3": ("N", 63.012), "H2SO4": ("S", 98.079), "H3PO4": ("P", 97.994)}[self.chemical]
        active_g = moles * molar_mass
        product_g = active_g / (self.concentration_wt_percent / 100)
        product_ml = product_g / self.density_g_ml if self.density_g_ml is not None else None
        if not math.isfinite(product_g) or (product_ml is not None and not math.isfinite(product_ml)):
            raise DeliveryError("acid_product_out_of_numeric_range", "Acid product amount is outside numeric range")
        return {
            "chemical": self.chemical,
            "product_declaration": {
                "chemical": self.chemical,
                "concentration_wt_percent": self.concentration_wt_percent,
                "density_g_ml": self.density_g_ml,
            },
            "estimated_product_g": product_g,
            "estimated_product_ml": product_ml,
            "delivered_product_ml": product_ml * delivered_fraction if product_ml is not None else None,
            "element": element,
            "estimated_final_mg_l": moles * mm[element] * 1000 * delivered_fraction / final_liters,
        }


class WaterAcidAdvice(AcidProduct):
    water_liters: FiniteFloat = Field(gt=0)
    alkalinity_meq_l: FiniteFloat = Field(ge=0)
    residual_meq_l: FiniteFloat = Field(ge=0)

    def estimate(self, mm, delivered_fraction, final_liters):
        equivalents = 2 if self.chemical == "H2SO4" else 1
        moles = max(0, self.alkalinity_meq_l - self.residual_meq_l) * self.water_liters / (1000 * equivalents)
        return {
            **self.product_report(mm, moles, delivered_fraction, final_liters),
            "basis": "water_pretreatment_residual_alkalinity",
        }


class SupplementalAcidProduct(BaseModel):
    """Nominal product for manual fixed-dose accounting, not an ionic identity certificate."""

    model_config = ConfigDict(extra="forbid")
    chemical: Literal["C6H8O7", "urea_sulfuric"]
    concentration_wt_percent: FiniteFloat | None = Field(default=None, gt=0, le=100)
    citric_form: Literal["anhydrous", "monohydrate", "solution"] | None = None
    density_g_ml: FiniteFloat | None = Field(default=None, gt=0)
    nitrogen_wt_percent: FiniteFloat | None = Field(default=None, gt=0, le=100)
    sulfur_wt_percent: FiniteFloat | None = Field(default=None, gt=0, le=100)

    @property
    def liquid(self):
        return self.chemical == "urea_sulfuric" or self.citric_form == "solution"

    @model_validator(mode="after")
    def validate_product(self):
        if self.chemical == "C6H8O7":
            if self.citric_form is None or self.concentration_wt_percent is None:
                raise ValueError("Citric product form and mass percentage required")
            if self.nitrogen_wt_percent is not None or self.sulfur_wt_percent is not None:
                raise ValueError("Citric acid does not declare nitrogen or sulfur")
        else:
            if self.nitrogen_wt_percent is None or self.sulfur_wt_percent is None:
                raise ValueError("Urea-sulfuric nitrogen and sulfur mass percentages required")
            if self.nitrogen_wt_percent / 100 * 60.056 / 28.014 + self.sulfur_wt_percent / 100 * 98.079 / 32.06 > 1:
                raise ValueError("Urea nitrogen and sulfuric sulfur exceed product mass")
        if self.liquid != (self.density_g_ml is not None):
            raise ValueError("Liquid products require density; solids use mass")
        return self

    @property
    def family_id(self):
        return "citric_acid" if self.chemical == "C6H8O7" else "urea_sulfuric"

    def material_name(self):
        if self.chemical == "C6H8O7":
            name = f"C6H8O7 {self.citric_form} {self.concentration_wt_percent!r}%"
        else:
            name = f"Urea-sulfuric N {self.nitrogen_wt_percent!r}% S {self.sulfur_wt_percent!r}%"
        return f"{name} ({self.density_g_ml!r} g/mL)" if self.liquid else name

    def assay(self, mm):
        if self.chemical == "C6H8O7":
            return {"NO3": 0.0, "NH4": 0.0, "UREA": 0.0, "P2O5": 0.0, "SO4": 0.0}
        return {"UREA": self.nitrogen_wt_percent / 100, "SO4": self.sulfur_wt_percent / 100 * mm["SO4"] / mm["S"]}

    def matching_product(self, fertilizers, mm):
        name = self.material_name()
        material = fertilizers.get(name)
        if material is None:
            return None
        expected = {key: value for key, value in self.assay(mm).items() if value}
        actual = {key: value for key, value in material.comp.items() if value}
        if (
            material.family_id == self.family_id
            and material.solver_max_dose_per_l == 0
            and material.liquid == self.liquid
            and math.isclose(material.weight_factor, self.density_g_ml or 1, rel_tol=1e-8)
            and actual.keys() == expected.keys()
            and all(math.isclose(actual[key], value, rel_tol=1e-8) for key, value in expected.items())
        ):
            return name
        return None

    def catalogue_material(self, mm):
        comp = self.assay(mm)
        validate_assay_mass(comp, mm)
        return Fertilizer(
            name=self.material_name(),
            liquid=self.liquid,
            weight_factor=self.density_g_ml or 1,
            comp=comp,
            solver_max_dose_per_l=0,
            family_id=self.family_id,
            label_source="User-confirmed nominal acid product; full ionic identity and compatibility not certified",
            catalogue_id=new_custom_catalogue_id(),
        )


class UreaSulfuricEndpoint(BaseModel):
    """Declared product-specific endpoint dose for the same source water and target."""

    model_config = ConfigDict(extra="forbid")
    product_g_per_l_water: FiniteFloat = Field(ge=0)
    nitrogen_wt_percent: FiniteFloat = Field(gt=0, le=100)
    sulfur_wt_percent: FiniteFloat = Field(gt=0, le=100)
    inlet_ph: FiniteFloat = Field(ge=0, le=14)
    target_ph: FiniteFloat = Field(gt=0, lt=14)
    temperature_c: FiniteFloat
    alkalinity_mg_l_as_caco3: FiniteFloat = Field(ge=0)

    @model_validator(mode="after")
    def validate_assay(self):
        if self.nitrogen_wt_percent / 100 * 60.056 / 28.014 + self.sulfur_wt_percent / 100 * 98.079 / 32.06 > 1:
            raise ValueError("Urea nitrogen and sulfuric sulfur exceed product mass")
        if self.target_ph > self.inlet_ph:
            raise ValueError("Acid endpoint cannot raise pH")
        return self


class IrrigationAcidAdvice(AcidProduct):
    chemical: Literal["HNO3", "H2SO4", "H3PO4", "C6H8O7", "urea_sulfuric"]
    concentration_wt_percent: FiniteFloat | None = Field(
        default=None, gt=0, le=100, exclude_if=lambda value: value is None
    )
    citric_form: Literal["anhydrous", "monohydrate", "solution"] | None = Field(
        default=None, exclude_if=lambda value: value is None
    )
    urea_sulfuric_endpoint: UreaSulfuricEndpoint | None = Field(default=None, exclude_if=lambda value: value is None)
    density_g_ml: FiniteFloat | None = Field(default=None, gt=0, exclude_if=lambda value: value is None)
    target_ph: FiniteFloat = Field(gt=0, lt=14)
    water_temperature_c: FiniteFloat | None = Field(default=None, exclude_if=lambda value: value is None)
    water_temperature_source: Literal["approximate", "measured"] | None = Field(
        default=None, exclude_if=lambda value: value is None
    )

    @model_validator(mode="after")
    def validate_temperature_source(self):
        if self.water_temperature_source is not None and self.water_temperature_c is None:
            raise ValueError("Temperature source requires a declared water temperature")
        if self.chemical != "urea_sulfuric" and self.concentration_wt_percent is None:
            raise ValueError("Acid mass percentage is required")
        if self.chemical == "C6H8O7" and self.citric_form is None:
            raise ValueError("Citric product form is required")
        if self.chemical == "C6H8O7" and self.citric_form != "solution" and self.density_g_ml is not None:
            raise ValueError("Solid citric acid is measured by mass, not liquid volume")
        return self

    def supplemental_product(self):
        if self.chemical == "C6H8O7":
            if self.citric_form == "solution" and self.density_g_ml is None:
                return None
            return SupplementalAcidProduct(
                chemical=self.chemical,
                citric_form=self.citric_form,
                concentration_wt_percent=self.concentration_wt_percent,
                density_g_ml=self.density_g_ml,
            )
        if self.chemical == "urea_sulfuric" and self.urea_sulfuric_endpoint and self.density_g_ml is not None:
            return SupplementalAcidProduct(
                chemical=self.chemical,
                density_g_ml=self.density_g_ml,
                nitrogen_wt_percent=self.urea_sulfuric_endpoint.nitrogen_wt_percent,
                sulfur_wt_percent=self.urea_sulfuric_endpoint.sulfur_wt_percent,
            )
        return None

    def matching_product(self, fertilizers, mm):
        if self.chemical in {"C6H8O7", "urea_sulfuric"}:
            product = self.supplemental_product()
            return product.matching_product(fertilizers, mm) if product else None
        return super().matching_product(fertilizers, mm)

    def transfer_report(self, product_g, product_ml, fraction=1):
        product = self.supplemental_product()
        if product is None:
            return {"delivered_product_ml": None, "transfer_available": False}
        amount = product_ml if product.liquid else product_g
        return {
            "product_declaration": product.model_dump(exclude_none=True),
            "delivered_product_ml": amount * fraction if product.liquid else None,
            "delivered_recipe_amount": amount * fraction,
            "delivered_recipe_unit": "mL" if product.liquid else "g",
            "transfer_available": True,
        }

    def product_report(self, mm, moles, delivered_fraction, final_liters):
        if self.chemical != "C6H8O7":
            return super().product_report(mm, moles, delivered_fraction, final_liters)
        formula_mass = 210.139 if self.citric_form == "monohydrate" else 192.124
        product_g = moles * formula_mass / (self.concentration_wt_percent / 100)
        product_ml = product_g / self.density_g_ml if self.density_g_ml is not None else None
        if not math.isfinite(product_g) or (product_ml is not None and not math.isfinite(product_ml)):
            raise DeliveryError("acid_product_out_of_numeric_range", "Acid product amount is outside numeric range")
        return {
            "chemical": self.chemical,
            "citric_form": self.citric_form,
            "estimated_product_g": product_g,
            "estimated_product_ml": product_ml,
            **self.transfer_report(product_g, product_ml, delivered_fraction),
            "element": "C",
            "estimated_final_mg_l": moles * 6 * mm["C"] * 1000 * delivered_fraction / final_liters,
            "nutrient_additions_mg_l": {"N_total": 0.0, "P": 0.0, "S": 0.0},
        }

    def _urea_endpoint_dose(self, source, temperature, mm):
        endpoint = self.urea_sulfuric_endpoint
        if endpoint is None:
            raise DeliveryError("urea_sulfuric_endpoint_required", "Product-specific acid endpoint data required")
        if self.target_ph == source["measured_ph"]:
            return 0.0
        alk = source.get("alkalinity_eq_per_kg_water")
        if (
            source.get("alkalinity_basis") != "total_alkalinity"
            or alk is None
            or not math.isclose(
                alk * source["derived_evidence"]["solvent_kg_per_l"] * 500 * mm["CaCO3"],
                endpoint.alkalinity_mg_l_as_caco3,
                rel_tol=1e-4,
                abs_tol=0.01,
            )
            or not math.isclose(endpoint.inlet_ph, source["measured_ph"], abs_tol=1e-6)
            or not math.isclose(endpoint.target_ph, self.target_ph, abs_tol=1e-6)
            or not math.isclose(endpoint.temperature_c, temperature, abs_tol=1e-6)
            or endpoint.product_g_per_l_water <= 0
        ):
            raise DeliveryError("urea_sulfuric_endpoint_mismatch", "Endpoint evidence does not match source and target")
        return endpoint.product_g_per_l_water

    def _urea_report(self, source, temperature, carrier_liters, final_liters, carrier_pool_liters, mm):
        dose = self._urea_endpoint_dose(source, temperature, mm)
        treated = carrier_liters
        if carrier_pool_liters is not None and self.density_g_ml is not None:
            treated = carrier_pool_liters / (1 + dose / self.density_g_ml / 1000)
        product_g = dose * treated
        product_ml = product_g / self.density_g_ml if self.density_g_ml is not None else None
        if not math.isfinite(product_g) or (product_ml is not None and not math.isfinite(product_ml)):
            raise DeliveryError("acid_product_out_of_numeric_range", "Acid product amount is outside numeric range")
        endpoint = self.urea_sulfuric_endpoint
        n = product_g * endpoint.nitrogen_wt_percent * 10 / final_liters
        sulfur = product_g * endpoint.sulfur_wt_percent * 10 / final_liters
        return treated, {
            "chemical": self.chemical,
            "estimated_product_g": product_g,
            "estimated_product_ml": product_ml,
            **self.transfer_report(product_g, product_ml),
            "element": "N",
            "estimated_final_mg_l": n,
            "nutrient_additions_mg_l": {"N_UREA": n, "N_total": n, "S": sulfur},
        }

    def plan(
        self,
        water,
        state,
        fertilizers,
        mm,
        carrier_liters,
        final_liters,
        *,
        nutrient_targets=None,
        final=None,
        carrier_pool_liters=None,
        temperature_policy="research_range",
    ):
        evidence = state.chemistry_evidence.model_dump() if state and state.chemistry_evidence else {}
        declared_temperature = self.water_temperature_c
        temperature_source = self.water_temperature_source or "approximate"
        if declared_temperature is None:
            declared_temperature = state.temperature_c if state and temperature_policy != "fixed_25" else None
            temperature_source = "carrier_declared" if declared_temperature is not None else "reference"
        temperature = 25.0 if declared_temperature is None else declared_temperature
        report = {
            "basis": (
                "carrier_water_before_fertilizers_closed_at_25c"
                if temperature == 25
                else "carrier_water_before_fertilizers_closed_temperature_estimate"
            )
            if self.chemical != "urea_sulfuric"
            else "product_specific_water_endpoint_before_fertilizers",
            "model_temperature_c": temperature,
            "temperature_assumed": declared_temperature is None,
            "temperature_source": temperature_source,
            "chemical": self.chemical,
            "carrier_liters": carrier_liters,
            "final_liters": final_liters,
            "target_ph": self.target_ph,
            "measured_inlet_ph": evidence.get("measured_ph"),
            "hardware_command": False,
        }
        if not temperature_supported(temperature):
            return {**report, "status": "unavailable", "reason": "temperature_out_of_model_range"}
        calc = compute_solution(
            {"liters": carrier_liters, "fertilizers": []},
            fertilizers,
            mm,
            water.mg_per_l,
            osmosis_percent=water.osmosis_percent,
            ro_water_mg_l=water.ro_mg_per_l,
        )
        source = source_water_chemistry(
            calc, mm, evidence, temperature_c=temperature, allow_bicarbonate_approximation=True
        )
        if source.get("status") != "calculated":
            return {
                **report,
                "status": "unavailable",
                "reason": source.get("reason") or source.get("missing") or source["status"],
            }
        if self.target_ph > source["measured_ph"]:
            return {**report, "status": "unavailable", "reason": "acid_cannot_raise_ph"}
        solvent_per_liter = source["derived_evidence"]["solvent_kg_per_l"]
        treated_liters = carrier_liters
        try:
            if self.chemical == "urea_sulfuric":
                treated_liters, product = self._urea_report(
                    source, temperature, carrier_liters, final_liters, carrier_pool_liters, mm
                )
                solvent_mass = treated_liters * solvent_per_liter
                moles = 0.0  # Endpoint dose is expressed as product mass, not inferred acid moles.
            else:
                molal = self.acid_molal(source, temperature, self.chemical)
                if carrier_pool_liters is not None and self.density_g_ml is not None:
                    unit_dose = self.product_report(mm, molal * solvent_per_liter, 1, 1)["estimated_product_ml"]
                    treated_liters = carrier_pool_liters / (1 + unit_dose / 1000)
                solvent_mass = treated_liters * solvent_per_liter
                moles = molal * solvent_mass
                product = self.product_report(mm, moles, 1, final_liters)
        except DeliveryError as exc:
            return {**report, "status": "unavailable", "reason": exc.code}
        except (OverflowError, ZeroDivisionError):
            return {**report, "status": "unavailable", "reason": "acid_product_out_of_numeric_range"}
        report = {
            **report,
            **product,
            "status": "estimated",
            "estimated_product_liters": (
                product["estimated_product_ml"] / 1000 if product["estimated_product_ml"] is not None else None
            ),
            "estimated_treated_water_liters": treated_liters,
            "volume_basis": (
                "solid_displacement_not_modelled"
                if self.chemical == "C6H8O7" and self.citric_form != "solution"
                else "additive_volume_estimate"
            ),
            "acid_demand_basis": "product_specific_endpoint" if self.chemical == "urea_sulfuric" else "equilibrium",
            "alkalinity_basis": source["alkalinity_basis"],
            "water_alkalinity_mg_l_as_caco3": (
                source["alkalinity_eq_per_kg_water"] * solvent_per_liter * 500 * mm["CaCO3"]
                if source["alkalinity_eq_per_kg_water"] is not None
                else None
            ),
            "density_g_ml": self.density_g_ml,
            "matched_solver_product": self.matching_product(fertilizers, mm),
            "unknown_water_components": source["unknown_water_components"],
        }
        if nutrient_targets and final is not None:
            report["nutrient_comparison"] = self.compare_nutrients(
                source,
                temperature,
                solvent_mass,
                final_liters,
                mm,
                nutrient_targets,
                final,
                moles,
                water_scale=treated_liters / carrier_liters,
            )
        return report

    def acid_molal(self, source, temperature, chemical):
        """Use one equilibrium calculation for selected and alternative acid chemistry."""
        if self.target_ph == source["measured_ph"]:
            return 0.0
        basis = {"HNO3": "NO3-", "H2SO4": "SO4-2", "H3PO4": "PO4-3", "C6H8O7": "Citrate-3"}[chemical]
        totals = source["model_totals_mol_per_kg_water"]

        def gap(molal):
            amended = {**totals, basis: totals.get(basis, 0) + molal}
            return (
                source["residual_charge_eq"] - solve(amended, self.target_ph, temperature_c=temperature).charge_balance
            )

        lo, hi = 0.0, 1e-6
        low_gap = gap(lo)
        if low_gap > 0:
            raise DeliveryError("inconsistent_charge", "Initial water inventory requires review")
        while (high_gap := gap(hi)) < 0:
            hi *= 2
            if hi > 0.1:
                raise DeliveryError("outside_model_domain", "Acid demand exceeds the dilute model")
        lo, hi = shrink_bracket(gap, lo, low_gap, hi, high_gap, width=1e-12)
        return (lo + hi) / 2

    def compare_nutrients(
        self, source, temperature, solvent_mass, final_liters, mm, targets, final, selected_moles, *, water_scale=1.0
    ):
        """Compare nutrient budgets for the same treated water mass before fertilizer re-optimization."""
        rows = []

        def nutrient_rows(additions):
            nutrients = {}
            for key, addition in additions.items():
                target = targets.get(key)
                water = final["water_elements_mg_per_l"].get(key, 0.0) * water_scale
                known = final["water_elements_verified_mg_per_l"].get(key) is not None
                total = water + addition
                excess = None if target is None else max(0.0, total - target)
                nutrients[key] = {
                    "target_mg_per_l": target,
                    "water_known_mg_per_l": water,
                    "water_complete": known,
                    "acid_mg_per_l": addition,
                    "water_plus_acid_known_mg_per_l": total,
                    "excess_mg_per_l": excess if known or excess else None,
                    "remaining_need_mg_per_l": max(0.0, target - total) if known and target is not None else None,
                }
            return nutrients

        def status(nutrients, *, review=False):
            exceeds = any(
                (row["excess_mg_per_l"] or 0) > 1e-9 * max(1.0, row["target_mg_per_l"] or 0)
                for row in nutrients.values()
            )
            declared = [row for row in nutrients.values() if row["target_mg_per_l"] is not None]
            complete = bool(declared) and all(row["water_complete"] for row in declared)
            return "excess" if exceeds else "within_targets" if complete and not review else "needs_review"

        for chemical, element, keys, mass in (
            ("HNO3", "N", ("N_NO3", "N_total"), 63.012),
            ("H2SO4", "S", ("S",), 98.079),
            ("H3PO4", "P", ("P",), 97.994),
        ):
            try:
                moles = (
                    selected_moles
                    if chemical == self.chemical
                    else self.acid_molal(source, temperature, chemical) * solvent_mass
                )
            except DeliveryError as exc:
                rows.append({"chemical": chemical, "status": "unavailable", "reason": exc.code})
                continue
            addition = moles * mm[element] * 1000 / final_liters
            nutrients = nutrient_rows(dict.fromkeys(keys, addition))
            rows.append(
                {
                    "chemical": chemical,
                    "status": status(nutrients),
                    "nutrients": nutrients,
                    "pure_acid_g": moles * mass,
                }
            )
        # Citrate adds no N/P/S, but its ligand and compatibility still require review.
        try:
            citrate_moles = (
                selected_moles
                if self.chemical == "C6H8O7"
                else self.acid_molal(source, temperature, "C6H8O7") * solvent_mass
            )
            nutrients = nutrient_rows(dict.fromkeys(("N_NO3", "N_total", "N_UREA", "P", "S"), 0.0))
            rows.append(
                {
                    "chemical": "C6H8O7",
                    "status": status(nutrients, review=True),
                    "nutrients": nutrients,
                    "pure_anhydrous_g": citrate_moles * 192.124,
                    "organic_carbon_mg_per_l": citrate_moles * 6 * mm["C"] * 1000 / final_liters,
                    "reason": "organic_ligand_compatibility_review",
                }
            )
        except DeliveryError as exc:
            rows.append({"chemical": "C6H8O7", "status": "unavailable", "reason": exc.code})
        try:
            dose = self._urea_endpoint_dose(source, temperature, mm)
            endpoint = self.urea_sulfuric_endpoint
            product_g = dose * solvent_mass / source["derived_evidence"]["solvent_kg_per_l"]
            additions = {
                "N_UREA": product_g * endpoint.nitrogen_wt_percent * 10 / final_liters,
                "N_total": product_g * endpoint.nitrogen_wt_percent * 10 / final_liters,
                "S": product_g * endpoint.sulfur_wt_percent * 10 / final_liters,
            }
            nutrients = nutrient_rows(additions)
            rows.append(
                {
                    "chemical": "urea_sulfuric",
                    "status": status(nutrients, review=True),
                    "nutrients": nutrients,
                    "estimated_product_g": product_g,
                    "reason": "product_specific_endpoint",
                }
            )
        except DeliveryError as exc:
            rows.append({"chemical": "urea_sulfuric", "status": "unavailable", "reason": exc.code})
        return {
            "basis": "known_water_plus_acid_before_fertilizer_reoptimization",
            "comparison_water_liters": solvent_mass / source["derived_evidence"]["solvent_kg_per_l"],
            "water_budget": nutrient_rows(dict.fromkeys(sorted(targets), 0.0)),
            "candidates": rows,
            "preferred_candidates": [row["chemical"] for row in rows if row["status"] == "within_targets"],
        }
