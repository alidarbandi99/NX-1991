"""Static audit regression; no scientific or industrial dispatch is involved."""

import ast
import importlib.util
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location("nutrition_architecture_audit", ROOT / "scripts/audit_nutrition_architecture.py")
assert SPEC is not None and SPEC.loader is not None
AUDIT = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(AUDIT)


def test_scoped_nutrition_owners_include_acid_water_and_shared_controls():
    for path in (
        "frontend/app/industrial/acid_compact_editor.js",
        "frontend/app/nutrition/farmer_preparation_report.js",
        "frontend/app/nutrition/nutrition_overview.js",
        "frontend/app/industrial/stocks.js",
        "src/horticalc/industrial/stock_solutions.py",
        "frontend/app/shell.js",
        "frontend/app/settings/settings.js",
        "src/horticalc/nutrition/measured_water.py",
        "src/horticalc/validation.py",
        "src/horticalc/industrial/modbus_read.py",
        "src/horticalc/paths.py",
        "frontend/app/api.js",
        "frontend/request_gate.js",
        "frontend/runtime/client.js",
        "frontend/app/form_draft.js",
        "frontend/app/nutrition/inventory_controls.js",
        "frontend/app/science_context_view.js",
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
    result = AUDIT.nutrition_catalogue_coverage(ROOT)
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
