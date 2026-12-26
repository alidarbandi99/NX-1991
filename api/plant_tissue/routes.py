# OWNER LAW — MODULE REMOVABILITY (AGENTS.md): every function must preserve other domains when this domain or its UI is physically removed. Cross-domain runtime coupling is forbidden; violations block acceptance.
"""Authenticated, transport-independent plant tissue and commercial calculation API."""

from fastapi import APIRouter
from pydantic import Field, BaseModel, ConfigDict

from api.response_fields import request_input_errors
from horticalc.tissue.plant_tissue import (
    CommercialRequest,
    TissueRequest,
    calculate_commercial,
    calculate_tissue,
    reference_profiles,
)
from horticalc.tissue.tissue_diagnosis import DiagnosisRequest, diagnose, references

router = APIRouter(prefix="/plant-tissue")


@router.get("/profiles")
def profiles() -> dict:
    return reference_profiles()


@router.post("/calculate")
def tissue(payload: TissueRequest) -> dict:
    with request_input_errors():
        return calculate_tissue(payload)


@router.post("/commercial")
def commercial(payload: CommercialRequest) -> dict:
    with request_input_errors():
        return calculate_commercial(payload)


@router.get("/diagnosis-references")
def diagnostic_profiles() -> dict:
    return references()


@router.post("/diagnose")
def diagnostic_result(payload: DiagnosisRequest) -> dict:
    with request_input_errors():
        return diagnose(payload)



class ExpertQuestion(BaseModel):
    model_config = ConfigDict(extra="forbid")
    sample: DiagnosisRequest
    question: str = Field(min_length=1,max_length=1000)
    session: dict | None = None
    previous: DiagnosisRequest | None = None
    scenario: DiagnosisRequest | None = None
    errors: dict[str, float] | None = None


@router.post("/expert-question")
def expert_question(payload: ExpertQuestion) -> dict:
    from horticalc.tissue.private_expert.dialogue import respond
    from horticalc.tissue.private_expert.analysis import assess
    with request_input_errors():
        def review(sample, errors=None):
            if sample is None:
                return None
            outcome = diagnostic_result(sample)
            if not errors:
                return outcome["private_expert"]
            if errors.keys()-outcome["private_expert"]["evidence"].keys():
                raise ValueError("Unknown metric in error bounds")
            return assess(outcome["rows"],outcome["reference_id"],outcome["sample_cultivar"],outcome["source"],outcome["dris"],outcome["cnd"],errors)
        return respond(payload.question,review(payload.sample,payload.errors),payload.session,
                       review(payload.previous),review(payload.scenario))
