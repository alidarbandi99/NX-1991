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
        "frontend/app/acid_compact_editor.js",
        "frontend/app/farmer_preparation_report.js",
        "frontend/app/nutrition_overview.js",
        "frontend/app/stocks.js",
        "src/horticalc/stock_solutions.py",
        "frontend/app/shell.js",
        "frontend/app/settings.js",
        "src/horticalc/measured_water.py",
        "src/horticalc/validation.py",
        "src/horticalc/modbus_read.py",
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
