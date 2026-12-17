"""Public nutrition preference fields for the aggregate settings API."""

from __future__ import annotations

from typing import Any, Dict, List, Optional

from pydantic import BaseModel, Field

from api.science_payload import MAX_COLLECTION_ITEMS, MAX_MAPPING_ITEMS, MAX_NAME_LENGTH, InputNumber
from horticalc.nutrition.solver_history import MAX_SOLVER_HISTORY_LIMIT


class NutritionPreferencesV1(BaseModel):
    default_liters: Optional[InputNumber] = Field(default=None, gt=0)
    solver_config: Optional[Dict[str, Any]] = Field(default=None, max_length=MAX_MAPPING_ITEMS)
    last_water_profile: Optional[str] = Field(default=None, max_length=MAX_NAME_LENGTH)
    solver_history_limit: Optional[int] = Field(default=None, ge=0, le=MAX_SOLVER_HISTORY_LIMIT)
    favorite_recipes: List[str] = Field(default_factory=list, max_length=MAX_COLLECTION_ITEMS)
    favorite_nutrient_solutions: List[str] = Field(default_factory=list, max_length=MAX_COLLECTION_ITEMS)
