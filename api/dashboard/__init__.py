"""Private dashboard commands. The dashboard client owns its local journal."""
from datetime import date, datetime, timezone
from uuid import uuid4

from fastapi import APIRouter, HTTPException
from pydantic import AwareDatetime, BaseModel, ConfigDict, Field

DOMAIN_NAME = "dashboard"
SESSION_PREFIXES = ("/dashboard",)
router = APIRouter(prefix="/dashboard/v1")


class FieldName(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    name: str = Field(strict=True, min_length=1)


class Irrigation(BaseModel):
    model_config = ConfigDict(extra="forbid")
    timestamp: AwareDatetime
    volume_m3: float = Field(strict=True, gt=0, allow_inf_nan=False)


class Planting(BaseModel):
    model_config = ConfigDict(extra="forbid")
    planting: date
    local_day: date


@router.post("/fields")
def new_field(payload: FieldName) -> dict:
    return {"id": str(uuid4()), "name": payload.name}


@router.post("/irrigation")
def irrigation(payload: Irrigation) -> dict:
    instant = payload.timestamp.astimezone(timezone.utc)
    if instant > datetime.now(timezone.utc):
        raise HTTPException(422, "future_reading")
    return {"timestamp": instant.isoformat(timespec="milliseconds").replace("+00:00", "Z"),
            "volume_m3": payload.volume_m3}


@router.post("/planting")
def planting(payload: Planting) -> dict:
    if payload.planting > payload.local_day:
        raise HTTPException(422, "future_planting")
    return {"planting": payload.planting.isoformat()}
