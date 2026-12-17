"""Preserve laboratory evidence independently of the numeric calculation."""

from __future__ import annotations

from typing import TypeAlias

from ..validation import parse_measured_value
from .chemistry import ALLOWED_WATER_KEYS

WaterValue: TypeAlias = float | str | None


class WaterValueError(ValueError):
    def __init__(self, key: str, reason: str) -> None:
        self.key = key
        super().__init__(f"water_mg_l.{key}: {reason}")


def validate_water_values(values: dict) -> dict[str, WaterValue]:
    if not isinstance(values, dict):
        raise ValueError("Water values must be a mapping")
    result = {}
    for key, value in values.items():
        if key not in ALLOWED_WATER_KEYS:
            raise ValueError(f"Invalid water key: {key}")
        try:
            result[key] = parse_measured_value(value, key)
        except ValueError as exc:
            raise WaterValueError(key, str(exc)) from exc
    return result


def quantified_water(values: dict) -> dict[str, float]:
    return {key: value for key, value in validate_water_values(values).items() if isinstance(value, float)}
