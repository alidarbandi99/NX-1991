# OWNER LAW — MODULE REMOVABILITY (AGENTS.md): every function must preserve other domains when this domain or its UI is physically removed. Cross-domain runtime coupling is forbidden; violations block acceptance.
"""Settings HTTP routes; persistence uses the existing application services."""

from __future__ import annotations

import threading
from typing import Any, Optional

from fastapi import APIRouter
from pydantic import Field

from api.nutrition.preferences_v1 import NutritionPreferencesV1
from api.science_payload import MAX_NAME_LENGTH
from api.settings.preferences_v1 import preference_updates


class PreferencesPayload(NutritionPreferencesV1):
    theme: Optional[str] = Field(default=None, max_length=MAX_NAME_LENGTH)
    locale: Optional[str] = Field(default=None, max_length=MAX_NAME_LENGTH)
    ui_scale: Optional[int] = None
    volume_unit: Optional[str] = Field(default=None, max_length=MAX_NAME_LENGTH)
    solid_dose_unit: Optional[str] = Field(default=None, max_length=MAX_NAME_LENGTH)
    liquid_dose_unit: Optional[str] = Field(default=None, max_length=MAX_NAME_LENGTH)


def create_preferences_router(
    options, *, load_preferences, save_preferences, validate_solver, validate_files, trim_history, default_history_limit
):
    """Compose the settings routes using explicit, existing application services."""
    router = APIRouter()
    lock = threading.RLock()
    themes = frozenset(options["themes"])
    locales = frozenset(options["locales"])
    scales = frozenset(options["ui_scales"])

    def read_preferences():
        values = load_preferences()
        if "theme" in values and values["theme"] not in options["themes"]:
            values = {**values, "theme": options["default_theme"]}
        return values

    @router.get("/schema/preferences")
    def preference_schema() -> dict[str, Any]:
        return options

    @router.get("/preferences")
    def preferences() -> dict[str, Any]:
        return read_preferences()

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
            preferences = read_preferences()
            preferences.update(updates)
            save_preferences(preferences)
            if "solver_history_limit" in updates:
                trim_history(preferences)
        return preferences

    return router, preference_schema, preferences, put_preferences
