"""Independent climate HTTP adapter for offline and measured climate tools."""

from datetime import date
from typing import Annotated

from fastapi import APIRouter, HTTPException, Query

from api.climate.cloud import router as cloud_router
from api.science_payload import SciencePayload
from horticalc.paths import user_dir
from horticalc.science_reference.climate_core.climate_monitor import analyze_climate_timeseries, climate_capabilities
from horticalc.science_reference.climate_core.dynamics import ClimateScenario, VentilationPlan, simulate, vent_plan
from horticalc.science_reference.climate_core.engineering import GreenhouseBalance, greenhouse_balance
from horticalc.science_reference.climate_core.journal import JournalConflict, load_day, save_reading
from horticalc.science_reference.climate_core.light_planning import LightPlan, calculate_light, light_capabilities
from horticalc.science_reference.climate_core.manual_entry import ManualClimateReading, analyze_manual
from horticalc.science_reference.climate_core.reference_bank import reference_bank
from horticalc.science_reference.climate_core.thermal_screen import ThermalScreen, thermal_screen

router = APIRouter()


@router.post("/climate/manual-reading")
def climate_manual(payload: ManualClimateReading) -> dict:
    return analyze_manual(payload)


@router.post("/climate/journal")
def climate_journal_save(payload: ManualClimateReading) -> dict:
    try:
        result = analyze_manual(payload)
        inserted = save_reading(user_dir(), payload)
    except JournalConflict as exc:
        raise HTTPException(409, detail=str(exc)) from exc
    except (OSError, ValueError) as exc:
        raise HTTPException(503, detail="Climate journal storage unavailable") from exc
    return {**result, "stored": True, "inserted": inserted}


@router.get("/climate/journal")
def climate_journal_day(
    day: date,
    zone: Annotated[str, Query(min_length=1, max_length=80)],
    station: Annotated[str | None, Query(max_length=80)] = None,
) -> dict:
    if not zone.strip():
        raise HTTPException(422, detail="Zone required")
    try:
        return {"day": day.isoformat(), "entries": load_day(user_dir(), day, zone, station)}
    except (OSError, ValueError) as exc:
        raise HTTPException(503, detail="Climate journal storage unavailable") from exc


@router.post("/climate/analyze")
def climate_analyze(payload: SciencePayload) -> dict:
    try:
        return analyze_climate_timeseries(payload.data)
    except (ValueError, KeyError, TypeError, ArithmeticError) as exc:
        raise HTTPException(422, detail=str(exc)) from exc


@router.get("/climate/capabilities")
def climate_schema() -> dict:
    return {
        "physics": climate_capabilities(),
        "native_models": [],
        "native_models_available_in_this_api": False,
        "field_use_approved": False,
    }


@router.get("/climate/light/capabilities")
def climate_light_schema() -> dict:
    return light_capabilities()


@router.post("/climate/light")
def climate_light(payload: LightPlan) -> dict:
    try:
        return calculate_light(payload)
    except ValueError as exc:
        raise HTTPException(422, detail=str(exc)) from exc


@router.post("/climate/engineering")
def climate_engineering(payload: GreenhouseBalance) -> dict:
    try:
        return greenhouse_balance(payload)
    except ValueError as exc:
        raise HTTPException(422, detail=str(exc)) from exc


@router.get("/climate/reference-bank")
def climate_reference_bank() -> dict:
    return reference_bank()


@router.post("/climate/ventilation-plan")
def climate_ventilation_plan(payload: VentilationPlan) -> dict:
    return vent_plan(payload)


@router.post("/climate/scenario")
def climate_scenario(payload: ClimateScenario) -> dict:
    return simulate(payload)


@router.post("/climate/thermal-screen")
def climate_thermal_screen(payload: ThermalScreen) -> dict:
    return thermal_screen(payload)


# Compose the feature once; keep direct endpoint owners independently inspectable.
feature_router = APIRouter()
feature_router.include_router(router)
feature_router.include_router(cloud_router)
