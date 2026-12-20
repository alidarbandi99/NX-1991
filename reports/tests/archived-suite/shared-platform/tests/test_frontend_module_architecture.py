from __future__ import annotations

import json
import re
from pathlib import Path

from tests.frontend_assets import frontend_app_sources, read_frontend_file

FEATURES = {"calculator", "editor", "history", "profiles", "settings", "shell", "solver", "stocks", "water"}


def _feature_path(feature: str) -> str:
    if feature == "settings":
        return "settings/settings.js"
    if feature == "shell":
        return feature + ".js"
    return ("industrial/" if feature == "stocks" else "nutrition/") + feature + ".js"


def _imports(source: str) -> set[str]:
    return set(re.findall(r'from\s+"\.\.?/([^"?]+\.js)"', source))


def _owner_entries():
    root = Path(__file__).resolve().parents[1] / "frontend"
    manifest = json.loads((root / "workspace-startup.json").read_text())
    assert manifest["schema"] == 2
    assert set(manifest["domains"]) == set(manifest["owners"])
    assert set(manifest["owners"]) == {"atlas", "climate", "dashboard", "industrial",
                                       "nutrition", "settings", "soil", "tissue", "water"}
    return root, manifest["owners"]


def test_feature_modules_export_controller_factories_without_feature_imports() -> None:
    root, owners = _owner_entries()
    for owner, spec in owners.items():
        folder = root / "app" / owner
        entry = folder / spec["declaration"]["data-module-entry"]
        assert entry.is_file()
        assert "export function register(" in entry.read_text()
        assert (folder / "workspace.html").is_file()
        for source in folder.rglob("*.js"):
            for relative in re.findall(r'from\s+["\'](\.[^"\']+\.js)["\']', source.read_text()):
                target = (source.parent / relative).resolve()
                assert target.is_file(), (source, relative)
                app = root / "app"
                if target.is_relative_to(app):
                    parts = target.relative_to(app).parts
                    assert parts[0] not in owners or parts[0] == owner, (source, target)


def test_main_is_the_only_composition_root() -> None:
    root, owners = _owner_entries()
    main = read_frontend_file("app/main.js")
    discovery = read_frontend_file("app/science_modules.js")
    for owner in owners:
        assert not re.search(r'from\s+["\']\./' + owner + '/', main + discovery)
    assert 'from "./science_modules.js"' in main
    assert "mountDiscoveredWorkspaces" in main
    assert "import(url.href)" in discovery and "register" in discovery
    assert "window.Horticalc" not in main
    assert "window.HORTICALC" not in main


def test_api_transport_has_no_dom_or_feature_dependency() -> None:
    for path in ("app/api.js", "runtime/json.js", "runtime/external.js"):
        _assert_transport_boundary(read_frontend_file(path))


def _assert_transport_boundary(api: str) -> None:
    assert "document." not in api
    assert "querySelector" not in api
    assert not (_imports(api) & ({_feature_path(f) for f in FEATURES} | {f"{f}.js" for f in FEATURES}))


def test_removed_global_state_and_monolith_stay_removed() -> None:
    assert "app/state.js" not in frontend_app_sources()
    assert "app/app.js" not in frontend_app_sources()
    combined = "\n".join(read_frontend_file(path) for path in frontend_app_sources())
    assert "window.HorticalcRequestGate" not in combined
    assert "window.HorticalcI18n" not in combined
    assert "window.HORTICALC_I18N" not in combined


def test_frontend_avoids_object_has_own_for_older_webviews() -> None:
    combined = "\n".join(read_frontend_file(path) for path in frontend_app_sources())

    assert "Object.hasOwn(" not in combined
