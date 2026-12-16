"""Industrial review HTTP contracts. No equipment dispatch."""

from __future__ import annotations

from datetime import datetime
from typing import Any, Dict, List, Literal

from pydantic import BaseModel, Field, FiniteFloat, field_validator

from api.nutrition.payload_v1 import MAX_MAPPING_ITEMS, CalculationResponse, RecipeRequest
from api.response_fields import omit_absent_result
from horticalc.industrial.settings_v1 import (
    AcidProduct,
    InjectionSettings,
    SessionPreviewSettings,
    SessionTraceSettings,
    StockSettings,
    SupplementalAcidProduct,
)


class IndustrialPreparationResultV1(BaseModel):
    schema_version: Literal[1]
    input_fingerprint: str = Field(pattern=r"^[0-9a-f]{64}$")
    reviewed_at: datetime
    execution: Literal[False]


class StockPlanRequest(BaseModel):
    # Omission is reserved for legacy clients. Explicit null and unknown versions fail.
    preparation_version: Literal[1] | None = Field(default=None, exclude_if=lambda value: value is None)
    recipe: RecipeRequest

    @field_validator("preparation_version", mode="before")
    @classmethod
    def validate_version(cls, value):
        if type(value) is not int or value != 1:
            raise ValueError("Unsupported industrial preparation version")
        return value

    settings: StockSettings = Field(default_factory=StockSettings)
    suggest_assignments: bool = False
    assess_chemistry: bool = True
    preview_separation: bool = False
    preview_dilution: bool = False
    injection: InjectionSettings | None = None
    session_preview: SessionPreviewSettings | None = None
    session_trace: SessionTraceSettings | None = None
    acid_receipt_fingerprint: str | None = Field(default=None, pattern=r"^[a-f0-9]{64}$")


class StockSettingsMigrationRequest(BaseModel):
    settings: Dict[str, Any] = Field(max_length=MAX_MAPPING_ITEMS)


class StockPlanResponse(BaseModel):
    preparation_review: IndustrialPreparationResultV1 | None = omit_absent_result()
    liters: FiniteFloat
    mode: str
    delivery: Dict[str, Any]
    ingredients: List[Dict[str, Any]]
    tanks: List[Dict[str, Any]]
    complete: bool
    exportable: bool
    makeup_water_liters: FiniteFloat
    findings: List[Dict[str, Any]]
    settings: StockSettings
    final_solution: CalculationResponse | None
    separation_preview: Dict[str, Any] | None = omit_absent_result()
    dilution_preview: Dict[str, Any] | None = omit_absent_result()
    precipitation_chemistry: Dict[str, Any] | None = omit_absent_result()
    injection_plan: Dict[str, Any] | None = omit_absent_result()
    session_preview: Dict[str, Any] | None = omit_absent_result()
    session_trace: Dict[str, Any] | None = omit_absent_result()


class AcidCatalogueRequest(BaseModel):
    products: list[AcidProduct | SupplementalAcidProduct] = Field(min_length=1, max_length=13)
