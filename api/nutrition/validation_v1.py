"""Nutrition-specific HTTP input validation."""

from __future__ import annotations

from typing import Any, Dict

from fastapi import HTTPException

from horticalc.nutrition.solver_config import validate_solver_config
from horticalc.validation import non_negative_float, percentage_float
from horticalc.water_evidence import WaterValue, WaterValueError, validate_water_values


def validated_float_mapping(
    values: Dict[str, Any],
    allowed_keys: set[str],
    invalid_key_prefix: str,
) -> Dict[str, float]:
    result: Dict[str, float] = {}
    for key, value in values.items():
        if key not in allowed_keys:
            raise HTTPException(status_code=400, detail=f"{invalid_key_prefix}: {key}")
        try:
            numeric_value = non_negative_float(value, key)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=f"Invalid value for {key}") from exc
        result[key] = numeric_value
    return result


def validated_water_mg_l(values: Dict[str, Any]) -> Dict[str, WaterValue]:
    try:
        return validate_water_values(values)
    except WaterValueError as exc:
        raise HTTPException(status_code=400, detail=f"Invalid value for {exc.key}") from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


def validated_osmosis_percent(value: Any) -> float:
    try:
        return percentage_float(0 if value is None else value, "osmosis_percent")
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="Invalid osmosis_percent value") from exc


def validated_solver_config(
    values: Dict[str, Any],
    *,
    allow_advanced: bool = True,
) -> Dict[str, Any]:
    try:
        return validate_solver_config(values, allow_advanced=allow_advanced)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
