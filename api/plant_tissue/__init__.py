# OWNER LAW — MODULE REMOVABILITY (AGENTS.md): every function must preserve other domains when this domain or its UI is physically removed. Cross-domain runtime coupling is forbidden; violations block acceptance.
"""Authenticated, transport-independent plant tissue and commercial calculation API."""

from fastapi import APIRouter

from api.response_fields import request_input_errors
from horticalc.tissue.plant_tissue import (
    CommercialRequest,
    TissueRequest,
    calculate_commercial,
    calculate_tissue,
    reference_profiles,
)
from horticalc.tissue.tissue_diagnosis import DiagnosisRequest, diagnose, references

SESSION_PREFIXES = ("/plant-tissue",)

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

DOMAIN_NAME = 'tissue'
