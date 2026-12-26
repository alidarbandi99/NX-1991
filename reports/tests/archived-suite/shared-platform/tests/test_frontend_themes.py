from __future__ import annotations

import json
import re

from api.settings.preferences_v1 import load_preference_options
from tests.frontend_assets import frontend_path

PREFERENCE_OPTIONS = load_preference_options(frontend_path("."))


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

    markup = frontend_path("app/settings/workspace.html").read_text(encoding="utf-8")
    assert 'id="themeSelect"' in markup
    assert 'id="languageSelect"' in markup
    assert 'id="uiScaleSelect"' in markup

    themed_component_selector = re.compile(r'\[data-theme="[^"]+"\]\s+[.#\[]')
    assert not themed_component_selector.search(css)


def test_retro_screen_effects_favor_readability() -> None:
    css = frontend_path("styles/themes.css").read_text(encoding="utf-8")

    assert "amber-crt" not in PREFERENCE_OPTIONS["themes"]
    for theme in PREFERENCE_OPTIONS["themes"]:
        block = _theme_block(css, theme)
        opacity = re.findall(r"--app-overlay-opacity:\s*([0-9.]+);", block)
        assert all(float(value) <= 0.042 for value in opacity)
    assert "--app-overlay-opacity: 0;" in _theme_block(css, "horticalc-dark")


def _relative_luminance(hex_color: str) -> float:
    channels = [int(hex_color[i : i + 2], 16) / 255 for i in (1, 3, 5)]
    linear = [value / 12.92 if value <= 0.04045 else ((value + 0.055) / 1.055) ** 2.4 for value in channels]
    return sum(value * weight for value, weight in zip(linear, (0.2126, 0.7152, 0.0722), strict=True))


def test_scientific_dark_palette_and_native_theme_are_canonical() -> None:
    palette = frontend_path("styles/agrinest-palette.css").read_text(encoding="utf-8")
    for owner in ("climate/chrome-owned.css", "atlas/accent-owned.css"):
        palette += "\n" + frontend_path("app/" + owner).read_text(encoding="utf-8")
    colors = dict(re.findall(r"--ag-([a-z-]+):\s*(#[0-9A-Fa-f]{6});", palette))
    aliases = dict(re.findall(r"--ag-([a-z-]+):\s*var\(--ag-([a-z-]+)\);", palette))
    for name in aliases:
        target = name
        visited = set()
        while target in aliases:
            assert target not in visited, f"Cyclic palette alias: {name}"
            visited.add(target)
            target = aliases[target]
        if target in colors:
            colors[name] = colors[target]
    assert colors["background"] == "#111B23"
    assert colors["surface"] == "#1C2A34"
    assert colors["input"] == "#14212A"
    assert colors["border"] == "#415461"
    assert colors["text"] == "#EEF3F5"
    assert colors["muted"] == "#B4C3CC"
    assert colors["green"] == "#8FBEA9"
    markup = frontend_path("index.html").read_text(encoding="utf-8")
    assert re.findall(r'<meta name="theme-color" content="([^"]+)"', markup) == [colors["background"]]
    config = frontend_path("../assets/native/capacitor.config.json").read_text(encoding="utf-8")
    assert json.loads(config)["backgroundColor"] == colors["background"]
    for surface in ("background", "surface", "input"):
        for ink in ("text", "muted", "green", "cyan", "violet", "amber", "blue", "danger", "climate", "atlas"):
            light = _relative_luminance(colors[ink])
            dark = _relative_luminance(colors[surface])
            assert (light + 0.05) / (dark + 0.05) >= 4.5, (surface, ink)


def test_screen_styles_use_canonical_colors() -> None:
    styles = frontend_path("styles")
    literal = re.compile(r"(?<![\w-])#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?)\(", re.I)
    declarations = re.compile(r"(?:^|[;{])\s*([\w-]+)\s*:\s*([^;{}]+)", re.M)
    for path in sorted([*styles.glob("*.css"), *frontend_path("app").rglob("*.css")]):
        if path.name == "agrinest-palette.css":
            continue
        css = re.sub(r"/\*.*?\*/", "", path.read_text(encoding="utf-8"), flags=re.S)
        for prop, value in declarations.findall(css):
            if prop.startswith(
                (
                    "--",
                    "mask",
                    "background",
                    "border",
                    "outline",
                    "color",
                    "box-shadow",
                    "text-shadow",
                    "fill",
                    "stroke",
                )
            ):
                if (path.name, prop, value) == ("climate-v4.css", "color", "#e6a14a"):
                    continue
                assert not literal.search(value), (path.name, prop, value)
    legacy = (styles / "themes.css").read_text(encoding="utf-8")
    bridge = (styles / "agrinest-global-skin.css").read_text(encoding="utf-8")
    for prop, value in declarations.findall(legacy):
        if prop.startswith("--app-") and literal.search(value):
            assert f"{prop}:" in bridge, prop


def test_runtime_chart_and_settings_colors_are_tokenized() -> None:
    for name in (
        "dashboard/dashboard.js",
        "dashboard/home_v3.js",
        "industrial/industrial_visuals.js",
        "nutrition/nutrition_visuals.js",
        "nutrition/stock_visuals.js",
        "soil/soil_lab_visuals.js",
        "tissue/tissue_visuals.js",
        "water/water_lab_charts.js",
        "climate/climate_workspace.js",
        "climate/climate_overview.js",
        "climate/climate_visuals.js",
        "settings/settings_overview.js",
        "platform_layout.js",
    ):
        source = frontend_path(f"app/{name}").read_text(encoding="utf-8")
        assert not re.search(r"""['"]#[0-9a-fA-F]{6}['"]""", source), name
    settings = frontend_path("app/settings/settings-overview.css").read_text(encoding="utf-8")
    for accent in ("green", "cyan", "amber", "violet", "blue"):
        assert f'[data-accent="{accent}"]' in settings
        assert f"--accent: var(--ag-{accent});" in settings


def test_climate_has_one_runtime_stylesheet_and_shared_palette() -> None:
    markup = frontend_path("app/climate/workspace.html").read_text(encoding="utf-8")
    css = frontend_path("app/climate/climate-v4.css").read_text(encoding="utf-8")
    adaptive = frontend_path("styles/adaptive.css").read_text(encoding="utf-8")
    assert markup.count('href="app/climate/climate-v4.css') == 1
    assert 'href="styles/climate-atlas-skin.css' not in markup
    assert not (frontend_path("styles") / "climate-atlas-skin.css").exists()
    assert ".climate-workspace {" not in adaptive
    for token in ("background", "surface", "border", "climate", "focus", "touch-min", "card-radius"):
        assert f"var(--ag-{token})" in css
    overview = markup.split('<section id="climateV4"', 1)[1].split('<section id="climateDetailPanel"', 1)[0]
    assert not re.search(r"#[0-9a-fA-F]{6}\b", overview)


def test_nutrition_base_stylesheet_preserves_cascade_order() -> None:
    markup = frontend_path("index.html").read_text(encoding="utf-8")
    links = re.findall(r'<link rel="stylesheet" href="([^"?]+)(?:\?[^"]*)?"', markup)
    start = links.index("styles/base.css")
    fragment = frontend_path("app/nutrition/workspace.html").read_text(encoding="utf-8")
    assert fragment.count('href="app/nutrition/solver-base.css') == 1
    assert "app/nutrition/solver-base.css" not in links
    assert links[start : start + 3] == [
        "styles/base.css",
        "styles/base-locale.css",
        "styles/agrinest-palette.css",
    ]
    base = frontend_path("styles/base.css").read_text(encoding="utf-8")
    solver = frontend_path("app/nutrition/solver-base.css").read_text(encoding="utf-8")
    locale = frontend_path("styles/base-locale.css").read_text(encoding="utf-8")
    assert ".solver-workbench {" not in base
    assert ".solver-workbench {" in solver
    assert 'url("../fonts/InterVariable.woff2")' in locale
    assert 'url("../fonts/Vazirmatn-wght.woff2")' in locale
