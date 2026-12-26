"""Static audit regression; no scientific or industrial dispatch is involved."""

import ast
import re
import importlib.util
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location(
    "nutrition_architecture_audit", ROOT / "scripts/audit_nutrition_architecture.py"
)
assert SPEC is not None and SPEC.loader is not None
AUDIT = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(AUDIT)


def test_scoped_nutrition_owners_include_acid_water_and_shared_controls():
    for path in (
        "frontend/app/nutrition/acid_compact_editor.js",
        "frontend/app/nutrition/farmer_preparation_report.js",
        "frontend/app/nutrition/nutrition_overview.js",
        "frontend/app/nutrition/stocks.js",
        "src/horticalc/nutrition/stock_solutions.py",
        "frontend/app/shell.js",
        "frontend/app/settings/settings.js",
        "src/horticalc/nutrition/measured_water.py",
        "src/horticalc/nutrition/validation.py",
        "src/horticalc/industrial/modbus_read.py",
        "src/horticalc/paths.py",
        "frontend/app/api.js",
        "frontend/request_gate.js",
        "frontend/runtime/client.js",
        "frontend/app/nutrition/nutrition_profile_state.js",
        "frontend/app/nutrition/inventory_controls.js",
        "frontend/app/nutrition/solver_presentation.js",
        "frontend/app/nutrition/nutrient_display.js",
        "frontend/app/soil/soil_workspace.js",
        "frontend/app/tissue/tissue_request.js",
        "frontend/app/nutrition/api_v1.js",
        "frontend/app/industrial/api_v1.js",
        "frontend/app/settings/api_v1.js",
        "frontend/runtime/json.js",
        "frontend/i18n/dom_bindings.js",
    ):
        assert (ROOT / path).is_file(), path
        assert AUDIT.SCOPE.search(path), path


def test_relative_module_audit_detects_missing_module_not_member():
    tree = ast.parse("from .existing import function_name\nfrom .missing import value\nfrom . import existing\n")
    known = {"horticalc", "horticalc.existing", "horticalc.example"}
    assert AUDIT.unresolved_relative_python_modules(tree, "horticalc.example", False, known) == [
        "horticalc.missing",
    ]


def test_central_nutrition_message_catalogue_has_six_complete_locales():
    folder = ROOT / "frontend/i18n/nutrition"
    index = (folder / "nutrition_workspace_messages.js").read_text(encoding="utf-8")
    imports = re.findall(r'import (\w+) from "\./(nutrition_workspace_\w+.js)";', index)
    exported = re.search(r"export default \{([^}]+)\}", index)
    assert exported and len(imports) == 6
    assert {key.strip() for key in exported[1].split(",")} == {key for key, _ in imports}
    for locale, filename in imports:
        assert filename == f"nutrition_workspace_{locale}.js"
    result = AUDIT.catalogue_coverage({key: AUDIT.json_export_catalogue(folder / path)
                                       for key, path in imports})
    assert result["reference_keys"] > 0
    assert not result["missing_locales"]
    assert not result["unexpected_locales"]
    for row in result["coverage"].values():
        assert row["keys"] == result["reference_keys"]
        assert not row["missing"]
        assert not row["extra"]
        assert not row["blank"]


def test_formula_bank_inventory_reports_changes_and_additions_separately(tmp_path):
    shipped = tmp_path / "data/nutrient_solutions"
    fixture = tmp_path / "tests/fixtures/legacy_catalogue/data/nutrient_solutions"
    shipped.mkdir(parents=True)
    fixture.mkdir(parents=True)
    for name, original, current in (
        ("same.yml", "same", "same"),
        ("changed.yml", "old", "new"),
        ("missing.yml", "old", None),
        ("added.yml", None, "new"),
    ):
        if original is not None:
            (fixture / name).write_text(original, encoding="utf-8")
        if current is not None:
            (shipped / name).write_text(current, encoding="utf-8")
    assert AUDIT.formula_bank_inventory(tmp_path) == {
        "shipped_count": 3,
        "historical_fixture_count": 3,
        "historical_missing_from_shipped": ["missing.yml"],
        "shipped_additions": ["added.yml"],
        "identical_historical_files": 1,
        "changed_historical_files": ["changed.yml"],
    }


def test_controller_inventory_resolves_domain_adapters():
    root = ROOT / "frontend/app"
    result = AUDIT.nutrition_controller_inventory(ROOT, sorted(root.rglob("*.js")))
    assert not result["missing_client_exports"]
    assert not result["duplicate_client_exports"]
    for method, domain, verb, route in [
        ("solve", "nutrition", "POST", "/solve"),
        ("planStocks", "nutrition", "POST", "/stock-solutions/plan"),
        ("persistPreferences", "settings", "PUT", "/preferences"),
    ]:
        method = domain + "." + method
        assert result["client_method_owners"][method] == [f"frontend/app/{domain}/api_v1.js"]
        rows = result["client_methods"][method]
        assert [(row["method"], row["path"]) for row in rows] == [(verb, route)]
        assert len(rows[0]["server_owners"]) == 1
        assert any(call["method"] == method and call["unique_server_owner"] for call in result["named_api_calls"])


def test_controller_inventory_exposes_missing_and_duplicate_exports(tmp_path):
    for name in (
        "api/app.py",
        "api/industrial/__init__.py",
        "api/nutrition/__init__.py",
        "frontend/app/nutrition/api_v1.js",
        "frontend/app/industrial/api_v1.js",
        "frontend/app/api.js",
    ):
        path = tmp_path / name
        path.parent.mkdir(exist_ok=True, parents=True)
        path.write_text("", encoding="utf-8")
    app = tmp_path / "frontend/app"
    (app / "api.js").write_text(
        'export { solve, missing } from "./nutrition/api_v1.js";\n'
        'export { another as solve } from "./industrial/api_v1.js";\n',
        encoding="utf-8",
    )
    for domain, method in (("nutrition", "solve"), ("industrial", "another")):
        (app / domain / "api_v1.js").write_text(
            f'export const {method} = () => postJson("/solve", {{}});\n', encoding="utf-8"
        )
    result = AUDIT.nutrition_controller_inventory(tmp_path, [])
    assert result["missing_client_exports"] == [{"file": "frontend/app/nutrition/api_v1.js", "name": "missing"}]
    assert result["duplicate_client_exports"] == {
        "solve": ["frontend/app/nutrition/api_v1.js", "frontend/app/industrial/api_v1.js"]
    }
