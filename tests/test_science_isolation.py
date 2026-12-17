"""Guard the independent scientific tools against inter-module coupling."""

import ast
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def test_plant_tissue_has_only_opt_in_read_only_context():
    ui = (ROOT / "frontend/app/tissue/plant_tissue.js").read_text(encoding="utf-8")
    main = (ROOT / "frontend/app/main.js").read_text(encoding="utf-8")
    html = (ROOT / "frontend/index.html").read_text(encoding="utf-8")
    mobile = (ROOT / "frontend/app/tissue/tissue_mobile.js").read_text(encoding="utf-8")
    assert "tissueApply" not in ui + html + mobile
    assert "onApply" not in ui + mobile
    assert "const readApi = Object.freeze({ getJson: api.getJson });" in main
    assert "const scienceApi = Object.freeze({ ...readApi, postJson: api.postJson });" in main
    # The only extra dependency is workspace navigation; the nutrition context
    # remains opt-in and read-only. Check the complete actual wiring.
    assert (
        "mountPlantTissue({ api: scienceApi, i18n, onNutritionContext: solver.setTissueContext, "
        'onDiagnosis: dashboard.onTissue, onNavigate: detail => shell.show("tissue", '
        '{ detail, scroll: false }), onBack: () => shell.back("tissue") });'
    ) in main
    for forbidden in ("applyNutrientSolution", "runSolve", "/solve", "/soil-test", "/climate/", "setTissueContext"):
        assert forbidden not in mobile
    assert "linkEnabled.checked = false" in ui
    assert 'id="tissueNutritionEnabled" type="checkbox"' in html
    assert 'id="tissueNutritionEnabled" type="checkbox" checked' not in html
    assert "applyNutrientSolution" not in ui
    assert "runSolve" not in ui
    assert "/solve" not in ui
    assert "/soil-test" not in ui
    assert "/climate/" not in ui


def test_soil_has_only_opt_in_read_only_context():
    ui = (ROOT / "frontend/app/soil/soil_workspace.js").read_text(encoding="utf-8")
    composition = (ROOT / "frontend/app/science_modules.js").read_text(encoding="utf-8")
    assert "mountSoilWorkspace(" in composition
    assert "mountClimateWorkspace(" in composition
    assert "mountClimateWorkspace" not in ui
    assert "/climate/" not in ui
    main = (ROOT / "frontend/app/main.js").read_text(encoding="utf-8")
    html = (ROOT / "frontend/index.html").read_text(encoding="utf-8")
    assert "const readApi = Object.freeze({ getJson: api.getJson });" in main
    assert "const scienceApi = Object.freeze({ ...readApi, postJson: api.postJson });" in main
    assert (
        "mountScienceModules({ api: scienceApi, i18n, onNutritionContext: solver.setSoilContext, "
        "onClimateReading: dashboard.onReading, onClimateProfiles: dashboard.onClimateProfiles, "
        'onSoilReport: dashboard.onSoil, onSoilNavigate: (detail, options) => shell.show("soil", '
        '{ detail, ...options }), onSoilBack: () => shell.back("soil"), '
        'onClimateNavigate: (detail, options) => shell.show("climate", '
        '{ detail, ...options }), onClimateBack: () => shell.back("climate") });'
    ) in main
    assert "linkEnabled.checked = false" in ui
    assert 'id="soilNutritionEnabled" type="checkbox"' in html
    assert 'id="soilNutritionEnabled" type="checkbox" checked' not in html
    assert "/solve" not in ui
    assert "applyNutrientSolution" not in ui
    assert "runSolve" not in ui
    for panel in ("plantTissueDialog", "soilTestDialog"):
        assert html.count(f'id="{panel}"') == 1
        assert f'<dialog id="{panel}"' not in html


def test_import_boundaries():
    folders = ROOT / "src/horticalc/science_reference"
    sources = {
        "soil": list((ROOT / "src/horticalc/soil").glob("*.py")) + list(folders.glob("soil_*.py")),
        "climate": list((folders / "climate_core").glob("*.py")),
        "tissue": [
            ROOT / "src/horticalc/tissue" / name
            for name in ("plant_tissue.py", "tissue_diagnosis.py", "tissue_balance.py")
        ],
    }
    blocked = {
        "soil": (
            "climate_core",
            "plant_tissue",
            "tissue_diagnosis",
            "tissue_balance",
            "horticalc.core",
            "horticalc.nutrition.solver",
        ),
        "climate": (
            "soil_",
            "plant_tissue",
            "tissue_diagnosis",
            "tissue_balance",
            "horticalc.core",
            "horticalc.nutrition.solver",
        ),
        "tissue": ("soil_", "climate_core", "horticalc.core", "horticalc.nutrition.solver"),
    }
    for domain, paths in sources.items():
        assert paths
        for path in paths:
            for node in ast.walk(ast.parse(path.read_text(encoding="utf-8"))):
                imports = []
                if isinstance(node, ast.Import):
                    imports = [alias.name for alias in node.names]
                elif isinstance(node, ast.ImportFrom):
                    imports = [node.module or ""]
                assert not any(token in name for name in imports for token in blocked[domain]), path


def test_science_http_adapters_have_single_domain_owners():
    from api.app import app
    from api.climate import router as climate_router
    from api.climate.cloud import router as cloud_router
    from api.soil_lab import router as soil_router
    from api.water_lab import router as water_router

    owners = {
        "api.soil_lab": (soil_router, "/soil-test/"),
        "api.water_lab": (water_router, "/water-test/"),
        "api.climate": (climate_router, "/climate/"),
        "api.climate.cloud": (cloud_router, "/climate/cloud/"),
    }
    seen = set()
    schema = app.openapi()["paths"]
    for owner, (router, prefix) in owners.items():
        assert router.routes
        for route in router.routes:
            assert route.path.startswith(prefix)
            assert route.endpoint.__module__ == owner
            for method in route.methods:
                identity = (route.path, method)
                assert identity not in seen
                seen.add(identity)
                assert method.lower() in schema[route.path]
    assert ("/soil-test/schema", "GET") in seen
    assert ("/water-test/diagnose", "POST") in seen
    assert ("/climate/manual-reading", "POST") in seen


def test_industrial_http_routes_have_single_owner():
    from api.app import app
    from api.industrial import router

    expected = {
        "/stock-solutions/equipment-profile/validate",
        "/stock-solutions/modbus/connection-probe",
        "/stock-solutions/modbus/monitor",
        "/stock-solutions/modbus/read-preview",
        "/stock-solutions/gateway/windows-receipt-probe",
        "/stock-solutions/gateway/simulation-request",
        "/stock-solutions/gateway/review",
        "/stock-solutions/gateway/accept",
        "/stock-solutions/flowmeter/convert",
        "/stock-solutions/migrate-settings",
    }
    expected_methods = {path: {"POST"} for path in expected}
    expected_methods["/schema/acid-bank"] = {"GET"}
    assert {route.path for route in router.routes} == set(expected_methods)
    assert len(router.routes) == len(expected_methods)
    schema = app.openapi()["paths"]
    for route in router.routes:
        assert route.endpoint.__module__ == "api.industrial"
        assert route.methods == expected_methods[route.path]
        for method in route.methods:
            assert method.lower() in schema[route.path]
    source = (ROOT / "api/app.py").read_text(encoding="utf-8")
    for path, methods in expected_methods.items():
        for method in methods:
            assert f'@app.{method.lower()}("{path}")' not in source
