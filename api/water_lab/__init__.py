# OWNER LAW — MODULE REMOVABILITY (AGENTS.md): every function must preserve other domains when this domain or its UI is physically removed. Cross-domain runtime coupling is forbidden; violations block acceptance.
"""Independent irrigation-water laboratory HTTP adapter."""

from typing import Any

from fastapi import APIRouter
from pydantic import BaseModel, ConfigDict

from api.response_fields import request_input_errors
from horticalc.water_lab import UNITS, USES, interpret_water_sample
from horticalc.water_lab.analytics import load_molar_masses
from horticalc.water_lab.report import EQUIVALENT_CHARGES

DOMAIN_NAME = "water"
SESSION_PREFIXES = ("/water-test",)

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
