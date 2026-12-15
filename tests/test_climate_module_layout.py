import re
from pathlib import Path

from tests.frontend_assets import frontend_path


def test_climate_frontend_is_one_feature_package():
    root = frontend_path("app/climate")
    assert (root / "index.js").is_file()
    assert len(list(root.glob("climate_*.js"))) >= 13
    assert (root / "climate-v4.css").is_file()
    assert not list(frontend_path("app").glob("climate_*.js"))
    # Climate behaviour stays in its feature package; translation data belongs
    # to the shared six-locale catalogue, with exactly one climate catalogue.
    i18n = frontend_path("i18n")
    assert {path.name for path in i18n.glob("climate_*.js")} == {"climate_ui_messages.js"}
    runtime = (i18n / "runtime.js").read_text(encoding="utf-8")
    assert runtime.count('from "./climate_ui_messages.js"') == 1
    assert "...climateUiMessages[locale]" in runtime
    adapter = (root / "climate_v4_messages.js").read_text(encoding="utf-8")
    assert 'from "../../i18n/runtime.js"' in adapter
    assert 'const full = "climateUi." + scope + "." + key' in adapter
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
    assert "ctx.font = `13px ${styles.fontFamily}`" in workspace


def test_climate_has_one_runtime_boundary_and_navigation_contract():
    shell = frontend_path("app/shell.js").read_text(encoding="utf-8")
    overview = frontend_path("app/climate/climate_overview.js").read_text(encoding="utf-8")
    routes = frontend_path("app/climate/climate_routes.js").read_text(encoding="utf-8")
    html = frontend_path("index.html").read_text(encoding="utf-8")
    assert html.count('id="climateModule"') == 1
    assert html.index('id="climateModule"') < html.index('id="climateV4"') < html.index('id="climateDetailPanel"')
    assert "new Set(climateDetailKeys)" in shell
    assert "setClimateModuleView(document, mode, currentDetail)" in shell
    assert "export const detailRoutes" in routes
    assert 'from "./climate_routes.js"' in overview
    assert 'visible.add("climateTools")' in overview
    assert 'equipment: "climateEquipmentPanel"' in routes
    assert 'targets: "climateTargetsPanel"' in routes


def test_climate_cloud_is_composed_by_climate_adapter():
    repo = Path(__file__).resolve().parents[1]
    adapter = (repo / "api/climate/__init__.py").read_text(encoding="utf-8")
    shared = (repo / "api/science_modules.py").read_text(encoding="utf-8")
    assert "feature_router.include_router(router)" in adapter
    assert "feature_router.include_router(cloud_router)" in adapter
    assert "from api.climate import feature_router as climate_router" in shared
    assert "api.climate.cloud" not in shared


def test_manual_numeric_input_contract_matches_core():
    from horticalc.science_reference.climate_core.manual_entry import ManualClimateReading

    contract = frontend_path("app/climate/climate_shared_context.js").read_text(encoding="utf-8")
    fields = contract.split("Object.freeze([", 1)[1].split("]);", 1)[0]
    keys = re.findall(r'\["([a-z0-9_]+)", "[^"]+"\]', fields)
    assert len(keys) == len(set(keys)) == 17
    assert keys[:2] == ["air_temp_c", "rh_percent"]
    assert all(key in ManualClimateReading.model_fields for key in keys)
    assert ManualClimateReading.model_fields["air_temp_c"].is_required()
    assert ManualClimateReading.model_fields["rh_percent"].is_required()
    assert all(not ManualClimateReading.model_fields[key].is_required() for key in keys[2:])


def test_outdoor_ppfd_and_catalog_without_invented_reference():
    from horticalc.science_reference.climate_core.manual_entry import ManualClimateReading, analyze_manual
    from horticalc.science_reference.climate_core.reference_bank import reference_bank

    reading = ManualClimateReading(
        timestamp="2026-12-15T12:00:00+00:00",
        zone_id="A",
        air_temp_c=25.0,
        rh_percent=62.0,
        ppfd_umol_m2_s=420.0,
        outside_ppfd_umol_m2_s=960.0,
        crop="rose",
        period="day",
    )
    report = analyze_manual(reading)
    assert report["light_snapshot"]["outside"]["method"] == "measured"
    assert report["light_snapshot"]["inside_outside_ppfd_ratio_percent"] == 43.75
    assert "rose" in reference_bank()["crop_catalog"]
    assert report["expert"]["diagnoses"] == []
