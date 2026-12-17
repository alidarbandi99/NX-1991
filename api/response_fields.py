"""Shared omission semantics for optional HTTP response fields."""

import math
from contextlib import contextmanager
from typing import Any, Iterator

from fastapi import HTTPException

from pydantic import Field


def omit_absent_result() -> Any:
    return Field(default=None, exclude_if=lambda value: value is None)


@contextmanager
def request_input_errors(*, raw_mapping: bool = False) -> Iterator[None]:
    """Expose the established validation errors only. Storage and conflicts stay local."""
    errors = (ValueError, KeyError, TypeError, ArithmeticError) if raw_mapping else (ValueError,)
    try:
        yield
    except errors as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


def _validation_details(errors: list[dict]) -> list[dict]:
    def safe_value(value: Any) -> Any:
        if isinstance(value, ValueError) or isinstance(value, float) and not math.isfinite(value):
            return str(value)
        if isinstance(value, dict):
            return {key: safe_value(item) for key, item in value.items()}
        if isinstance(value, (list, tuple)):
            return [safe_value(item) for item in value]
        return value

    return [safe_value(error) for error in errors]
