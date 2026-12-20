import re
from pathlib import Path

from tests.frontend_assets import frontend_path


def test_climate_frontend_is_one_feature_package():
    root = frontend_path("app/climate")
    assert (root / "index.js").is_file()
    assert len(list(root.glob("climate_*.js"))) >= 13
    assert (root / "climate-v4.css").is_file()
    assert not list(frontend_path("app").glob("climate_*.js"))
    # Private catalog registration may compose several files under one owner.
    i18n = frontend_path("i18n")
    assert not list(i18n.glob("climate_*.js"))
    register = (i18n / "climate/i18n_register.js").read_text(encoding="utf-8")
    catalog = (i18n / "climate/climate_ui_catalog.js").read_text(encoding="utf-8")
    assert 'from "./climate_ui_catalog.js"' in register
    assert "registerMessages(bank1" in register
    assert 'from "./climate_ui_dashboard_messages.js"' in catalog
    assert 'from "./climate_ui_controls_messages.js"' in catalog
    assert not re.search(r'from "\./climate', (i18n / "runtime.js").read_text(encoding="utf-8"))
    adapter = (root / "climate_v4_messages.js").read_text(encoding="utf-8")
    assert 'from "../../i18n/runtime.js"' in adapter
    assert 'const full = "climateUi." + scope + "." + key' in adapter
    assert not (frontend_path("styles") / "climate-v4.css").exists()
    for path in root.glob("*.js"):
        for relative in re.findall(r'from\s+"(\.[^"]+)"', path.read_text(encoding="utf-8")):
            assert (path.parent / relative).is_file(), (path, relative)
    config = (Path(__file__).resolve().parents[1] / "pyproject.toml").read_text(encoding="utf-8")
    assert '"frontend/app/climate" = ["frontend/app/climate/*.js", "frontend/app/climate/*.css", "frontend/app/climate/*.html"]' in config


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
    dashboard = frontend_path("app/dashboard/dashboard.css").read_text(encoding="utf-8")
    assert "#climateOverviewMetrics" not in dashboard
    assert ".climate-zone-panel" not in dashboard


def test_climate_style_uses_shared_palette_and_font_contract():
    css = frontend_path("app/climate/climate-v4.css").read_text(encoding="utf-8")
    assert "font-family: var(--ag-font-latin)" in css
    base = frontend_path("styles/base.css").read_text(encoding="utf-8")
    assert "font-family: var(--app-locale-font)" in css
    assert "--app-locale-font: var(--ag-font-latin);" in base
    locale = frontend_path("styles/base-locale.css").read_text(encoding="utf-8")
    assert re.search(r":root:lang\(fa\)\s*\{[^}]*--app-locale-font:\s*var\(--ag-font-fa\)", locale)
    assert not re.search(r":root:lang\(fa\)\s*\{[^}]*--app-locale-font:", base)
    html = frontend_path("index.html").read_text(encoding="utf-8")
    assert html.count('href="styles/base-locale.css') == 1
    assert "font-family: inherit" in css
    assert not re.search(r"var\(--app-(?!locale-font\))", css)
    shared = frontend_path("styles/detail-workspaces.css").read_text(encoding="utf-8")
    assert ".climate-card" not in shared
    workspace = frontend_path("app/climate/climate_workspace.js").read_text(encoding="utf-8")
    palette = frontend_path("styles/agrinest-palette.css").read_text(encoding="utf-8")
    assert "--ag-type-size-13px: 13px;" in palette
    typography = frontend_path("app/typography.js").read_text(encoding="utf-8")
    assert 'import { canvasLabelFont } from "../typography.js";' in workspace
    assert 'ctx.font = canvasLabelFont(styles, "--ag-type-size-13px");' in workspace
    assert "return `${style.getPropertyValue(sizeToken).trim()} ${style.fontFamily}`;" in typography


def test_climate_has_one_runtime_boundary_and_navigation_contract():
    shell = frontend_path("app/shell.js").read_text(encoding="utf-8")
    overview = frontend_path("app/climate/climate_overview.js").read_text(encoding="utf-8")
    routes = frontend_path("app/climate/climate_routes.js").read_text(encoding="utf-8")
    html = frontend_path("app/climate/workspace.html").read_text(encoding="utf-8")
    assert html.count('id="climateModule"') == 1
    assert html.index('id="climateModule"') < html.index('id="climateV4"') < html.index('id="climateDetailPanel"')
    entry = frontend_path("app/climate/index.js").read_text(encoding="utf-8")
    assert "setClimateModuleView(document, mode, key)" in entry
    assert "climateDetailKeys" not in shell
    assert "setClimateModuleView" not in shell
    assert "data-module-name=\"climate\"" in html
    assert "data-module-route-entry=\"climate_routes.js\"" in html
    assert "export const detailRoutes" in routes
    assert 'from "./climate_routes.js"' in overview
    assert 'visible.add("climateTools")' in overview
    assert 'equipment: "climateEquipmentPanel"' in routes
    assert 'targets: "climateTargetsPanel"' in routes


def test_climate_cloud_is_composed_by_climate_adapter():
    repo = Path(__file__).resolve().parents[1]
    adapter = (repo / "api/climate/routes.py").read_text(encoding="utf-8")
    shared = (repo / "api/science_modules.py").read_text(encoding="utf-8")
    assert "feature_router.include_router(router)" in adapter
    assert "feature_router.include_router(cloud_router)" in adapter
    declaration = (repo / "api/climate/__init__.py").read_text(encoding="utf-8")
    assert "from .routes import DOMAIN_ROUTER" in declaration
    assert "owner.load_router()" in shared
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


def test_solar_day_contract_and_calibrated_response():
    from datetime import date

    import pytest
    from fastapi import FastAPI

    from api.climate import load_router
    from horticalc.science_reference.climate_core.photoperiod import SolarRequest, analyze_solar_day, sun_window

    app = FastAPI()
    app.include_router(load_router())
    assert "/climate/photoperiod/v1" in app.openapi()["paths"]
    day = "2026-12-16"
    payload = {"days": [{"day": day, "sunrise_min": 360, "sunset_min": 1080}], "zone": "A", "latitude": 32.8}
    request = SolarRequest(**payload, curve={"alpha": 0.05, "gross_max": 20, "dark_respiration": 2, "reference": "lab"})

    def sample(time, temp, light):
        return {
            "reading": {"timestamp": f"{day}T{time}:00+03:30", "air_temp_c": temp, "ppfd_umol_m2_s": light},
            "physics": {"air_vpd_kpa": 1},
        }

    result = analyze_solar_day(
        request,
        request.days[0],
        [sample("05:30", 5, 0), sample("06:00", 18, 400), sample("17:59", 29, 400), sample("18:00", 31, 0)],
    )
    assert result["day_max"][0] == 29 and result["night_min"][0] == 5
    assert result["counts"] == {"night": 2, "day": 2}
    assert result["points"][1]["gross_percent"] == 50 and result["points"][1]["net_umol_co2_m2_s"] == 8
    assert result["points"][-1]["net_umol_co2_m2_s"] == -2
    assert result["light"]["dli_mol_m2_day"] is None
    assert result["light"]["integrated_light_partial_mol_m2"] == pytest.approx(0.372)
    assert result["annual"]["short"]["minutes"] < 630 < 840 < result["annual"]["long"]["minutes"]
    assert sun_window(date(2026, 6, 21), 80, 0, 0)[2] == 1440
    assert sun_window(date(2026, 12, 21), 80, 0, 0)[2] == 0
    assert 720 < sun_window(date(2024, 3, 20), 0, 0, 0)[2] < 730
    for days in [[], [{"day": day}] * 2, [{"day": day, "sunrise_min": 330}], [{"day": day}] * 5]:
        with pytest.raises(ValueError):
            SolarRequest(days=days, zone="A", latitude=32, longitude=51, utc_minutes=210)


def test_solar_intervals_and_temperature_holdout():
    import math
    from datetime import datetime, timedelta

    import pytest

    from horticalc.science_reference.climate_core.photoperiod import SolarRequest, analyze_solar_day

    start = datetime.fromisoformat("2026-12-17T00:00:00+03:30")
    day = {"day": "2026-12-17"}
    options = {"days": [day], "zone": "validation", "latitude": 32.8, "longitude": 51.6, "utc_minutes": 210}
    calibrated = SolarRequest(
        **options, curve={"alpha": 0.1, "gross_max": 20, "dark_respiration": 10, "reference": "controlled test"}
    )

    def observe(i, light):
        return {
            "reading": {
                "timestamp": (start + timedelta(minutes=15 * i)).isoformat(),
                "air_temp_c": 20 + math.sin(i / 9),
                "ppfd_umol_m2_s": light,
            },
            "physics": {"air_vpd_kpa": 1},
        }

    rows = [observe(i, 400 if 24 <= i < 72 else 0) for i in range(96)]

    def run(request, data):
        return analyze_solar_day(request, request.days[0], data)

    result = run(calibrated, rows)
    assert result["light"]["net_positive_observed_hours"] == pytest.approx(12)
    assert result["compensation_ppfd"] == 200
    assert result["light"]["dli_mol_m2_day"] == pytest.approx(17.28)
    assert result["daylight_delta_from_longest_min"] < -180
    fit = result["temperature_backtest"]
    assert fit["holdout_pairs"] == 12 and fit["training_pairs"] == 81
    assert fit["mae_c"] < fit["persistence_mae_c"]
    # Reverse the trend repeatedly throughout the holdout, keeping training unchanged.
    for i, row in enumerate(rows[-12:]):
        row["reading"]["air_temp_c"] = 20 + (-1) ** i
    changed = run(calibrated, rows)["temperature_backtest"]
    assert changed["weight"] == fit["weight"] and not changed["improved"]
    sparse = run(calibrated, [rows[0], rows[24], rows[70]])
    assert sparse["temperature_backtest"] is None
    assert sparse["light"]["net_positive_observed_hours"] is None
    assert "net_positive_observed_hours" not in run(SolarRequest(**options), rows)["light"]
    assert run(calibrated, [observe(0, 200), observe(1, 200)])["light"]["net_positive_observed_hours"] == 0
