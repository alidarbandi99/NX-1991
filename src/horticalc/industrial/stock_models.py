"""Industrial pump and injection settings; legacy preparation names refer to nutrition."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, FiniteFloat, model_validator

from .injection_equipment import EquipmentProfile, PumpRange, validate_pump_range
from ..nutrition.stock_models import (
    TankId as TankId,
    Assignment as Assignment,
    MaterialName as MaterialName,
    InventoryChemistryEvidence as InventoryChemistryEvidence,
    ChemistryStream as ChemistryStream,
    StockChemistryPoint as StockChemistryPoint,
    StockWater as StockWater,
    TemperatureRange as TemperatureRange,
    PreparedStock as PreparedStock,
    StockTank as StockTank,
    PreparationECMeasurements as PreparationECMeasurements,
    StockSettings as StockSettings,
    migrate_stock_settings as migrate_stock_settings,
    IrrigationAcidAdvice as IrrigationAcidAdvice,
    WaterAcidAdvice as WaterAcidAdvice,
    ALLOWED_TARGET_KEYS as ALLOWED_TARGET_KEYS,
    validate_temperature_order as validate_temperature_order,
    WaterValue as WaterValue,
    validate_water_values as validate_water_values,
)


class PumpOperatingPoint(PumpRange):
    """Declared flow range at the calibrated operating pressure, not a pump curve."""

    operating_pressure_bar: FiniteFloat = Field(ge=0)
    available_liters: FiniteFloat | None = Field(default=None, ge=0)

    @model_validator(mode="after")
    def validate_flow_range(self):
        validate_pump_range(self)
        return self


class InjectionSettings(BaseModel):
    """Optional delivery planning inputs, never persisted as a recipe modification."""

    model_config = ConfigDict(extra="forbid")
    flow_basis: Literal["carrier", "final"]
    flow_l_per_h: FiniteFloat = Field(gt=0)
    pumps: dict[TankId | Literal["direct"], PumpOperatingPoint] = Field(default_factory=dict, max_length=13)
    simultaneous_max_flow_l_per_h: FiniteFloat | None = Field(default=None, gt=0)
    equipment_profile: EquipmentProfile | None = None
