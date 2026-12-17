"""Review resolved nutrition inputs without access to the solver or application globals."""

from datetime import datetime, timezone

from fastapi import APIRouter, HTTPException

from api.industrial.payload_v1 import StockPlanRequest, StockPlanResponse
from horticalc.industrial.injection_session import preview_injection_session
from horticalc.industrial.injection_trace import preview_session_trace
from horticalc.industrial.stock_injection import plan_stock_injection
from horticalc.industrial.stock_models import StockWater
from horticalc.industrial.stock_preparation_evidence import verify_prepared_acid_receipt
from horticalc.industrial.stock_solutions import plan_stock_solutions


def plan_preparation_v1(
    recipe,
    water,
    settings,
    materials,
    molar_masses,
    *,
    suggest_assignments,
    assess_chemistry,
    preview_separation,
    preview_dilution,
    acid_receipt_fingerprint,
    injection,
    session_preview,
    session_trace,
) -> dict:
    result = plan_stock_solutions(
        recipe,
        water,
        settings,
        materials,
        molar_masses,
        suggest_assignments=suggest_assignments,
        assess_chemistry=assess_chemistry,
        preview_separation=preview_separation,
        preview_dilution=preview_dilution,
    )
    if acid_receipt_fingerprint is not None:
        result["delivery"]["confirmed_acid_receipt_fingerprint"] = verify_prepared_acid_receipt(
            result, acid_receipt_fingerprint
        )
    if sum(item is not None for item in (injection, session_preview, session_trace)) > 1:
        raise ValueError("Choose manual injection planning, session preview or session trace")
    if injection is not None:
        result["injection_plan"] = plan_stock_injection(result, injection)
    if session_preview is not None:
        result["session_preview"] = preview_injection_session(result, session_preview)
    if session_trace is not None:
        result["session_trace"] = preview_session_trace(result, session_trace)
    return result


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
                injection=payload.injection,
                session_preview=payload.session_preview,
                session_trace=payload.session_trace,
            )
        except (ValueError, OverflowError) as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        return result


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
