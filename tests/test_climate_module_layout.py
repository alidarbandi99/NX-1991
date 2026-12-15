import re
from pathlib import Path

from tests.frontend_assets import frontend_path


def test_climate_frontend_is_one_feature_package():
    root = frontend_path("app/climate")
    assert (root / "index.js").is_file()
    assert len(list(root.glob("climate_*.js"))) >= 13
    assert (root / "climate-v4.css").is_file()
    assert not list(frontend_path("app").glob("climate_*.js"))
    assert not list(frontend_path("i18n").glob("climate_*.js"))
    assert not (frontend_path("styles") / "climate-v4.css").exists()
    for path in root.glob("*.js"):
        for relative in re.findall(r'from\s+"(\.[^"]+)"', path.read_text(encoding="utf-8")):
            assert (path.parent / relative).is_file(), (path, relative)
    config = (Path(__file__).resolve().parents[1] / "pyproject.toml").read_text(encoding="utf-8")
    assert '"frontend/app/climate" = ["frontend/app/climate/*.js", "frontend/app/climate/*.css"]' in config


def test_climate_scientific_resources_and_adapters_are_local():
    repo = Path(__file__).resolve().parents[1]
    core = repo / "src/horticalc/science_reference/climate_core"
    assert (core / "journal.py").is_file()
    assert (core / "climate_reference_bank.json").is_file()
    assert not (core.parent / "climate_reference_bank.json").exists()
    assert not (repo / "src/horticalc/climate_journal.py").exists()
    assert (repo / "api/climate/__init__.py").is_file()
    assert (repo / "api/climate/cloud.py").is_file()
    assert not (repo / "api/climate.py").exists()
    assert not (repo / "api/climate_cloud.py").exists()
    config = (repo / "pyproject.toml").read_text(encoding="utf-8")
    assert '"horticalc.science_reference.climate_core" = ["*.json"]' in config


def test_retired_climate_dialog_has_no_runtime_styles():
    for path in frontend_path("styles").glob("*.css"):
        css = path.read_text(encoding="utf-8")
        assert "#climateDialog" not in css, path
        assert ".climate-overview" not in css, path
    dashboard = frontend_path("styles/dashboard.css").read_text(encoding="utf-8")
    assert "#climateOverviewMetrics" not in dashboard
    assert ".climate-zone-panel" not in dashboard


def test_climate_style_uses_shared_palette_and_font_contract():
    css = frontend_path("app/climate/climate-v4.css").read_text(encoding="utf-8")
    assert "font-family: var(--ag-font-latin)" in css
    assert "font-family: var(--ag-font-fa)" in css
    assert "font-family: inherit" in css
    assert not re.search(r"var\(--app-", css)
    shared = frontend_path("styles/detail-workspaces.css").read_text(encoding="utf-8")
    assert ".climate-card" not in shared
    workspace = frontend_path("app/climate/climate_workspace.js").read_text(encoding="utf-8")
    assert 'ctx.font = `13px ${styles.fontFamily}`' in workspace
