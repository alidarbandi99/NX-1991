"""Nutrition HTTP data contracts; the scientific core remains independent of HTTP."""

from __future__ import annotations

from typing import Annotated, Any, Dict, List, Optional

from pydantic import BaseModel, BeforeValidator, Field, FiniteFloat, StrictBool

from horticalc.industrial.settings_v1 import SessionPreviewSettings
from horticalc.industrial.settings_v1 import SessionTraceSettings
from horticalc.lab_nutrition import LabNutritionContext
from horticalc.tissue.public_v1 import TissueRequest
from horticalc.industrial.settings_v1 import AcidProduct, SupplementalAcidProduct
from horticalc.industrial.settings_v1 import InjectionSettings, StockSettings
from horticalc.water_evidence import WaterValue

MAX_COLLECTION_ITEMS = 1_000
MAX_MAPPING_ITEMS = 256
MAX_NAME_LENGTH = 200
MAX_TEXT_LENGTH = 4_000


def _reject_scientific_bool(value: Any) -> Any:
    if isinstance(value, bool):
        raise ValueError("Scientific input must be numeric, not boolean")
    return value


InputNumber = Annotated[FiniteFloat, BeforeValidator(_reject_scientific_bool)]
InputTarget = Annotated[float, BeforeValidator(_reject_scientific_bool)]
InputWaterValue = Annotated[WaterValue, BeforeValidator(_reject_scientific_bool)]


# Produce a fresh FieldInfo per declaration. Each request keeps its own type and field order.
def _required_name_field() -> Any:
    return Field(max_length=MAX_NAME_LENGTH)


def _optional_mapping() -> Any:
    return Field(default=None, max_length=MAX_MAPPING_ITEMS)


def _optional_name() -> Any:
    return Field(default=None, max_length=MAX_NAME_LENGTH)


def _empty_collection() -> Any:
    return Field(default_factory=list, max_length=MAX_COLLECTION_ITEMS)


def _inventory_uncertainty() -> Any:
    return Field(default=None, max_length=4)


def _batch_liters() -> Any:
    return Field(default=10.0, gt=0)


def _osmosis_percent() -> Any:
    return Field(default=None, ge=0, le=100)


def _empty_mapping() -> Any:
    return Field(default_factory=dict, max_length=MAX_MAPPING_ITEMS)


def _omit_absent_result() -> Any:
    return Field(default=None, exclude_if=lambda value: value is None)


def _source_text() -> Any:
    return Field(default="", max_length=MAX_TEXT_LENGTH)


def _optional_collection() -> Any:
    return Field(default=None, max_length=MAX_COLLECTION_ITEMS)


class FertilizerEntry(BaseModel):
    name: str = _required_name_field()
    grams: InputNumber = Field(ge=0)


class FertilizerPayload(BaseModel):
    name: str = _required_name_field()
    liquid: bool
    weight_factor: float | None = None
    comp: Dict[str, float] | None = _optional_mapping()
    solver_max_dose_per_l: FiniteFloat | None = Field(default=None, ge=0)
    chemistry_identity: Dict[str, Any] | None = Field(default=None, max_length=3)
    family_id: str | None = _optional_name()
    label_source: str | None = Field(default=None, max_length=4000)
    label_percent: Dict[str, InputNumber] | None = _optional_mapping()
    catalogue_id: str | None = _optional_name()


class RecipeRequest(BaseModel):
    ph_adjuster_names: List[str] = _empty_collection()
    inventory_uncertainty: Dict[str, Any] | None = _inventory_uncertainty()
    solution_chemistry: Dict[str, Any] | None = _optional_mapping()
    liters: InputNumber = _batch_liters()
    fertilizers: List[FertilizerEntry] = _empty_collection()
    urea_as_nh4: bool = False
    water_profile_name: Optional[str] = _optional_name()
    water_profile: Optional[str] = _optional_name()
    stock_solution: StockSettings | None = None
    water_mg_l: Optional[Dict[str, InputWaterValue]] = _optional_mapping()
    ro_mg_per_l: Dict[str, InputWaterValue] | None = _optional_mapping()
    osmosis_percent: InputNumber | None = _osmosis_percent()


class CalculationResponse(BaseModel):
    inventory_uncertainty: Dict[str, Any] | None = None
    solution_chemistry: Dict[str, Any] | None = None
    liters: float
    elements_mg_per_l: Dict[str, float]
    oxides_mg_per_l: Dict[str, float]
    ions_mmol_per_l: Dict[str, float]
    ions_meq_per_l: Dict[str, float]
    ion_balance: Dict[str, float | str]
    fertilizer_elements_mg_per_l: Dict[str, float]
    fertilizer_contributions_mg_per_l: Dict[str, Dict[str, float]]
    contribution_balance: Dict[str, Any]
    fertilizer_oxides_mg_per_l: Dict[str, float]
    fertilizer_ions_mmol_per_l: Dict[str, float]
    fertilizer_ions_meq_per_l: Dict[str, float]
    fertilizer_ion_balance: Dict[str, float | str]
    ec_fertilizer: Dict[str, Any]
    water_elements_mg_per_l: Dict[str, float]
    water_data_status: Dict[str, str]
    water_evidence: Dict[str, Any]
    water_calculation_provisional: bool
    water_elements_verified_mg_per_l: Dict[str, float | None]
    final_elements_verified_mg_per_l: Dict[str, float | None]
    water_oxides_mg_per_l: Dict[str, float]
    water_ions_mmol_per_l: Dict[str, float]
    water_ions_meq_per_l: Dict[str, float]
    water_ion_balance: Dict[str, float | str]
    ec: Dict[str, Any]
    ec_water: Dict[str, Any]
    npk_metrics: Dict[str, Any]
    sluijsmann: Dict[str, Any]
    water_blend: Dict[str, Any]
    osmosis_percent: float


class SolveRequest(BaseModel):
    tissue_wue: TissueRequest | None = None
    lab_context: LabNutritionContext | None = None
    stock_settings: StockSettings | None = None
    ph_adjuster_names: List[str] = _empty_collection()
    inventory_uncertainty: Dict[str, Any] | None = _inventory_uncertainty()
    evaluate_remedies: bool = False
    balance_farmer_draft: bool = False
    auto_stock_acid: bool = False
    advisory_nutrient_bounds: bool = False
    solution_chemistry: Dict[str, Any] | None = _optional_mapping()
    fertilizer_stock_kg: Dict[str, InputNumber] | None = _optional_mapping()
    fertilizer_prices_per_kg: Dict[str, InputNumber] | None = _optional_mapping()
    targets: Dict[str, InputTarget] = _empty_mapping()
    nutrient_bounds_mg_per_l: Dict[str, Dict[str, Any]] | None = _optional_mapping()
    liters: InputNumber = _batch_liters()
    water_profile: Optional[Dict[str, Any]] = _optional_mapping()
    fertilizers_allowed: List[str] = _empty_collection()
    fixed_grams: Dict[str, InputNumber] = _empty_mapping()
    urea_as_nh4: bool = False
    solver_config: Dict[str, Any] = _empty_mapping()


class RecommendationRequest(SolveRequest):
    pass


class SolveFertilizerEntry(BaseModel):
    name: str = _required_name_field()
    grams: float


class SolveResponse(BaseModel):
    liters: float
    solver_model: str
    fertilizers: List[SolveFertilizerEntry]
    objective_elements: List[str]
    ignored_elements: List[str]
    target_priorities: Dict[str, Dict[str, int]]
    priority_stages: List[Dict[str, int | float]]
    targets_mg_per_l: Dict[str, float]
    achieved_elements_mg_per_l: Dict[str, float]
    errors_mg_per_l: Dict[str, float]
    errors_percent: Dict[str, float]
    nutrient_diagnostics: Dict[str, Any]
    delivery_plan: Dict[str, Any] | None = _omit_absent_result()
    delivery_error: str | None = _omit_absent_result()
    delivery_checks: Dict[str, Any] | None = _omit_absent_result()
    stock_acid_fixed_doses: Dict[str, float] | None = _omit_absent_result()


class WaterProfilePayload(BaseModel):
    name: str = _required_name_field()
    source: Optional[str] = _source_text()
    mg_per_l: Dict[str, InputWaterValue] = _empty_mapping()
    ro_mg_per_l: Dict[str, InputWaterValue] | None = _optional_mapping()
    osmosis_percent: InputNumber | None = Field(default=0, ge=0, le=100)


class NutrientSolutionPayload(BaseModel):
    name: str = _required_name_field()
    source: Optional[str] = _source_text()
    targets_mg_per_l: Dict[str, InputTarget] = _empty_mapping()
    liters: Optional[InputNumber] = Field(default=None, gt=0)
    water_profile: Optional[str] = _optional_name()
    water_mg_l: Dict[str, InputWaterValue] | None = _optional_mapping()
    ro_mg_per_l: Dict[str, InputWaterValue] | None = _optional_mapping()
    osmosis_percent: Optional[InputNumber] = _osmosis_percent()
    fertilizers_allowed: Optional[List[str]] = _optional_collection()
    fixed_grams: Optional[Dict[str, InputNumber]] = _optional_mapping()
    ph_adjuster_names: Optional[List[str]] = _optional_collection()
    urea_as_nh4: Optional[bool] = None
    solver_config: Optional[Dict[str, Any]] = _optional_mapping()
    nutrient_bounds_mg_per_l: Dict[str, Dict[str, Any]] | None = _optional_mapping()
    inventory_uncertainty: Dict[str, Any] | None = _inventory_uncertainty()
    solution_chemistry: Dict[str, Any] | None = _optional_mapping()
    fertilizer_stock_kg: Dict[str, InputNumber] | None = _optional_mapping()
    fertilizer_prices_per_kg: Dict[str, InputNumber] | None = _optional_mapping()
    stock_solution: StockSettings | None = None
    advisory_nutrient_bounds: StrictBool | None = None
    overwrite: bool = False


class RecipePayload(BaseModel):
    ph_adjuster_names: List[str] = _empty_collection()
    name: str = _required_name_field()
    liters: InputNumber = _batch_liters()
    fertilizers: List[FertilizerEntry] = _empty_collection()
    fertilizers_allowed: List[str] = _empty_collection()
    urea_as_nh4: bool = False
    water_profile: Optional[str] = _optional_name()
    water_mg_l: Optional[Dict[str, InputWaterValue]] = _optional_mapping()
    ro_mg_per_l: Dict[str, InputWaterValue] | None = _optional_mapping()
    osmosis_percent: InputNumber | None = _osmosis_percent()
    solver_config: Dict[str, Any] = _empty_mapping()
    stock_solution: StockSettings | None = None
    inventory_uncertainty: Dict[str, Any] | None = _inventory_uncertainty()
    solution_chemistry: Dict[str, Any] | None = _optional_mapping()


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
    separation_preview: Dict[str, Any] | None = _omit_absent_result()
    dilution_preview: Dict[str, Any] | None = _omit_absent_result()
    precipitation_chemistry: Dict[str, Any] | None = _omit_absent_result()
    injection_plan: Dict[str, Any] | None = _omit_absent_result()
    session_preview: Dict[str, Any] | None = _omit_absent_result()
    session_trace: Dict[str, Any] | None = _omit_absent_result()


class SolverHistoryPinPayload(BaseModel):
    pinned: bool


class SolverAcceptancePayload(BaseModel):
    fingerprint: str = Field(pattern=r"^[0-9a-f]{64}$")
    reason: str = Field(min_length=1, max_length=MAX_TEXT_LENGTH)


class AcidCatalogueRequest(BaseModel):
    products: list[AcidProduct | SupplementalAcidProduct] = Field(min_length=1, max_length=13)
