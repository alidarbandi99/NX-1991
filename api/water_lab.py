"""Independent irrigation-water laboratory HTTP adapter."""

from typing import Any

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, ConfigDict

from horticalc.data_io import load_molar_masses
from horticalc.water_lab import UNITS, USES, interpret_water_sample
from horticalc.water_lab_report import EQUIVALENT_CHARGES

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
    try:
        return interpret_water_sample(payload.measurements, payload.use, load_molar_masses(), payload.units)
    except (ValueError, KeyError, TypeError, ArithmeticError) as exc:
        raise HTTPException(422, detail=str(exc)) from exc
