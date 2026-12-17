"""Settings HTTP routes; persistence uses the existing application services."""

from __future__ import annotations

import threading
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from api.nutrition.payload_v1 import MAX_COLLECTION_ITEMS, MAX_MAPPING_ITEMS, MAX_NAME_LENGTH, InputNumber
from api.settings.preferences_v1 import preference_updates
from horticalc.nutrition.solver_history import MAX_SOLVER_HISTORY_LIMIT, SolverHistoryReadError

class PreferencesPayload(BaseModel):
    theme: Optional[str] = Field(default=None, max_length=MAX_NAME_LENGTH)
    locale: Optional[str] = Field(default=None, max_length=MAX_NAME_LENGTH)
    ui_scale: Optional[int] = None
    default_liters: Optional[InputNumber] = Field(default=None, gt=0)
    volume_unit: Optional[str] = Field(default=None, max_length=MAX_NAME_LENGTH)
    solid_dose_unit: Optional[str] = Field(default=None, max_length=MAX_NAME_LENGTH)
    liquid_dose_unit: Optional[str] = Field(default=None, max_length=MAX_NAME_LENGTH)
    solver_config: Optional[Dict[str, Any]] = Field(default=None, max_length=MAX_MAPPING_ITEMS)
    last_water_profile: Optional[str] = Field(default=None, max_length=MAX_NAME_LENGTH)
    solver_history_limit: Optional[int] = Field(default=None, ge=0, le=MAX_SOLVER_HISTORY_LIMIT)
    favorite_recipes: List[str] = Field(default_factory=list, max_length=MAX_COLLECTION_ITEMS)
    favorite_nutrient_solutions: List[str] = Field(default_factory=list, max_length=MAX_COLLECTION_ITEMS)


def create_preferences_router(
    options, *, load_preferences, save_preferences, validate_solver, validate_files, trim_history, default_history_limit
):
    """Compose the settings routes using explicit, existing application services."""
    router = APIRouter()
    lock = threading.RLock()
    themes = frozenset(options["themes"])
    locales = frozenset(options["locales"])
    scales = frozenset(options["ui_scales"])

    @router.get("/schema/preferences")
    def preference_schema() -> dict[str, Any]:
        return options


    @router.get("/preferences")
    def preferences() -> dict[str, Any]:
        return load_preferences()


    @router.put("/preferences")
    def put_preferences(payload: PreferencesPayload) -> dict[str, Any]:
        updates = preference_updates(
            payload,
            themes=themes,
            locales=locales,
            scales=scales,
            validate_solver=validate_solver,
            default_history_limit=default_history_limit,
            validate_files=validate_files,
        )
        with lock:
            preferences = load_preferences()
            preferences.update(updates)
            save_preferences(preferences)
            if "solver_history_limit" in updates:
                try:
                    trim_history(preferences)
                except SolverHistoryReadError as exc:
                    raise HTTPException(status_code=409, detail=str(exc)) from exc
        return preferences

    return router, preference_schema, preferences, put_preferences
