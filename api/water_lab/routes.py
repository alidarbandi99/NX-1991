# OWNER LAW — MODULE REMOVABILITY (AGENTS.md): every function must preserve other domains when this domain or its UI is physically removed. Cross-domain runtime coupling is forbidden; violations block acceptance.
"""Independent irrigation-water laboratory HTTP adapter."""

from typing import Any

from fastapi import APIRouter
from pydantic import Field
from pydantic import BaseModel, ConfigDict

from api.response_fields import request_input_errors
from horticalc.water_lab import UNITS, USES, interpret_water_sample
from horticalc.water_lab.analytics import load_molar_masses
from horticalc.water_lab.report import EQUIVALENT_CHARGES

router = APIRouter()


class WaterLabPayload(BaseModel):
    model_config = ConfigDict(extra="forbid")
    measurements: dict[str, Any]
    use: str
    units: dict[str, str] | None = None


@router.get("/water-test/schema")
def water_test_schema() -> dict:
    return {"measurements": UNITS, "uses": USES, "equivalent_keys": list(EQUIVALENT_CHARGES)}


@router.post("/water-test/diagnose")
def water_test(payload: WaterLabPayload) -> dict:
    with request_input_errors(raw_mapping=True):
        return interpret_water_sample(payload.measurements, payload.use, load_molar_masses(), payload.units)


class ExpertQuestion(BaseModel):
    model_config = ConfigDict(extra="forbid")
    sample: WaterLabPayload
    question: str = Field(min_length=1,max_length=1000)
    session: dict | None = None
    previous: WaterLabPayload | None = None
    scenario: WaterLabPayload | None = None
    errors: dict[str, float] | None = None


@router.post("/water-test/expert-question")
def expert_question(payload: ExpertQuestion) -> dict:
    from horticalc.water_lab.private_expert.dialogue import respond
    from horticalc.water_lab.private_expert.analysis import assess
    with request_input_errors():
        def review(sample, errors=None):
            if sample is None:
                return None
            outcome = water_test(sample)
            if not errors:
                return outcome["private_expert"]
            if errors.keys()-outcome["private_expert"]["evidence"].keys():
                raise ValueError("Unknown metric in error bounds")
            return assess(outcome["results"],{x["key"]:x["value"] for x in outcome["measurements"] if type(x["value"]) in (int,float)},outcome["specialist_evidence"],outcome["analytics"],payload.sample.use,errors)
        return respond(payload.question,review(payload.sample,payload.errors),payload.session,
                       review(payload.previous),review(payload.scenario))
