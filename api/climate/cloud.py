"""Explicitly opted-in cloud review of locally calculated climate actions."""

import json
import os
import sys
from concurrent.futures import ThreadPoolExecutor
from http.client import HTTPException as HTTPClientError
from typing import Literal
from urllib.error import HTTPError, URLError
from urllib.request import HTTPRedirectHandler, Request, build_opener

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, ConfigDict

from horticalc.science_reference.climate_core.manual_entry import ManualClimateReading, analyze_manual

router = APIRouter()
PROVIDERS = {
    "nemotron": (
        "https://openrouter.ai/api/v1/chat/completions",
        "nvidia/nemotron-3-ultra-550b-a55b:free",
        "AGRINEST_OPENROUTER_API_KEY",
    ),
    "gpt_oss": (
        "https://api.groq.com/openai/v1/chat/completions",
        "openai/gpt-oss-120b",
        "AGRINEST_GROQ_API_KEY",
    ),
}


class CloudRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    provider: Literal["nemotron", "gpt_oss", "both"]
    consent: Literal[True]
    reading: ManualClimateReading


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


@router.get("/climate/cloud/capabilities")
def cloud_capabilities() -> dict:
    return {
        "providers": {
            name: {"model": model, "configured": sys.platform != "emscripten" and bool(os.environ.get(key))}
            for name, (_, model, key) in PROVIDERS.items()
        },
        "requires_consent": True,
        "offline_calculation_available": True,
        "automatic_actuator_commands": [],
    }


def _validate_choice(output, actions):
    if not isinstance(output, dict) or set(output) != {"action_index"}:
        raise ValueError("Invalid cloud selection")
    index = output["action_index"]
    if type(index) is not int or not 0 <= index < len(actions):
        raise ValueError("Invalid cloud selection")
    if actions[index]["priority"] != min(a["priority"] for a in actions):
        raise ValueError("Cloud selection violated local priority")
    return index


def _validate_plan(output, actions):
    """Accept only a complete permutation respecting local safety priorities."""
    if not isinstance(output, dict) or set(output) != {"action_indices"}:
        raise ValueError("Invalid cloud plan")
    indices = output["action_indices"]
    if not isinstance(indices, list) or len(indices) != len(actions):
        raise ValueError("Incomplete cloud plan")
    if any(type(index) is not int or not 0 <= index < len(actions) for index in indices):
        raise ValueError("Invalid action index")
    if len(set(indices)) != len(actions):
        raise ValueError("Duplicate action index")
    priorities = [actions[index]["priority"] for index in indices]
    if priorities != sorted(priorities):
        raise ValueError("Cloud plan violated local priority")
    return indices


def _scientific_context(report):
    """Expose validated numerical evidence, never site identifiers or user free text."""
    numeric_fields = (
        "air_temp_c",
        "rh_percent",
        "leaf_temp_c",
        "ppfd_umol_m2_s",
        "illuminance_lux",
        "co2_ppm",
        "outside_temp_c",
        "outside_rh_percent",
        "outside_radiation_w_m2",
        "outside_illuminance_lux",
        "outside_ppfd_umol_m2_s",
        "outside_co2_ppm",
        "wind_m_s",
        "rootzone_temp_c",
        "rootzone_vwc_percent",
        "leaf_vpd_target_min_kpa",
        "leaf_vpd_target_max_kpa",
    )
    reading = report["reading"]
    physics = report["physics"]
    light = report["light_snapshot"]
    expert = report["expert"]
    co2_review = expert.get("co2_enrichment_review")
    return {
        "scope": "validated_manual_snapshot_not_a_daily_time_series",
        "crop": reading.get("crop"),
        "period": reading.get("period"),
        "equipment_states": {
            key: reading.get(key)
            for key in ("heating_on", "ventilation_on", "cooling_on", "shading_on", "supplemental_light_on")
        },
        "evidence_gaps": {
            "measurements": expert["required_measurements"],
            "context": expert["required_context"],
            "documented_ranges": expert.get("missing_documented_ranges", []),
        },
        "constraint_conflict": expert["constraint_conflict"],
        "co2_enrichment_review": (
            {key: co2_review[key] for key in ("reason", "ppfd_umol_m2_s", "ventilation_on")} if co2_review else None
        ),
        "measurements": {key: reading[key] for key in numeric_fields if reading.get(key) is not None},
        "physics": {
            key: physics.get(key)
            for key in (
                "air_vpd_kpa",
                "leaf_vpd_kpa",
                "dewpoint_c",
                "leaf_dewpoint_margin_c",
                "leaf_condensation_possible",
                "saturation_vapor_pressure_kpa",
                "actual_vapor_pressure_kpa",
                "absolute_humidity_g_m3",
                "humidity_ratio_kg_kg_dry_air",
                "atmospheric_pressure_kpa",
            )
        },
        "light": {
            location: {
                "ppfd_umol_m2_s": light[location]["ppfd_umol_m2_s"],
                "method": light[location]["method"],
                "spectrum": light[location].get("spectrum"),
                "lux_per_ppfd": light[location].get("lux_per_ppfd"),
            }
            for location in ("inside", "outside")
        },
        "inside_outside_ppfd_ratio_percent": light["inside_outside_ppfd_ratio_percent"],
        "inside_minus_outside_temp_c": report["inside_minus_outside_temp_c"],
        "inside_minus_outside_co2_ppm": report["inside_minus_outside_co2_ppm"],
        "inside_minus_outside_vapor_pressure_kpa": report["decision_support"]["inside_minus_outside_kpa"],
        "dli_mol_m2_day": report["dli_mol_m2_day"],
    }


def _remote_choice(provider, key, actions, diagnoses, context):
    endpoint, model, _ = PROVIDERS[provider]
    # No identifiers, timestamps, calibration text, user notes or full raw reports.
    data = {
        "actions": [{k: v for k, v in row.items() if k != "reference"} for row in actions],
        "diagnoses": [{k: v for k, v in row.items() if k != "reference"} for row in diagnoses],
        "scientific_context": context,
    }
    body = {
        "model": model,
        "messages": [
            {
                "role": "system",
                "content": (
                    "Order all supplied greenhouse actions, with lowest numerical priority first. "
                    "Within each equal priority, rank the most useful actions first using the validated scientific context. "
                    "Respect missing evidence, condensation, measured light, and CO2 constraints. "
                    "Conditional humidity and leaf-temperature alternatives are not simultaneous instructions. "
                    "Never infer daily light from a single reading or assume an unknown equipment state. "
                    'Return only JSON with one key "action_indices", an array of all zero-based indices, '
                    "each exactly once. Do not invent settings or issue hardware commands."
                ),
            },
            {"role": "user", "content": json.dumps(data, ensure_ascii=False)},
        ],
        "max_completion_tokens": 2048,
        "temperature": 0.1,
    }
    if provider == "gpt_oss":
        body["reasoning_effort"] = "medium"
        body["response_format"] = {"type": "json_object"}
    else:
        body["provider"] = {"allow_fallbacks": False, "data_collection": "deny"}
    req = Request(
        endpoint,
        data=json.dumps(body).encode("utf-8"),
        headers={"Authorization": f"Bearer {key}", "Content-Type": "application/json"},
        method="POST",
    )
    try:
        with build_opener(NoRedirect()).open(req, timeout=30) as response:
            raw = response.read(262145)
        if len(raw) > 262144:
            raise ValueError("Oversized response")
        decoded = json.loads(raw)
        # Only accept a completed ranking from the configured model. OpenRouter
        # can report the canonical model without the free routing suffix.
        if not isinstance(decoded, dict) or decoded.get("model") not in {model, model.removesuffix(":free")}:
            raise ValueError("Unverified provider model")
        choice = decoded["choices"][0]
        if not isinstance(choice, dict) or choice.get("finish_reason") != "stop":
            raise ValueError("Incomplete provider response")
        message = choice["message"]
        if not isinstance(message, dict) or message.get("tool_calls") or message.get("function_call"):
            raise ValueError("Unsupported provider response")
        output = json.loads(message["content"])
        return _validate_plan(output, actions)
    except HTTPError as exc:
        status = 429 if exc.code == 429 else 502
        raise HTTPException(status, detail="Cloud provider rejected the request") from exc
    except (URLError, OSError, HTTPClientError, ValueError, KeyError, TypeError, IndexError, RecursionError) as exc:
        raise HTTPException(502, detail="Cloud response unavailable or invalid") from exc


def _review(provider, actions, diagnoses, context):
    _, model, env = PROVIDERS[provider]
    key = os.environ.get(env)
    if not key:
        return {"provider": provider, "model": model, "status": "not_configured"}
    try:
        indices = _remote_choice(provider, key, actions, diagnoses, context)
    except HTTPException as exc:
        status = "rate_limited" if exc.status_code == 429 else "unavailable"
        return {"provider": provider, "model": model, "status": status}
    return {
        "provider": provider,
        "model": model,
        "status": "received",
        "action_index": indices[0],
        "selected_action": actions[indices[0]],
        "ranked_actions": [actions[index] for index in indices],
    }


@router.post("/climate/cloud/analyze")
def cloud_analyze(payload: CloudRequest) -> dict:
    if sys.platform == "emscripten":
        raise HTTPException(503, detail="Cloud analysis requires a configured server")
    providers = list(PROVIDERS) if payload.provider == "both" else [payload.provider]
    if not any(os.environ.get(PROVIDERS[p][2]) for p in providers):
        raise HTTPException(503, detail="Configure the provider API key on the server")
    local_report = analyze_manual(payload.reading)
    expert = local_report["expert"]
    context = _scientific_context(local_report)
    actions = expert["actions"]
    if not actions:
        return {
            "reviews": [],
            "agreement": None,
            "cloud_called": False,
            "local_expert": expert,
            "farmer_advice_fa": local_report["farmer_advice_fa"],
            "automatic_actuator_commands": [],
        }
    with ThreadPoolExecutor(max_workers=2) as pool:
        futures = [pool.submit(_review, p, actions, expert["diagnoses"], context) for p in providers]
        reviews = [future.result() for future in futures]
    valid = [review for review in reviews if review["status"] == "received"]
    agreement = valid[0]["action_index"] == valid[1]["action_index"] if len(valid) == 2 else None
    return {
        "reviews": reviews,
        "local_expert": expert,
        "farmer_advice_fa": local_report["farmer_advice_fa"],
        "agreement": agreement,
        "cloud_called": any(r["status"] != "not_configured" for r in reviews),
        "automatic_actuator_commands": [],
    }
