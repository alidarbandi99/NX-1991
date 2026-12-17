"""Settings policy. The HTTP adapter owns persistence and locking."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from fastapi import HTTPException

from horticalc.units import LIQUID_VOLUME_UNIT_KEYS, MASS_UNIT_KEYS, VOLUME_UNIT_KEYS


def load_preference_options(frontend_dir: Path) -> dict[str, Any]:
    try:
        data = json.loads((frontend_dir / "preferences.json").read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        raise RuntimeError("Unable to load frontend preference options") from exc
    if not isinstance(data, dict):
        raise RuntimeError("Frontend preference options must be an object")
    themes = data.get("themes")
    locales = data.get("locales")
    default_theme = data.get("default_theme")
    ui_scales = data.get("ui_scales")
    default_ui_scale = data.get("default_ui_scale")
    if (
        not isinstance(default_theme, str)
        or not isinstance(themes, list)
        or not themes
        or any(not isinstance(theme, str) for theme in themes)
        or default_theme not in themes
        or not isinstance(locales, list)
        or not locales
        or any(not isinstance(locale, str) for locale in locales)
        or not isinstance(ui_scales, list)
        or not ui_scales
        or any(isinstance(scale, bool) or not isinstance(scale, int) or scale <= 0 for scale in ui_scales)
        or not isinstance(default_ui_scale, int)
        or isinstance(default_ui_scale, bool)
        or default_ui_scale not in ui_scales
    ):
        raise RuntimeError("Frontend preference options are invalid")
    return {
        "default_theme": default_theme,
        "default_ui_scale": default_ui_scale,
        "themes": themes,
        "ui_scales": ui_scales,
        "locales": locales,
    }


def preference_updates(
    payload, *, themes, locales, scales
) -> dict[str, Any]:
    updates = payload.model_dump(exclude_unset=True)
    if "theme" in updates and payload.theme not in themes:
        raise HTTPException(status_code=400, detail="Unknown theme")
    if "locale" in updates and payload.locale not in locales:
        raise HTTPException(status_code=400, detail="Unknown locale")
    if "ui_scale" in updates and payload.ui_scale not in scales:
        raise HTTPException(status_code=400, detail="Unknown UI scale")
    if "volume_unit" in updates and payload.volume_unit not in VOLUME_UNIT_KEYS:
        raise HTTPException(status_code=400, detail="Unknown volume unit")
    if "solid_dose_unit" in updates and payload.solid_dose_unit not in MASS_UNIT_KEYS:
        raise HTTPException(status_code=400, detail="Unknown solid dose unit")
    if "liquid_dose_unit" in updates and payload.liquid_dose_unit not in LIQUID_VOLUME_UNIT_KEYS:
        raise HTTPException(status_code=400, detail="Unknown liquid dose unit")
    return updates
