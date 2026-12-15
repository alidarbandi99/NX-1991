"""Canonical validated preparation and injection settings, including legacy migration."""

from __future__ import annotations

import math
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, FiniteFloat, field_validator, model_validator

from .chemistry import ALLOWED_TARGET_KEYS
from .injection_equipment import EquipmentProfile
from .stock_acid import IrrigationAcidAdvice, WaterAcidAdvice
from .water_evidence import WaterValue, validate_water_values

TankId = Literal["A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K", "L"]
Assignment = TankId | Literal["separate"] | None
MaterialName = Annotated[str, Field(min_length=1, max_length=200)]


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


class PumpOperatingPoint(BaseModel):
    """Declared flow range at the calibrated operating pressure, not a pump curve."""

    model_config = ConfigDict(extra="forbid")
    min_flow_l_per_h: FiniteFloat = Field(ge=0)
    max_flow_l_per_h: FiniteFloat = Field(gt=0)
    calibrated_pressure_bar: FiniteFloat = Field(ge=0)
    operating_pressure_bar: FiniteFloat = Field(ge=0)
    available_liters: FiniteFloat | None = Field(default=None, ge=0)

    @model_validator(mode="after")
    def validate_flow_range(self):
        if self.min_flow_l_per_h > self.max_flow_l_per_h:
            raise ValueError("Pump minimum flow exceeds maximum flow")
        return self


class InjectionSettings(BaseModel):
    """Optional delivery planning inputs, never persisted as a recipe modification."""

    model_config = ConfigDict(extra="forbid")
    flow_basis: Literal["carrier", "final"]
    flow_l_per_h: FiniteFloat = Field(gt=0)
    pumps: dict[TankId | Literal["direct"], PumpOperatingPoint] = Field(default_factory=dict, max_length=13)
    simultaneous_max_flow_l_per_h: FiniteFloat | None = Field(default=None, gt=0)
    equipment_profile: EquipmentProfile | None = None


class StockWater(BaseModel):
    model_config = ConfigDict(extra="forbid")
    mg_per_l: dict[str, WaterValue] = Field(default_factory=dict, max_length=256)
    ro_mg_per_l: dict[str, WaterValue] | None = Field(
        default=None, max_length=256, exclude_if=lambda value: value is None
    )
    osmosis_percent: FiniteFloat = Field(default=0, ge=0, le=100)

    @field_validator("mg_per_l", "ro_mg_per_l")
    @classmethod
    def validate_water(cls, values: dict[str, WaterValue] | None) -> dict[str, WaterValue] | None:
        return None if values is None else validate_water_values(values)


class TemperatureRange(BaseModel):
    """User-entered liquid temperatures; no ambient-to-liquid prediction."""

    model_config = ConfigDict(extra="forbid")
    temperature_c: FiniteFloat | None = Field(default=None, exclude_if=lambda value: value is None)
    temperature_min_c: FiniteFloat | None = Field(default=None, exclude_if=lambda value: value is None)
    temperature_max_c: FiniteFloat | None = Field(default=None, exclude_if=lambda value: value is None)
    chemistry_evidence: InventoryChemistryEvidence | None = Field(default=None, exclude_if=lambda value: value is None)

    @model_validator(mode="after")
    def validate_temperature_order(self):
        values = (self.temperature_min_c, self.temperature_c, self.temperature_max_c)
        known = [value for value in values if value is not None]
        if known != sorted(known):
            raise ValueError("Temperature must satisfy minimum <= current <= maximum")
        return self


class PreparedStock(BaseModel):
    """Declared existing stock: canonical product g/L or mL/L, not elemental ppm."""

    model_config = ConfigDict(extra="forbid")
    available_liters: FiniteFloat = Field(ge=0)
    actual_liters: FiniteFloat | None = Field(default=None, ge=0, exclude_if=lambda value: value is None)
    amounts_per_l: dict[MaterialName, Annotated[FiniteFloat, Field(gt=0)]] = Field(min_length=1, max_length=1000)


class StockTank(TemperatureRange):
    role: Literal["fertilizer", "micronutrient", "acid", "organic", "other", "inactive"] = Field(
        default="fertilizer", exclude_if=lambda value: value == "fertilizer"
    )
    prepared: PreparedStock | None = Field(default=None, exclude_if=lambda value: value is None)
    liters: FiniteFloat = Field(default=1, gt=0)
    factor: FiniteFloat = Field(default=100, gt=1)
    injection_flow_l_per_h: FiniteFloat | None = Field(default=None, gt=0, exclude_if=lambda value: value is None)
    preparation_water_mass_kg: FiniteFloat | None = Field(default=None, gt=0, exclude_if=lambda value: value is None)
    preparation_water_liters: FiniteFloat | None = Field(default=None, gt=0, exclude_if=lambda value: value is None)

    @model_validator(mode="after")
    def validate_preparation_water_measurements(self):
        if self.prepared is not None and self.prepared.available_liters > self.liters:
            raise ValueError("Available stock exceeds configured tank volume")
        if self.prepared is not None and self.prepared.actual_liters is not None:
            if self.prepared.actual_liters > self.liters:
                raise ValueError("Actual stock exceeds configured tank volume")
            if self.prepared.available_liters > self.prepared.actual_liters:
                raise ValueError("Available stock exceeds actual stock volume")
        if self.preparation_water_mass_kg is not None and self.preparation_water_liters is not None:
            density = self.preparation_water_mass_kg / self.preparation_water_liters
            # Broad input consistency guard for the mineral-free stock-water assumption.
            # Pure water at 15–40 C is about 0.9922–0.9991 kg/L (OpenStax Chemistry 2e, Appendix E).
            # This 5% band allows ordinary measuring/rounding error; it is not a density model.
            if not 0.95 <= density <= 1.05:
                raise ValueError("Preparation water mass and volume disagree; check kg and L (expected 0.95–1.05 kg/L)")
        return self


class PreparationECMeasurements(BaseModel):
    """Optional operator-entered EC, explicitly referenced to 25 °C."""

    model_config = ConfigDict(extra="forbid")
    preparation_fingerprint: str = Field(pattern=r"^[a-f0-9]{64}$")
    values_mS_cm_at_25: dict[TankId | Literal["final"], Annotated[FiniteFloat, Field(ge=0)]] = Field(
        min_length=1, max_length=13
    )


class StockSettings(BaseModel):
    model_config = ConfigDict(extra="forbid")
    schema_version: Literal[2] = 2
    # Saved UI screening preference only; never authorizes physical execution.
    chemistry_screen_enabled: bool = Field(default=True, exclude_if=lambda value: value)
    temperature_policy: Literal["fixed_25", "research_range"] = Field(
        default="fixed_25", exclude_if=lambda value: value == "fixed_25"
    )
    mode: Literal["direct", "ab", "multi"] | None = Field(default=None, exclude_if=lambda value: value is None)
    final_flow_l_per_h: FiniteFloat | None = Field(default=None, gt=0, exclude_if=lambda value: value is None)
    tanks: dict[TankId, StockTank] = Field(default_factory=lambda: {"A": StockTank(), "B": StockTank()}, max_length=12)
    assignments: dict[MaterialName, Assignment] = Field(default_factory=dict, max_length=1000)
    # Old standalone clients only accept a single tank id per ingredient.
    fractional_allocation: bool = Field(default=False, exclude_if=lambda value: not value)
    # Delivered mass fractions, never fractions of the tank fill volume.
    fractions: dict[MaterialName, dict[TankId, Annotated[FiniteFloat, Field(gt=0, lt=1)]]] = Field(
        default_factory=dict, max_length=1000, exclude_if=lambda value: not value
    )
    chemistry_points: dict[str, StockChemistryPoint] | None = Field(
        default=None, max_length=16, exclude_if=lambda value: value is None
    )
    carrier_temperature: TemperatureRange | None = Field(default=None, exclude_if=lambda value: value is None)
    final_temperature: TemperatureRange | None = Field(default=None, exclude_if=lambda value: value is None)
    irrigation_acid: IrrigationAcidAdvice | None = Field(default=None, exclude_if=lambda value: value is None)
    acid_targets_mg_l: dict[str, Annotated[FiniteFloat, Field(ge=0)]] = Field(
        default_factory=dict, max_length=32, exclude_if=lambda value: not value
    )

    @field_validator("acid_targets_mg_l")
    @classmethod
    def validate_acid_targets(cls, values):
        if set(values) - ALLOWED_TARGET_KEYS:
            raise ValueError("Unknown acid nutrient target")
        return values

    water_acid_advice: dict[TankId | Literal["direct"], WaterAcidAdvice] = Field(
        default_factory=dict, exclude_if=lambda value: not value
    )
    manual_ec_measurements: PreparationECMeasurements | None = Field(
        default=None, exclude_if=lambda value: value is None
    )
    source_water: StockWater | None = None
    material_fingerprints: dict[MaterialName, str] = Field(default_factory=dict, max_length=1000)

    @model_validator(mode="before")
    @classmethod
    def industrial_defaults(cls, data):
        if isinstance(data, dict) and data.get("mode") in ("ab", "multi") and "tanks" not in data:
            return {**data, "tanks": {"A": {"liters": 1000}, "B": {"liters": 1000}}}
        return data

    @model_validator(mode="after")
    def validate_mode(self):
        for name, shares in self.fractions.items():
            if self.mode == "direct" or self.assignments.get(name) is not None:
                raise ValueError("Conflicting fractional stock assignment")
            if len(shares) < 2 or not math.isclose(math.fsum(shares.values()), 1, abs_tol=1e-12, rel_tol=0):
                raise ValueError("Stock fractions must sum to one")
            for key in shares:
                tank = self.tanks.get(key)
                if tank is None or tank.prepared is not None or tank.role != "fertilizer":
                    raise ValueError("Fractions require available fertilizer tanks")
        count = len(self.tanks)
        if self.mode == "ab" and set(self.tanks) != {"A", "B"}:
            raise ValueError("A/B mode requires tanks A and B")
        if self.mode == "multi" and not 2 <= count <= 12:
            raise ValueError("Multi-tank mode requires 2 to 12 tanks")
        if self.mode is None and (count == 0 or not set(self.tanks) <= {"A", "B", "C"}):
            raise ValueError("Saved legacy layouts require tanks A, B or C; use multi-tank mode for other tanks")
        return self

    @field_validator("material_fingerprints")
    @classmethod
    def validate_fingerprints(cls, values: dict[str, str]) -> dict[str, str]:
        for value in values.values():
            if len(value) != 64 or any(char not in "0123456789abcdef" for char in value):
                raise ValueError("Invalid material fingerprint")
        return values


def migrate_stock_settings(value: dict) -> StockSettings:
    """Convert a persisted version-one attachment before normal validation."""
    if not isinstance(value, dict):
        raise ValueError("Stock settings must be an object")
    if value.get("schema_version", 1) != 1:
        return StockSettings.model_validate(value)
    water = StockWater.model_validate(value.get("preparation_water", {}))
    # The legacy migration may discard a preparation-water analysis only if
    # its active, explicitly reported components are zero. Missing RO analysis
    # keeps the historical ideal-RO assumption; a measured RO analysis does not.
    active_sources = []
    if water.osmosis_percent < 100:
        active_sources.append(water.mg_per_l)
    if water.osmosis_percent > 0 and water.ro_mg_per_l is not None:
        active_sources.append(water.ro_mg_per_l)
    if any(value != 0 for source in active_sources for value in source.values()):
        raise ValueError(
            "This saved stock plan uses mineralized or unquantified preparation water. "
            "Keep the original recipe and create a new stock plan using RO/distilled water."
        )
    migrated = dict(value)
    for key in ("preparation_water", "temperature_c", "evidence_revision"):
        migrated.pop(key, None)
    migrated["schema_version"] = 2
    return StockSettings.model_validate(migrated)
