# OWNER LAW — MODULE REMOVABILITY (AGENTS.md): every function must preserve other domains when this domain or its UI is physically removed. Cross-domain runtime coupling is forbidden; violations block acceptance.
"""Independent climate HTTP adapter for offline and measured climate tools."""

from datetime import date
from typing import Annotated, Any

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, ConfigDict, Field

from api.climate.cloud import router as cloud_router
from api.response_fields import request_input_errors
from horticalc.climate.climate_monitor import analyze_climate_timeseries, climate_capabilities
from horticalc.climate.consultation import Consultation, consult
from horticalc.climate.dynamics import ClimateScenario, VentilationPlan, simulate, vent_plan
from horticalc.climate.engineering import GreenhouseBalance, greenhouse_balance
from horticalc.climate.journal import JournalConflict, load_day, save_reading
from horticalc.climate.light_planning import LightPlan, calculate_light, light_capabilities
from horticalc.climate.manual_entry import ManualClimateReading, analyze_manual
from horticalc.climate.photoperiod import SolarRequest, analyze_solar_day
from horticalc.climate.reference_bank import reference_bank
from horticalc.climate.thermal_screen import ThermalScreen, thermal_screen
from horticalc.paths import user_dir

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
    try:
        history = load_day(user_dir(), date.fromisoformat(payload.timestamp[:10]), payload.zone_id, payload.station_id)
    except (OSError, ValueError):
        history = []
    from horticalc.climate.private_expert.snapshot_cache import analyze
    return analyze(user_dir(), payload, history, analyze_manual)


class ExpertQuestion(BaseModel):
    model_config = ConfigDict(extra="forbid")
    reading: ManualClimateReading | None = None
    question: str = Field(min_length=1, max_length=12000)
    session: dict[str, Any] | None = None
    previous_topic: str | None = None
    conversation_provider: str | None = None
    share_conversation: bool = False
    inference_results: list[dict[str, Any]] = Field(default_factory=list, max_length=2)
    locale: str = Field(default="fa", pattern="^(fa|en|de|es|nl|zh)$")


@router.get("/climate/chat-capabilities")
def chat_capabilities() -> dict:
    from .language import available
    return {"providers": available()}


@router.post("/climate/expert-question")
def climate_expert_question(payload: ExpertQuestion) -> dict:
    from horticalc.climate.private_expert.conversation_intelligence import respond
    from horticalc.climate.private_expert.conversation_core import turn
    from .language import complete, available
    with request_input_errors():
        from horticalc.climate.private_expert.physiology_knowledge import build_knowledge
        report = {"conversation_only": True, "physiology_knowledge": build_knowledge({})}

        def reading_report():
            return climate_manual(payload.reading)["scientific_report"] if payload.reading else report
        from horticalc.climate.private_expert.conversation_intelligence import normalize_question
        provider = payload.conversation_provider
        if provider and provider not in ("local","device") and not payload.share_conversation:
            raise HTTPException(403, detail="Conversation sharing requires consent")
        class PendingInference(Exception):
            pass

        results = iter(payload.inference_results)
        def infer(instructions, data):
            if provider == "device":
                value = next(results, None)
                if value is None:
                    raise PendingInference({"instructions": instructions, "data": data})
                return value
            return complete(provider, instructions, data)

        enabled = provider == "device" or (provider and provider in available())
        if payload.locale == "fa" or enabled:
            try:
                outcome = turn(payload.question, report, payload.session, payload.reading,
                               infer if enabled else None, payload.locale, reading_report)
            except PendingInference as request:
                return {"inference_request": request.args[0]}
        else:
            report = reading_report()
            outcome = respond(normalize_question(payload.question, payload.locale), report, payload.session)
        response = outcome["response"]
        selection = response.get("problem_model_selection") or {}
        checks = response.get("recommendations_fa") or []
        # Do not append the global environmental recommendation list to
        # every greeting, follow-up, or hypothetical scenario.
        from horticalc.climate.private_expert.conversation_intelligence import localized_evidence
        localized = localized_evidence(response, report, payload.locale) if not response.get("language_generated") and selection and response.get("intent") not in {
            "dialogue_control", "clarification", "scope_mismatch", "concept_explanation", "general_knowledge"
        } else None
        return {**response,
                "answer": localized["answer"] if localized else response["answer_fa"],
                "session": outcome["session"],
                "recommendations": localized["recommendations"] if localized else list(dict.fromkeys(checks)),
                "model_selection": selection.get("primary"), "locale": payload.locale}


@router.post("/climate/journal")
def climate_journal_save(payload: ManualClimateReading) -> dict:
    try:
        result = climate_manual(payload)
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


@router.get("/climate/physiology-contract")
def climate_physiology_contract() -> dict:
    from horticalc.climate.manual_entry import ADVANCED_OBJECTS,ADVANCED_ARRAYS,ADVANCED_TEXT,ADVANCED_NUMBERS
    return {"schema":ManualClimateReading.model_json_schema(),
            "advanced_model_fields":{"objects":sorted(ADVANCED_OBJECTS),"arrays":sorted(ADVANCED_ARRAYS),
            "text":sorted(ADVANCED_TEXT),"numbers":sorted(ADVANCED_NUMBERS)},
            "owner":"climate","automatic_control":False,"field_validated":False}


# Climate-owned, stateless calibration preview. The manual reading owns application.
from horticalc.climate.private_expert.field_calibration import Campaign, calibrate

@router.post("/climate/field-calibration")
def climate_field_calibration(payload: Campaign) -> dict:
    with request_input_errors():
        return calibrate(payload)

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
