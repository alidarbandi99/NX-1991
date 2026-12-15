from __future__ import annotations

import json
import re

from api.app import PREFERENCE_OPTIONS
from tests.frontend_assets import frontend_path


def _theme_block(css: str, theme: str) -> str:
    match = re.search(rf'\.app-body\[data-theme="{re.escape(theme)}"\]\s*\{{([^}}]*)\}}', css)
    assert match, theme
    return match.group(1)


def test_theme_contract_is_synchronized_and_token_only() -> None:
    constants = frontend_path("app/constants.js").read_text(encoding="utf-8")
    markup = frontend_path("index.html").read_text(encoding="utf-8")
    css = frontend_path("styles/themes.css").read_text(encoding="utf-8")
    preferences = json.loads(frontend_path("preferences.json").read_text(encoding="utf-8"))

    assert preferences == {
        "default_theme": PREFERENCE_OPTIONS["default_theme"],
        "default_ui_scale": PREFERENCE_OPTIONS["default_ui_scale"],
        "themes": PREFERENCE_OPTIONS["themes"],
        "ui_scales": PREFERENCE_OPTIONS["ui_scales"],
        "locales": PREFERENCE_OPTIONS["locales"],
    }
    for theme in preferences["themes"]:
        assert constants.count(f'"{theme}"') == (1 if theme == preferences["default_theme"] else 0)
        assert f'value="{theme}"' not in markup
        assert f'[data-theme="{theme}"]' in css or theme == "horticalc-dark"

    assert 'id="themeSelect"' in markup
    assert 'id="languageSelect"' in markup
    assert 'id="uiScaleSelect"' in markup

    themed_component_selector = re.compile(r'\[data-theme="[^"]+"\]\s+[.#\[]')
    assert not themed_component_selector.search(css)


def test_retro_screen_effects_favor_readability() -> None:
    css = frontend_path("styles/themes.css").read_text(encoding="utf-8")

    amber = _theme_block(css, "amber-crt")
    assert "--app-overlay-opacity: 0.042;" in amber


def _relative_luminance(hex_color: str) -> float:
    channels = [int(hex_color[i : i + 2], 16) / 255 for i in (1, 3, 5)]
    linear = [value / 12.92 if value <= 0.04045 else ((value + 0.055) / 1.055) ** 2.4 for value in channels]
    return sum(value * weight for value, weight in zip(linear, (0.2126, 0.7152, 0.0722)))


def test_scientific_dark_palette_and_native_theme_are_canonical() -> None:
    palette = frontend_path("styles/agrinest-palette.css").read_text(encoding="utf-8")
    colors = dict(re.findall(r"--ag-([a-z-]+):\s*(#[0-9A-Fa-f]{6});", palette))
    assert colors["background"] == "#0E1512"
    assert colors["surface"] == "#18231F"
    assert colors["input"] == "#111A17"
    assert colors["border"] == "#34463F"
    assert colors["text"] == "#F1F6F3"
    assert colors["muted"] == "#AFBFB7"
    assert colors["green"] == "#8DEB55"
    markup = frontend_path("index.html").read_text(encoding="utf-8")
    assert re.findall(r'<meta name="theme-color" content="([^"]+)"', markup) == [colors["background"]]
    config = frontend_path("../scripts/p0_mobile/capacitor.config.json").read_text(encoding="utf-8")
    assert json.loads(config)["backgroundColor"] == colors["background"]
    for surface in ("background", "surface", "input"):
        for ink in ("text", "muted", "green", "cyan", "violet", "amber", "blue", "danger", "climate", "atlas"):
            light = _relative_luminance(colors[ink])
            dark = _relative_luminance(colors[surface])
            assert (light + 0.05) / (dark + 0.05) >= 4.5, (surface, ink)
