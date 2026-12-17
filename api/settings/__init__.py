# OWNER LAW — MODULE REMOVABILITY (AGENTS.md): every function must preserve other domains when this domain or its UI is physically removed. Cross-domain runtime coupling is forbidden; violations block acceptance.
"""Settings HTTP routes; persistence uses the existing application services."""

from __future__ import annotations

import json
import threading
import logging
from typing import Any, Optional

from fastapi import APIRouter
from pydantic import Field

from pydantic import BaseModel
from horticalc.paths import app_root, user_dir, user_preferences_path
from horticalc.atomic_storage import atomic_write_text
from horticalc.reference_io import _require_finite_numbers
from api.science_payload import MAX_NAME_LENGTH
from api.settings.preferences_v1 import load_preference_options, preference_updates


class PreferencesPayload(BaseModel, extra="forbid"):
    theme: Optional[str] = Field(default=None, max_length=MAX_NAME_LENGTH)
    locale: Optional[str] = Field(default=None, max_length=MAX_NAME_LENGTH)
    ui_scale: Optional[int] = None
    volume_unit: Optional[str] = Field(default=None, max_length=MAX_NAME_LENGTH)
    solid_dose_unit: Optional[str] = Field(default=None, max_length=MAX_NAME_LENGTH)
    liquid_dose_unit: Optional[str] = Field(default=None, max_length=MAX_NAME_LENGTH)


SESSION_PREFIXES = ("/preferences",)

router = APIRouter()
_lock = threading.RLock()
_options = load_preference_options(app_root() / "frontend")


def _read_display():
    path = user_dir() / "display-preferences.json"
    if not path.exists():
        path = user_preferences_path()
    if not path.exists():
        return {}
    try:
        values = json.loads(path.read_text(encoding="utf-8"))
        if not isinstance(values, dict):
            raise ValueError("Expected preference object")
        result = {k: values[k] for k in PreferencesPayload.model_fields if k in values}
        _require_finite_numbers(result, str(path))
    except (ValueError, UnicodeError) as error:
        logging.getLogger(__name__).warning("Invalid display preferences: %s", error)
        return {}
    if "theme" in result and result["theme"] not in _options["themes"]:
        result["theme"] = _options["default_theme"]
    return result


@router.get("/schema/preferences")
def preference_schema() -> dict[str, Any]:
    return _options


@router.get("/preferences")
def preferences() -> dict[str, Any]:
    with _lock:
        return _read_display()


@router.put("/preferences")
def put_preferences(payload: PreferencesPayload) -> dict[str, Any]:
    updates = preference_updates(payload, themes=_options["themes"], locales=_options["locales"],
                                 scales=_options["ui_scales"])
    with _lock:
        values = _read_display()
        values.update(updates)
        atomic_write_text(user_dir() / "display-preferences.json",
                          json.dumps(values, ensure_ascii=False, indent=2, allow_nan=False) + "\n")
        return values
