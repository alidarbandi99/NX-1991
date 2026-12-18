"""Independent scientific preparation router; never constructs an industrial request."""

from datetime import datetime, timezone

from fastapi import APIRouter, HTTPException

from api.nutrition.preparation_payload_v1 import StockPlanRequest, StockPlanResponse
from horticalc.nutrition.stock_models import StockWater
from horticalc.nutrition.stock_preparation_evidence import review_batch_observations


def create_preparation_router(
    *, ensure_initialized, calculation_inputs, resolved_identity, resolve_settings, materials, molar_masses, plan_preparation
):
    router = APIRouter()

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
