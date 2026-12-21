"""Independent scientific preparation router; never constructs an industrial request."""

from datetime import datetime, timezone

from fastapi import APIRouter, HTTPException

from api.nutrition.preparation_payload_v1 import StockPlanRequest, StockPlanResponse
from pydantic import BaseModel, ConfigDict, Field, FiniteFloat
from horticalc.nutrition.stock_models import StockWater, TemperatureRange
from horticalc.nutrition.stock_acid import IrrigationAcidAdvice, WaterAcidAdvice
from horticalc.nutrition.stock_preparation_evidence import review_batch_observations


class IrrigationEstimate(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    water: StockWater
    liters: FiniteFloat = Field(gt=0)
    measured_ph: FiniteFloat = Field(gt=0, lt=14)
    alkalinity_mg_l_as_caco3: FiniteFloat = Field(ge=0)
    acid: IrrigationAcidAdvice




def create_preparation_router(
    *, ensure_initialized, calculation_inputs, resolved_identity, resolve_settings, materials, molar_masses, plan_preparation
):
    router = APIRouter()

    @router.post("/stock-solutions/plan/irrigation-residual")
    def irrigation_residual(payload: WaterAcidAdvice):
        ensure_initialized()
        if payload.residual_meq_l > payload.alkalinity_meq_l:
            raise HTTPException(status_code=422, detail="stock.invalid")
        try:
            result = payload.estimate(molar_masses(), 1, payload.water_liters)
            return {**result, "status": "estimated", "hardware_command": False,
                    "carrier_liters": payload.water_liters,
                    "estimated_product_liters": result["estimated_product_ml"] / 1000}
        except (ValueError, ArithmeticError, TypeError) as exc:
            raise HTTPException(status_code=422, detail="stock.invalid") from exc

    @router.post("/stock-solutions/plan/irrigation-estimate")
    def irrigation_estimate(payload: IrrigationEstimate):
        ensure_initialized()
        acid = payload.acid
        if (acid.chemical not in {"HNO3", "H2SO4", "H3PO4"} or acid.density_g_ml is None
                or acid.water_temperature_c is None or acid.concentration_wt_percent is None
                or acid.target_ph > payload.measured_ph or not payload.water.mg_per_l):
            raise HTTPException(status_code=422, detail="stock.invalid")
        state = TemperatureRange(chemistry_evidence={
            "measured_ph": payload.measured_ph,
            "alkalinity_mg_l_as_caco3": payload.alkalinity_mg_l_as_caco3,
        })
        try:
            return acid.plan(payload.water, state, materials(), molar_masses(), payload.liters, payload.liters)
        except (ValueError, ArithmeticError) as exc:
            raise HTTPException(status_code=422, detail="stock.invalid") from exc

    def build_stock_plan(payload: StockPlanRequest) -> dict:
        ensure_initialized()
        recipe, water_mg_l, osmosis_percent, ro_mg_per_l = calculation_inputs(payload.recipe)
        try:
            identity = payload.recipe.calculation_identity
            if payload.preparation_version == 1 and identity is None:
                raise HTTPException(status_code=409, detail="stock.stale")
            if identity is not None:
                try:
                    current = resolved_identity(recipe, water_mg_l, osmosis_percent, ro_mg_per_l)
                except (KeyError, ValueError) as exc:
                    raise HTTPException(status_code=409, detail="stock.stale") from exc
                if identity.model_dump() != current:
                    raise HTTPException(status_code=409, detail="stock.stale")
            result = plan_preparation(
                recipe,
                StockWater(mg_per_l=water_mg_l, osmosis_percent=osmosis_percent, ro_mg_per_l=ro_mg_per_l),
                resolve_settings(payload.settings),
                materials(),
                molar_masses(),
                suggest_assignments=payload.suggest_assignments,
                assess_chemistry=payload.assess_chemistry,
                preview_separation=payload.preview_separation,
                preview_dilution=payload.preview_dilution,
                acid_receipt_fingerprint=payload.acid_receipt_fingerprint,
            )
        except (ValueError, OverflowError) as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        return result


    @router.post("/stock-solutions/plan/observations")
    def review_observations(payload: StockPlanRequest, evidence: dict) -> dict:
        if payload.preparation_version != 1:
            raise HTTPException(status_code=409, detail="stock.stale")
        plan = build_stock_plan(payload)
        try:
            return review_batch_observations(plan, evidence)
        except (ValueError, OverflowError) as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc

    @router.post("/stock-solutions/plan", response_model=StockPlanResponse)
    def stock_plan(payload: StockPlanRequest) -> StockPlanResponse:
        result = build_stock_plan(payload)
        if payload.preparation_version == 1:
            result["preparation_review"] = {
                "schema_version": 1,
                "input_fingerprint": payload.recipe.calculation_identity.input_fingerprint,
                "reviewed_at": datetime.now(timezone.utc),
                "execution": False,
            }
        return StockPlanResponse(**result)

    return router, build_stock_plan, stock_plan
