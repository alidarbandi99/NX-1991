# OWNER LAW — MODULE REMOVABILITY (AGENTS.md): every function must preserve other domains when this domain or its UI is physically removed. Cross-domain runtime coupling is forbidden; violations block acceptance.
"""Independent climate HTTP adapter for offline and measured climate tools."""

from datetime import date
from typing import Annotated, Any

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, ConfigDict

from api.climate.cloud import router as cloud_router
from api.response_fields import request_input_errors
from horticalc.paths import user_dir
from horticalc.science_reference.climate_core.climate_monitor import analyze_climate_timeseries, climate_capabilities
from horticalc.science_reference.climate_core.consultation import Consultation, consult
from horticalc.science_reference.climate_core.dynamics import ClimateScenario, VentilationPlan, simulate, vent_plan
from horticalc.science_reference.climate_core.engineering import GreenhouseBalance, greenhouse_balance
from horticalc.science_reference.climate_core.journal import JournalConflict, load_day, save_reading
from horticalc.science_reference.climate_core.light_planning import LightPlan, calculate_light, light_capabilities
from horticalc.science_reference.climate_core.manual_entry import ManualClimateReading, analyze_manual
from horticalc.science_reference.climate_core.photoperiod import SolarRequest, analyze_solar_day
from horticalc.science_reference.climate_core.reference_bank import reference_bank
from horticalc.science_reference.climate_core.thermal_screen import ThermalScreen, thermal_screen


router = APIRouter()


class ClimatePayload(BaseModel):
    model_config = ConfigDict(extra="forbid")
    data: dict[str, Any]


@router.post("/climate/consultation")
def climate_consultation(payload: Consultation) -> dict:
    with request_input_errors():
        return consult(payload, user_dir())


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
def climate_analyze(payload: ClimatePayload) -> dict:
    with request_input_errors(raw_mapping=True):
        return analyze_climate_timeseries(payload.data)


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
    with request_input_errors():
        return calculate_light(payload)


@router.post("/climate/engineering")
def climate_engineering(payload: GreenhouseBalance) -> dict:
    with request_input_errors():
        return greenhouse_balance(payload)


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


@router.post("/climate/photoperiod/v1")
def climate_photoperiod(payload: SolarRequest) -> dict:
    """Read only the specified local zone, station and days. No provider calls."""
    results = []
    for row in payload.days:
        try:
            entries = (
                load_day(user_dir(), date.fromisoformat(row.day), payload.zone, payload.station)
                if payload.zone.strip()
                else []
            )
        except (ValueError, OSError) as exc:
            raise HTTPException(503, detail="Climate journal storage unavailable") from exc
        with request_input_errors():
            results.append(analyze_solar_day(payload, row, entries))
    output = {"schema_version": 1, "days": results, "inputs": payload.model_dump(), "automatic_actuator_commands": []}
    if payload.dry_gain_g_m2 is not None:
        integrals = [item["light"].get("dli_mol_m2_day") for item in results]
        photons = sum(integrals) if all(day is not None for day in integrals) else None
        output["light_use"] = {
            "incident_mol_m2": photons,
            "dry_gain_g_m2_day": payload.dry_gain_g_m2 / len(results),
            "dry_g_per_incident_mol": payload.dry_gain_g_m2 / photons if photons and photons > 0 else None,
            "reference": "https://brill.com/display/book/9789004697041/BP000003.pdf#page=23",
        }
    return output


# Compose the feature once; keep direct endpoint owners independently inspectable.
feature_router = APIRouter()


class ClimatePayload(BaseModel):
    model_config = ConfigDict(extra="forbid")
    data: dict[str, Any]
feature_router.include_router(router)
feature_router.include_router(cloud_router)


DOMAIN_ROUTER = feature_router
