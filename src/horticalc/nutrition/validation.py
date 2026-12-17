from __future__ import annotations

import math
from collections.abc import Iterable
from typing import Any


def finite_float(value: Any, location: str) -> float:
    if isinstance(value, bool):
        raise ValueError(f"{location} must be numeric")
    try:
        numeric_value = float(value)
    except (TypeError, ValueError, OverflowError) as exc:
        raise ValueError(f"{location} must be numeric") from exc
    if not math.isfinite(numeric_value):
        raise ValueError(f"{location} must be finite")
    return numeric_value


def positive_float(value: Any, location: str) -> float:
    numeric_value = finite_float(value, location)
    if numeric_value <= 0.0:
        raise ValueError(f"{location} must be > 0 (greater than zero)")
    return numeric_value


def non_negative_float(value: Any, location: str) -> float:
    numeric_value = finite_float(value, location)
    if numeric_value < 0.0:
        raise ValueError(f"{location} must be >= 0")
    return numeric_value


def percentage_float(value: Any, location: str) -> float:
    numeric_value = finite_float(value, location)
    if not 0.0 <= numeric_value <= 100.0:
        raise ValueError(f"{location} must be between 0 and 100")
    return numeric_value


def unique_strings(values: Iterable[object], field_name: str) -> list[str]:
    normalized = [str(value) for value in values]
    seen: set[str] = set()
    duplicates: list[str] = []
    for value in normalized:
        if value in seen and value not in duplicates:
            duplicates.append(value)
        seen.add(value)
    if duplicates:
        raise ValueError(f"{field_name} must not contain duplicates: {duplicates}")
    return normalized


def parse_measured_value(value: object, key: str) -> float | str | None:
    if value is None:
        return None
    if isinstance(value, bool):
        raise ValueError(f"Invalid value for {key}")
    if isinstance(value, str):
        token = value.strip()
        if token.casefold() in {"unknown", "not measured", "nd"}:
            return "unknown"
        if token.casefold() == "trace":
            return "Trace"
        if token.startswith("<"):
            limit = positive_float(token[1:].strip(), key)
            # Keep the existing canonical form only when it round-trips exactly.
            # The default :g format otherwise silently rounds to six digits.
            compact = f"{limit:g}"
            return "<" + (compact if float(compact) == limit else repr(limit))
    return non_negative_float(value, key)


def measurement_status(value: float | str | None) -> str:
    if value is None or value == "unknown":
        return "unknown"
    if isinstance(value, str):
        return "below_detection_limit" if value.startswith("<") else "trace"
    return "explicit_zero" if value == 0 else "reported_value"
