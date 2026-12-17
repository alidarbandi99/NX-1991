"""Shared request envelope for independent scientific HTTP adapters."""

from contextlib import contextmanager
from typing import Annotated, Any, Iterator

from fastapi import HTTPException
from pydantic import BaseModel, BeforeValidator, ConfigDict, FiniteFloat

MAX_COLLECTION_ITEMS = 1_000
MAX_MAPPING_ITEMS = 256
MAX_NAME_LENGTH = 200


def reject_scientific_bool(value: Any) -> Any:
    if isinstance(value, bool):
        raise ValueError("Scientific input must be numeric, not boolean")
    return value


InputNumber = Annotated[FiniteFloat, BeforeValidator(reject_scientific_bool)]


class ScienceRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")


class SciencePayload(ScienceRequest):
    data: dict[str, Any]


@contextmanager
def science_input_errors(*, raw_mapping: bool = False) -> Iterator[None]:
    """Expose the established validation errors only. Storage and conflicts stay local."""
    errors = (ValueError, KeyError, TypeError, ArithmeticError) if raw_mapping else (ValueError,)
    try:
        yield
    except errors as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
