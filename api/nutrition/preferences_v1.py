"""Nutrition-owned preferences and validation."""

from __future__ import annotations

import math
from pathlib import Path
from typing import Any, Dict, List, Optional

from fastapi import HTTPException
from pydantic import BaseModel, Field

from api.nutrition.payload_v1 import MAX_COLLECTION_ITEMS, MAX_MAPPING_ITEMS, MAX_NAME_LENGTH, InputNumber
from horticalc.nutrition.solver_history import MAX_SOLVER_HISTORY_LIMIT


class NutritionPreferencesV1(BaseModel, extra="forbid"):
    default_liters: Optional[InputNumber] = Field(default=None, gt=0)
    solver_config: Optional[Dict[str, Any]] = Field(default=None, max_length=MAX_MAPPING_ITEMS)
    last_water_profile: Optional[str] = Field(default=None, max_length=MAX_NAME_LENGTH)
    solver_history_limit: Optional[int] = Field(default=None, ge=0, le=MAX_SOLVER_HISTORY_LIMIT)
    favorite_recipes: List[str] = Field(default_factory=list, max_length=MAX_COLLECTION_ITEMS)
    favorite_nutrient_solutions: List[str] = Field(default_factory=list, max_length=MAX_COLLECTION_ITEMS)


def nutrition_updates(payload, *, validate_solver, default_history_limit, validate_files):
    updates = payload.model_dump(exclude_unset=True)
    if payload.default_liters is not None and not math.isfinite(payload.default_liters):
        raise HTTPException(status_code=400, detail="Invalid default liters")
    if payload.last_water_profile is not None:
        profile_name = payload.last_water_profile.strip()
        if not profile_name or Path(profile_name).name != profile_name:
            raise HTTPException(status_code=400, detail="Invalid water profile")
        updates["last_water_profile"] = profile_name
    if payload.solver_config is not None:
        updates["solver_config"] = validate_solver(
            payload.solver_config,
            allow_advanced=False,
        )
    if "solver_history_limit" in updates:
        updates["solver_history_limit"] = (
            default_history_limit if payload.solver_history_limit is None else int(payload.solver_history_limit)
        )
    for field_name in ("favorite_recipes", "favorite_nutrient_solutions"):
        if field_name in updates:
            updates[field_name] = validate_files(
                updates[field_name],
                field_name=field_name,
            )
    return updates
