"""Atlas report metadata. Images and polygons stay inside the local atlas."""
from typing import Annotated, Literal

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, ConfigDict, Field, FiniteFloat

DOMAIN_NAME = "atlas"
SESSION_PREFIXES = ("/atlas",)
router = APIRouter(prefix="/atlas/v1")
Identifier = Annotated[str, Field(pattern=r"^[A-Za-z0-9_-]{1,80}$")]


class ReportHeader(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, str_strip_whitespace=True)
    id: Identifier
    field_id: Identifier | None = None
    name: str = Field(min_length=1, max_length=120)
    use: Literal["open", "greenhouse", "orchard", "fallow", "other"]
    box: list[FiniteFloat] = Field(min_length=4, max_length=4)


@router.post("/reports/validate")
def validate_header(header: ReportHeader) -> dict:
    west, south, east, north = header.box
    if not (-180 <= west < east <= 180 and -85 <= south < north <= 85
            and east - west <= 1 and north - south <= 1):
        raise HTTPException(422, "invalidBounds")
    return header.model_dump(exclude_none=True)
