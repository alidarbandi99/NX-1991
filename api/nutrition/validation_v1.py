"""Nutrition-specific HTTP input validation."""

from __future__ import annotations

from pathlib import Path
from typing import Any, Dict, List

from fastapi import HTTPException

from horticalc.nutrition.solver_config import validate_solver_config
from api.nutrition.resource_files_v1 import yaml_filename
from horticalc.nutrition.validation import non_negative_float, percentage_float, unique_strings
from horticalc.nutrition.water_evidence import WaterValue, WaterValueError, validate_water_values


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


def validated_unique_names(values: List[str], *, field_name: str) -> List[str]:
    try:
        return unique_strings(values, field_name)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


def validated_yaml_filenames(values: List[str], *, field_name: str) -> List[str]:
    filenames = validated_unique_names(values, field_name=field_name)
    for filename in filenames:
        if not filename or Path(filename).name != filename or yaml_filename(filename) != filename:
            raise HTTPException(status_code=400, detail=f"Invalid {field_name} filename: {filename}")
    return filenames
