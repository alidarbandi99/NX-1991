"""Industrial review HTTP contracts. No equipment dispatch."""

from __future__ import annotations

from typing import Any, Dict, List
from pydantic import BaseModel, Field, FiniteFloat

from api.response_fields import omit_absent_result
from api.nutrition.payload_v1 import CalculationResponse, MAX_MAPPING_ITEMS, RecipeRequest
from horticalc.industrial.settings_v1 import (
    AcidProduct,
    SupplementalAcidProduct,
    InjectionSettings,
    SessionPreviewSettings,
    SessionTraceSettings,
    StockSettings,
)


class StockPlanRequest(BaseModel):
    recipe: RecipeRequest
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
