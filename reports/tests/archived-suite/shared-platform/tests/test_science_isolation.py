"""Guard the independent scientific tools against inter-module coupling."""

import ast
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def _check_numeric_file_boundary(owner, filename, report_name):
    ui = (ROOT / "frontend/app" / owner / filename).read_text(encoding="utf-8")
    main = (ROOT / "frontend/app/main.js").read_text(encoding="utf-8")
    nutrition = (ROOT / "frontend/app/nutrition/nutrition_water_view.js").read_text(encoding="utf-8")
    assert "window.confirm(batchLabel" in ui
    assert 'numericDocument(' in ui and '"element-batch-credit-v1", "grams"' in ui
    assert report_name in ui
    assert 'for (const owner of ["soil", "tissue"])' in nutrition
    assert 'toggle.setAttribute("aria-checked","false")' in nutrition
    assert "group.hidden = true" in nutrition
    assert "if (!check.checked)" in nutrition
    assert "readBatchCredits(JSON.parse(contents))" in nutrition
    assert "solver.previewBudget(evidence)" in nutrition
    for forbidden in ("applyNutrientSolution", "runSolve", '"/solve"', "setTissueContext", "setSoilContext", "onNutritionContext"):
        assert forbidden not in ui + main
    assert 'from "../nutrition/' not in ui
    assert 'from "./' + owner + '/' not in main


def test_plant_tissue_has_only_opt_in_read_only_context():
    _check_numeric_file_boundary("tissue", "plant_tissue.js", "tissue-batch-credit.json")
    mobile = (ROOT / "frontend/app/tissue/tissue_mobile.js").read_text(encoding="utf-8")
    for forbidden in ("tissueApply", "onApply", "applyNutrientSolution", "runSolve", "/solve", "/soil-test", "/climate/", "setTissueContext"):
        assert forbidden not in mobile


def test_soil_has_only_opt_in_read_only_context():
    _check_numeric_file_boundary("soil", "soil_workspace.js", "soil-batch-credit.json")
    for owner, panel in (("tissue", "plantTissueDialog"), ("soil", "soilTestDialog")):
        html = (ROOT / "frontend/app" / owner / "workspace.html").read_text(encoding="utf-8")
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
    from api.climate.routes import router as climate_router
    from api.climate.cloud import router as cloud_router
    from api.soil_lab.routes import router as soil_router
    from api.water_lab.routes import router as water_router

    owners = {
        "api.soil_lab.routes": (soil_router, "/soil-test/"),
        "api.water_lab.routes": (water_router, "/water-test/"),
        "api.climate.routes": (climate_router, "/climate/"),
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
    from api.industrial.routes import router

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
        "/stock-solutions/acid-feedback/trace",
        "/stock-solutions/acid-feedback/manual-replay",
        "/stock-solutions/industrial-runtime/injection-rehearsal",
        "/stock-solutions/industrial-runtime/numeric-handoff",
        "/stock-solutions/industrial-runtime/observation-review",
        "/stock-solutions/industrial-runtime/volume-review",
    }
    expected_methods = {path: {"POST"} for path in expected}
    expected_methods["/stock-solutions/industrial-runtime/capabilities"] = {"GET"}
    assert {route.path for route in router.routes} == set(expected_methods)
    assert len(router.routes) == len(expected_methods)
    schema = app.openapi()["paths"]
    for route in router.routes:
        assert route.endpoint.__module__ == "api.industrial.routes"
        assert route.methods == expected_methods[route.path]
        for method in route.methods:
            assert method.lower() in schema[route.path]
    source = (ROOT / "api/app.py").read_text(encoding="utf-8")
    for path, methods in expected_methods.items():
        for method in methods:
            assert f'@app.{method.lower()}("{path}")' not in source
