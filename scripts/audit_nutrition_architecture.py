"""Read-only architecture inventory; candidates require review, not automatic deletion."""

from __future__ import annotations

import argparse
import ast
import builtins
import csv
import hashlib
import importlib.util
import json
import re
import subprocess
import symtable
from collections import Counter, defaultdict
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SCOPE = re.compile(
    r"(^|/)(?:solver|nutrition|nutrient|stock|solution|injection|industrial|farmer_report|"
    r"recommendation|lab_nutrition|material_quality|core(?:\.py|$)|chemistry(?:\.py|$)|ec(?:\.py|$)|"
    r"data_io(?:\.py|$)|water_evidence|inventory_uncertainty|priority_solver|snapshot_identity|"
    r"browser_catalogue_storage|fertilizer_(?:migration|identity|picker)|history(?:\.js|$)|"
    r"storage(?:\.js|$)|formatting(?:\.js|$)|units(?:\.js|\.py|$)|report_(?:export|pages)|"
    r"app\.py|nutrition_payload|browser_transport|runtime\.js|catalogs\.js|structured_labels\.js|"
    r"agrinest-palette\.css|profiles\.js|crop_profile|workspace_routes|settings_routes|"
    r"farmer_stock_settings|fertilizer_controls|equipment_profile|"
    r"flowmeter_conversion|sensor_monitor|virtual_wired|ble_gateway|farmer_preparation_report|"
    r"acid_|measured_water|metrics\.py|modbus_read|sluijsmann|validation\.py|"
    r"calculator(?:_report)?\.js|constants\.js|dom\.js|editor\.js|element_lookup\.js|"
    r"main\.js|panel\.js|platform_layout\.js|report_visuals\.js|scaling\.js|"
    r"settings(?:_backup|_overview)?\.js|shell\.js|typography\.js|water\.js|"
    r"fertilizer_labels|fa_formula_names|preparation_labels|"
    r"api\.js|request_gate\.js|runtime/client\.js|combobox\.js|form_draft\.js|inventory_controls\.js|"
    r"crop_suggestions\.js|solver_lab_view\.js|api_v1\.js|runtime/json\.js|download\.js|notifications\.js|workspace_help\.js|"
    r"locale_columns\.js|dom_bindings\.js|paths\.py)"
)
JS_IMPORT = re.compile(r"""(?:\bfrom\s*|\bimport\s*(?:\(\s*)?)[\"'](\.[^\"']+)[\"']""")
JS_FUNCTION = re.compile(r"\b(?:async\s+)?function\s+([A-Za-z_$][\w$]*)\s*\(")
IDENTIFIER = re.compile(r"\b[A-Za-z_]\w*\b")
FUNCTIONS = (ast.FunctionDef, ast.AsyncFunctionDef)
IMPLICIT_GLOBALS = {
    "__name__",
    "__file__",
    "__package__",
    "__path__",
    "__spec__",
    "__loader__",
    "__builtins__",
    "__cached__",
    "__annotations__",
    "__doc__",
}


DOMAIN_SEEDS = {
    "calculation": (
        "src/horticalc/nutrition/nutrition_calculation.py",
        "src/horticalc/nutrition/solution_inventory.py",
    ),
    "chemistry": (
        "src/horticalc/nutrition/chemistry.py",
        "src/horticalc/nutrition/nutrient_conversion.py",
        "src/horticalc/nutrition/solution_equilibrium.py",
        "src/horticalc/nutrition/solution_chemistry.py",
        "src/horticalc/nutrition/ec.py",
    ),
    "solver": (
        "src/horticalc/nutrition/solver.py",
        "src/horticalc/nutrition/solver_strategies.py",
        "src/horticalc/nutrition/solver_problem.py",
        "src/horticalc/nutrition/solver_result.py",
        "src/horticalc/nutrition/solver_variants.py",
        "src/horticalc/nutrition/priority_solver.py",
        "src/horticalc/nutrition/recommendation.py",
    ),
    "water_ro": (
        "src/horticalc/nutrition/nutrition_water.py",
        "src/horticalc/water_evidence.py",
        "frontend/app/nutrition/water.js",
        "frontend/app/nutrition/nutrition_water_payload.js",
    ),
    "formula_bank": (
        "data/nutrient_solutions",
        "src/horticalc/nutrition/nutrient_profiles.py",
        "src/horticalc/paths.py",
        "src/horticalc/nutrition/data_io.py",
        "frontend/app/nutrition/profiles.js",
        "frontend/app/crop_profile_metadata.js",
    ),
    "fertilizer_bank": (
        "data/nutrition/fertilizers.csv",
        "src/horticalc/nutrition/data_io.py",
        "src/horticalc/nutrition/material_quality.py",
        "frontend/app/nutrition/fertilizer_picker.js",
        "frontend/app/nutrition/fertilizer_identity.js",
    ),
    "traditional": (
        "src/horticalc/nutrition/nutrition_calculation.py",
        "frontend/app/nutrition/calculator.js",
    ),
    "direct_preparation": (
        "src/horticalc/industrial/stock_solutions.py",
        "frontend/app/nutrition/nutrition_preparation_view.js",
        "frontend/app/industrial/farmer_stock_settings.js",
    ),
    "multi_tank": (
        "src/horticalc/industrial/stock_models.py",
        "src/horticalc/industrial/stock_allocation.py",
        "src/horticalc/industrial/stock_delivery_balance.py",
        "frontend/app/industrial/stocks.js",
    ),
    "acid_compatibility": (
        "src/horticalc/industrial/stock_acid.py",
        "src/horticalc/industrial/stock_compatibility.py",
        "src/horticalc/industrial/stock_solubility.py",
        "frontend/app/industrial/stock_acid_model.js",
    ),
    "industrial_injection": (
        "src/horticalc/industrial/stock_injection.py",
        "src/horticalc/industrial/injection_control.py",
        "src/horticalc/industrial/injection_session.py",
        "frontend/app/industrial/nutrition_industrial.js",
    ),
    "plc_safety": (
        "src/horticalc/industrial/industrial_control.py",
        "src/horticalc/industrial/industrial_monitor.py",
        "src/horticalc/industrial/injection_gateway.py",
        "src/horticalc/industrial/injection_equipment.py",
        "api/industrial/__init__.py",
    ),
    "persistence": (
        "src/horticalc/nutrition/data_io.py",
        "src/horticalc/nutrition/solver_history.py",
        "src/horticalc/snapshot_identity.py",
        "frontend/app/storage.js",
        "frontend/app/nutrition/history.js",
    ),
    "six_locales": (
        "frontend/i18n/nutrition/nutrition_workspace_messages.js",
        "frontend/i18n/catalogs.js",
        "frontend/i18n/runtime.js",
    ),
    "palette_typography": (
        "frontend/styles/agrinest-palette.css",
        "frontend/app/typography.js",
    ),
    "report_formatting": (
        "frontend/app/formatting.js",
        "frontend/app/nutrition/solver_printable.js",
        "frontend/app/farmer_report_format.js",
        "frontend/app/nutrition/nutrition_report_content.js",
        "frontend/app/report_export.js",
    ),
    "navigation_settings": (
        "frontend/app/nutrition/nutrition_routes.js",
        "frontend/app/settings/settings_routes.js",
        "frontend/app/industrial/industrial_routes.js",
        "frontend/app/settings/settings.js",
        "frontend/app/shell.js",
    ),
    "controllers_ui": (
        "frontend/app/nutrition/nutrition_overview.js",
        "frontend/app/nutrition/solver.js",
        "frontend/app/industrial/stocks.js",
        "frontend/app/dom.js",
        "api/app.py",
        "api/nutrition_payload.py",
        "api/nutrition/payload_v1.py",
        "api/industrial/payload_v1.py",
    ),
}


REVIEWED_OWNERS = {
    "scientific_chemistry": {
        "horticalc.nutrition.nutrition_calculation": ("compute_solution", "CalcResult"),
        "horticalc.nutrition.chemistry": ("Fertilizer",),
        "horticalc.nutrition.solution_inventory": ("_compute_solution_state",),
        "horticalc.nutrition.nutrient_conversion": ("_form_to_element", "_oxide_to_element"),
        "horticalc.nutrition.nutrition_water": ("normalize_water_profile", "mix_water_profiles"),
        "horticalc.snapshot_identity": ("material_fingerprint", "snapshot_fingerprint"),
        "horticalc.nutrition.nutrient_diagnostics": ("normalize_nutrient_bounds",),
    },
    "solver": {
        "horticalc.nutrition.solver_strategies": (
            "_minimum_violation_result",
            "_solve_mass_nnls",
            "_solve_relative_minimax",
            "_solve_hierarchical",
            "_solve_balanced_nutrients",
        ),
        "horticalc.nutrition.solver_result": ("_build_solve_result", "_validate_solve_result"),
        "horticalc.nutrition.solver_problem": (
            "_prepare_solve_problem",
            "_constrained_nnls",
            "_declared_dose_constraints",
        ),
        "horticalc.nutrition.solver_variants": ("_select_solver_variant", "_VariantRunner"),
        "horticalc.nutrition.solver": ("solve_recipe_data",),
        "horticalc.nutrition.solver_selection": (
            "evaluate_ammonium_remedies",
            "screen_fertilizer_selection",
            "_screen_fertilizer_selection",
        ),
        "horticalc.nutrition.solver_review": ("review_farmer_forms", "nutrient_bounds_exceeded"),
    },
    "traditional_direct_stock": {
        "horticalc.industrial.stock_solutions": ("plan_stock_solutions",),
        "horticalc.industrial.stock_allocation": (
            "_apply_prepared_stock",
            "_stock_parts",
            "_portions",
            "_suggest_assignments",
        ),
        "horticalc.industrial.stock_solubility": (
            "review_preparation_solubility",
            "screen_stock_solubility",
            "screen_stock_temperature_range",
        ),
        "horticalc.industrial.stock_compatibility": ("review_tank_compatibility",),
        "horticalc.industrial.stock_delivery_balance": (
            "complete_tank_delivery",
            "dilute_stock_water",
            "_stock_delivery_mass_balance",
        ),
        "horticalc.industrial.stock_preparation_evidence": ("preparation_snapshot", "prepared_acid_receipt"),
        "horticalc.industrial.stock_acid": (
            "_manual_water_treatments",
            "_allocate_stock_water_acid",
            "_manual_acid_accounting",
            "_validate_urea_sulfuric_mass",
        ),
        "horticalc.industrial.stock_chemistry": ("_recipe_linked_chemistry", "assess_stock_points"),
        "horticalc.industrial.stock_models": ("migrate_stock_settings",),
    },
    "industrial_injection": {
        "horticalc.industrial.injection_session": ("preview_injection_session",),
        "horticalc.industrial.injection_report": ("build_acid_simulation_report",),
        "horticalc.industrial.injection_gateway": (
            "review_session_gateway",
            "review_gateway_frame",
            "accept_gateway_frame",
        ),
        "horticalc.industrial.injection_acid_review": ("review_session_acid", "acid_sensor_evidence"),
        "horticalc.industrial.injection_equipment": ("_industrial_profile_reasons",),
        "horticalc.industrial.injection_control": (
            "_industrial_contract",
            "_fixed_nominal_flow_review_only",
            "industrial_readiness_report",
            "process_guard",
            "review_mode",
            "process_observations",
        ),
        "horticalc.industrial.stock_injection": ("plan_stock_injection",),
        "horticalc.industrial.injection_observations": ("review_meter_observations",),
        "horticalc.industrial.industrial_control": ("prepare_plc_panel_request", "bounded_ec_targets"),
        "horticalc.industrial.injection_feedback": ("extend_feedback_history", "_session_feedback"),
        "horticalc.industrial.stock_delivery_balance": ("_session_delivery_plan",),
    },
}


# Additional source ownership checks. Domains overlap and must not be summed.
ADDITIONAL_OWNERS = {
    "chemistry": {
        "horticalc.nutrition.nutrient_conversion": (
            "element_rule",
            "element_to_form_mg_l",
            "p2o5_from_po4",
            "hco3_from_caco3",
            "hco3_from_kh",
            "_validate_n_form",
        ),
        "horticalc.nutrition.ec": ("compute_ec", "parse_ion_key"),
        "horticalc.nutrition.solution_equilibrium": (
            "assess_solution",
            "calculate_equilibrium_ph",
            "model_qualification",
        ),
        "horticalc.industrial.stock_acid": ("_acid_product_volume",),
        "horticalc.nutrition.solution_temperature": ("validate_temperature_order", "temperature_supported"),
    },
    "water_ro": {
        "horticalc.nutrition.nutrition_water": ("apply_osmosis_mix", "mix_water_profiles", "normalize_water_profile"),
        "horticalc.water_evidence": (
            "parse_water_value",
            "validate_water_values",
            "quantified_water",
            "evidence_status",
        ),
        "horticalc.nutrition.data_io": ("resolve_recipe_water", "saved_recipe_water"),
    },
    "storage": {
        "horticalc.nutrition.data_io": (
            "save_fertilizers",
            "load_fertilizers",
            "save_water_profile",
            "load_water_profile_data",
            "save_recipe",
            "load_recipe",
            "save_nutrient_solution",
            "load_nutrient_solution_data",
            "convert_catalogue_references",
            "migrate_recipe_references",
            "validate_catalogue_namespace",
        ),
    },
    "history_snapshots": {
        "horticalc.nutrition.solver_history": (
            "_atomic_write_entries",
            "_read_entries_unlocked",
            "history_limit_out_of_range",
            "append_solver_history",
            "trim_solver_history",
            "set_solver_history_pinned",
            "clear_solver_history",
            "accept_solver_snapshot",
            "compare_solver_snapshots",
        ),
        "horticalc.snapshot_identity": ("snapshot_fingerprint", "material_fingerprint"),
        "horticalc.industrial.stock_preparation_evidence": (
            "preparation_snapshot",
            "prepared_acid_receipt",
            "verify_prepared_acid_receipt",
        ),
    },
    "plc_monitoring": {
        "horticalc.industrial.industrial_control": (
            "LocalDispatcher",
            "Mailbox",
            "PLCPanelIntent",
            "prepare_plc_panel_request",
        ),
        "horticalc.industrial.industrial_session": ("LocalInjectionSession", "read_flow_observations"),
        "horticalc.industrial.industrial_measurements": (
            "read_instrumentation",
            "_validate_process_value",
            "_quality_sequence",
        ),
        "horticalc.industrial.injection_equipment": ("PumpRange", "validate_pump_range", "PumpCalibration"),
    },
    "injection": {
        "horticalc.industrial.injection_session": ("preview_injection_session",),
        "horticalc.industrial.stock_injection": (
            "_pump_target",
            "_simultaneous_capacity",
            "_controller_draft",
            "plan_stock_injection",
        ),
        "horticalc.industrial.injection_observations": ("review_meter_observations",),
    },
}


def reviewed_owner_inventory(definitions, registry=REVIEWED_OWNERS):
    """Count unique top-level definitions for the explicit, reviewed responsibility set."""
    result = {}
    for domain, owners in registry.items():
        rows = []
        for module, names in owners.items():
            for name in names:
                actual = definitions.get(name, [])
                rows.append(
                    {
                        "name": name,
                        "expected_module": module,
                        "definitions": actual,
                        "unique_expected_owner": len(actual) == 1 and actual[0]["module"] == module,
                    }
                )
        result[domain] = {
            "unique_owner_count": sum(row["unique_expected_owner"] for row in rows),
            "reviewed_responsibility_count": len(rows),
            "responsibilities": rows,
        }
    return result


def dependency_closure(graph, seeds):
    """Include indirect consumers or dependencies without assuming exclusive ownership."""
    found = set(seeds)
    pending = list(found)
    while pending:
        for target in graph.get(pending.pop(), ()):
            if target not in found:
                found.add(target)
                pending.append(target)
    return found - set(seeds)


def reverse_dependencies(graph):
    reverse = defaultdict(set)
    for source, targets in graph.items():
        for target in targets:
            reverse[target].add(source)
    return reverse


def repository_reference_candidates(root, signal=None, path_scope=SCOPE):
    """Inventory tracked cross-module references, including paths outside the runtime roots."""
    import subprocess

    excluded = {".git", "node_modules", "__pycache__", ".venv", "dist", "vendor"}
    suffixes = {
        ".py",
        ".js",
        ".mjs",
        ".cjs",
        ".ts",
        ".tsx",
        ".jsx",
        ".html",
        ".css",
        ".svg",
        ".json",
        ".yml",
        ".yaml",
        ".toml",
        ".md",
        ".txt",
        ".xml",
        ".java",
        ".kt",
        ".sh",
        ".ps1",
        ".gradle",
        ".swift",
        ".rs",
        ".bat",
        ".csv",
    }
    try:
        tracked = (
            subprocess.run(
                ["git", "-C", str(root), "ls-files", "-z"],
                check=True,
                capture_output=True,
            )
            .stdout.decode("utf-8")
            .split("\0")
        )
        paths = sorted(root / path for path in tracked if path)
        basis = "git_tracked"
    except (OSError, UnicodeError, subprocess.CalledProcessError):
        paths = sorted(root.rglob("*"))
        basis = "filesystem_fallback"
    candidates = []
    skipped = []
    scanned = 0
    signal = signal or re.compile(
        r"\b(?:horticalc\.(?:solver\w*|stock\w*|nutrition\w*|nutrient\w*|injection\w*|industrial\w*)"
        r"|(?:plan_stock_solutions|compute_solution|solve_recipe_data|preview_injection_session)"
        r"|nutritionWorkspace\.|industrialOverview\.|stock-solutions|data-nutrition-action)\b"
    )
    for path in paths:
        relative = path.relative_to(root)
        if not path.is_file() or path.suffix.lower() not in suffixes or excluded.intersection(relative.parts):
            continue
        if path.is_symlink():
            skipped.append(relative.as_posix())
            continue
        try:
            source = path.read_text(encoding="utf-8")
        except (OSError, UnicodeError):
            skipped.append(relative.as_posix())
            continue
        scanned += 1
        matches = sorted(set(signal.findall(source)))
        if matches or path_scope.search(relative.as_posix()):
            category = (
                "historical_or_test"
                if relative.parts[0] == "tests" or relative.parts[:2] == ("archive", "page-codes")
                else "runtime_or_integration"
                if relative.parts[0] in {"src", "api", "frontend"}
                else "external_reference_candidate"
            )
            candidates.append(
                {
                    "file": relative.as_posix(),
                    "category": category,
                    "signals": matches,
                    "path_scope_match": bool(path_scope.search(relative.as_posix())),
                }
            )
    return {"basis": basis, "text_files_scanned": scanned, "unreadable_or_symlink": skipped, "candidates": candidates}


def domain_import_inventory(root, py_sources, js_graph, import_sites):
    """Report source-backed entrypoint candidates and direct import consumers by domain."""
    python_paths = {path.relative_to(root).as_posix(): name for name, path in py_sources.items()}
    inventory = {}
    python_graph = defaultdict(set)
    for site in import_sites:
        if site["context"] != "type_checking":
            python_graph[site["source"]].add(site["target"])
    python_reverse = reverse_dependencies(python_graph)
    javascript_reverse = reverse_dependencies(js_graph)
    for domain, seeds in DOMAIN_SEEDS.items():
        present = [path for path in seeds if (root / path).exists()]
        python_targets = {python_paths[path] for path in present if path in python_paths}
        js_targets = {path for path in present if path in js_graph}
        python_consumers = [site for site in import_sites if site["target"] in python_targets]
        javascript_consumers = [
            {"source": source, "target": target}
            for source, targets in sorted(js_graph.items())
            for target in sorted(targets & js_targets)
        ]
        inventory[domain] = {
            "entrypoint_candidates": present,
            "existing_entrypoint_path_count": len(present),
            "entrypoint_path_count": len(seeds),
            "missing_entrypoint_candidates": sorted(set(seeds) - set(present)),
            "python_import_sites": python_consumers,
            "javascript_import_edges": javascript_consumers,
            "indirect_python_consumer_candidates": sorted(dependency_closure(python_reverse, python_targets)),
            "python_dependency_candidates": sorted(dependency_closure(python_graph, python_targets)),
            "indirect_javascript_consumer_candidates": sorted(dependency_closure(javascript_reverse, js_targets)),
            "javascript_dependency_candidates": sorted(dependency_closure(js_graph, js_targets)),
            "non_import_entrypoints": [path for path in present if path not in python_paths and path not in js_graph],
            "acceptance": "not_measured",
        }
    return inventory


def module_name(path, root):
    relative = path.relative_to(root)
    if relative.parts[0] == "src":
        relative = Path(*relative.parts[1:])
    parts = list(relative.with_suffix("").parts)
    if parts[-1] == "__init__":
        parts.pop()
    return ".".join(parts)


def _type_checking_guard(test):
    """Recognize the conventional positive/negative TYPE_CHECKING guard."""
    negative = isinstance(test, ast.UnaryOp) and isinstance(test.op, ast.Not)
    value = test.operand if negative else test
    recognized = (
        isinstance(value, ast.Name)
        and value.id == "TYPE_CHECKING"
        or isinstance(value, ast.Attribute)
        and value.attr == "TYPE_CHECKING"
        and isinstance(value.value, ast.Name)
        and value.value.id == "typing"
    )
    return (not negative) if recognized else None


def _import_context(node, parents):
    """Classify syntactic execution context; not a proof of runtime reachability."""
    deferred = False
    conditional = False
    guards = (ast.If, ast.Try, ast.For, ast.AsyncFor, ast.While, ast.Match)
    child = node
    while child in parents:
        parent = parents[child]
        if isinstance(parent, ast.If):
            checking = _type_checking_guard(parent.test)
            if (checking is True and child in parent.body) or (checking is False and child in parent.orelse):
                return "type_checking", conditional
        if isinstance(parent, FUNCTIONS):
            deferred = True
        if isinstance(parent, guards):
            conditional = True
        child = parent
    return ("deferred" if deferred else "conditional" if conditional else "eager"), conditional


def python_import_sites(tree, module, is_package, known):
    """Record each internal import edge with its source line and execution context."""
    parents = {child: parent for parent in ast.walk(tree) for child in ast.iter_child_nodes(parent)}
    package = module.split(".") if is_package else module.split(".")[:-1]
    sites = []
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            candidates = [alias.name for alias in node.names]
        elif isinstance(node, ast.ImportFrom):
            if node.level:
                keep = len(package) - node.level + 1
                if keep < 0:
                    continue
                prefix = ".".join(package[:keep])
                base = ".".join(filter(None, (prefix, node.module)))
            else:
                base = node.module or ""
            candidates = [base, *(f"{base}.{alias.name}" for alias in node.names)]
        else:
            continue
        edges = set()
        for candidate in candidates:
            parts = candidate.split(".")
            for size in range(1, len(parts) + 1):
                target = ".".join(parts[:size])
                if target in known and target != module:
                    edges.add(target)
        context, conditional = _import_context(node, parents)
        sites.extend(
            {"source": module, "target": target, "line": node.lineno, "context": context, "conditional": conditional}
            for target in sorted(edges)
        )
    return sites


def python_dependencies(tree, module, is_package, known):
    """Retain the existing two-graph interface for external audit consumers."""
    sites = python_import_sites(tree, module, is_package, known)
    eager = {site["target"] for site in sites if site["context"] == "eager"}
    return eager, {site["target"] for site in sites}


def python_dynamic_import_candidates(tree, module, known=None, is_package=False):
    """Resolve literal internal import calls where possible; computed targets stay open."""
    known = set(known or ())
    parents = {child: parent for parent in ast.walk(tree) for child in ast.iter_child_nodes(parent)}
    import_module_names = {"import_module"}
    importlib_names = {"importlib"}
    for node in ast.walk(tree):
        if isinstance(node, ast.ImportFrom) and node.module == "importlib" and not node.level:
            import_module_names.update(
                alias.asname or alias.name for alias in node.names if alias.name == "import_module"
            )
        elif isinstance(node, ast.Import):
            importlib_names.update(alias.asname or alias.name for alias in node.names if alias.name == "importlib")
    candidates = []
    for node in ast.walk(tree):
        if not isinstance(node, ast.Call):
            continue
        name = node.func
        builtin_import = isinstance(name, ast.Name) and name.id == "__import__"
        module_import = (
            isinstance(name, ast.Name)
            and name.id in import_module_names
            or isinstance(name, ast.Attribute)
            and name.attr == "import_module"
            and isinstance(name.value, ast.Name)
            and name.value.id in importlib_names
        )
        if not (builtin_import or module_import):
            continue

        def argument(position, keyword, node=node):
            return (
                node.args[position]
                if len(node.args) > position
                else next((item.value for item in node.keywords if item.arg == keyword), None)
            )

        arg = argument(0, "name")
        literal = arg.value if isinstance(arg, ast.Constant) and isinstance(arg.value, str) else None
        resolved = literal
        if builtin_import:
            level = argument(4, "level")
            if level is not None and not (isinstance(level, ast.Constant) and level.value == 0):
                resolved = None
        if resolved and resolved.startswith("."):
            package = argument(1, "package")
            if module_import and isinstance(package, ast.Name) and package.id == "__package__":
                package_name = module if is_package else module.rpartition(".")[0]
            elif module_import and isinstance(package, ast.Constant) and isinstance(package.value, str):
                package_name = package.value
            else:
                package_name = None
            try:
                resolved = importlib.util.resolve_name(resolved, package_name) if package_name else None
            except (ImportError, ValueError):
                resolved = None
        targets = set()
        if resolved:
            parts = resolved.split(".")
            for size in range(1, len(parts) + 1):
                target = ".".join(parts[:size])
                if target in known and target != module:
                    targets.add(target)
        context, conditional = _import_context(node, parents)
        candidates.append(
            {
                "module": module,
                "line": node.lineno,
                "literal_target": literal,
                "context": context,
                "conditional": conditional,
                "resolved_targets": sorted(targets),
            }
        )
    return candidates


def unresolved_relative_python_modules(tree, module, is_package, known):
    """Check explicitly named relative modules, not imported member attributes."""
    package = module.split(".") if is_package else module.split(".")[:-1]
    missing = set()
    for node in ast.walk(tree):
        if not isinstance(node, ast.ImportFrom) or not node.level:
            continue
        keep = len(package) - node.level + 1
        if keep <= 0:
            missing.add("." * node.level + (node.module or ""))
            continue
        prefix = ".".join(package[:keep])
        target = ".".join(filter(None, (prefix, node.module)))
        if target not in known:
            missing.add(target)
    return sorted(missing)


def json_export_catalogue(path):
    """Read the repository's JSON-shaped ES module without evaluating JavaScript."""
    source = path.read_text(encoding="utf-8")
    return json.loads(source[source.index("{") : source.rindex("}") + 1])


def base_messages(path):
    """Read the exact domain spreads of a language module without evaluating JS."""
    source = path.read_text(encoding="utf-8")
    body = source.split("export default ", 1)[1].strip().rstrip(";")
    result = {}
    for domain in ("nutrition", "industrial"):
        relative = f"{domain}/base_{path.stem}.js"
        if f'import {domain} from "./{relative}";' not in source or body.count(f"...{domain},") != 1:
            raise ValueError(f"Missing locale binding in {path}")
        body = body.replace(f"...{domain},", "", 1)
        part = json_export_catalogue(path.parent / relative)
        if result.keys() & part.keys():
            raise ValueError(f"Duplicate domain messages in {path}")
        result.update(part)
    shared = json.loads(body)
    if result.keys() & shared.keys():
        raise ValueError(f"Duplicate shared messages in {path}")
    return {**result, **shared}


def nutrition_catalogue_coverage(root):
    """Verify parity of the existing JSON-shaped central nutrition message bank."""
    return catalogue_coverage(json_export_catalogue(root / "frontend/i18n/nutrition/nutrition_workspace_messages.js"))


def catalogue_coverage(catalogue):
    """Compare keys, nonblank messages and dynamic placeholders across all six locales."""
    expected_locales = ("en", "fa", "de", "es", "nl", "zh")
    reference_messages = catalogue.get("en", {})
    reference = set(reference_messages)

    def placeholders(value):
        return set(re.findall(r"\{([a-zA-Z0-9_]+)\}", value)) if isinstance(value, str) else set()

    coverage = {}
    for locale in expected_locales:
        messages = catalogue.get(locale, {})
        coverage[locale] = {
            "keys": len(messages),
            "missing": sorted(reference - set(messages)),
            "extra": sorted(set(messages) - reference),
            "blank": sorted(key for key, value in messages.items() if not isinstance(value, str) or not value.strip()),
            "placeholder_mismatches": [
                {
                    "key": key,
                    "missing": sorted(placeholders(reference_messages[key]) - placeholders(messages[key])),
                    "extra": sorted(placeholders(messages[key]) - placeholders(reference_messages[key])),
                }
                for key in sorted(reference & set(messages))
                if placeholders(reference_messages[key]) != placeholders(messages[key])
            ],
        }
    return {
        "reference_keys": len(reference),
        "missing_locales": sorted(set(expected_locales) - set(catalogue)),
        "unexpected_locales": sorted(set(catalogue) - set(expected_locales)),
        "coverage": coverage,
    }


def delivery_reason_inventory(root):
    """Trace literal delivery blockers and conditional finding codes to all display banks."""
    directory = root / "frontend/i18n"
    farmer = json_export_catalogue(directory / "nutrition/farmer_nutrition_messages.js")
    languages = ("en", "fa", "de", "es", "nl", "zh")
    base = {lang: base_messages(directory / f"{lang}.js") for lang in languages}
    codes = defaultdict(list)
    indirect = []
    for name in ("lab_nutrition", "recommendation", "recommendation_review"):
        path = root / "src/horticalc/nutrition" / f"{name}.py"
        tree = ast.parse(path.read_text(encoding="utf-8"))
        parents = {child: parent for parent in ast.walk(tree) for child in ast.iter_child_nodes(parent)}
        for node in ast.walk(tree):
            candidates = []
            if isinstance(node, ast.Call) and ast.unparse(node.func) == "blockers.append":
                arg = node.args[0]
                parent = parents.get(parents.get(node))
                if (
                    isinstance(arg, ast.Name)
                    and isinstance(parent, ast.If)
                    and isinstance(parent.test, ast.Compare)
                    and isinstance(parent.test.ops[0], ast.In)
                    and ast.unparse(parent.test.left) == arg.id
                    and isinstance(parent.test.comparators[0], ast.Set)
                ):
                    candidates = parent.test.comparators[0].elts
                else:
                    candidates = [arg]
            elif isinstance(node, ast.Call) and ast.unparse(node.func) == "_lock_scientific_proposal":
                candidates = [node.args[1]]
            elif isinstance(node, ast.Assign) and any(
                isinstance(t, ast.Subscript)
                and isinstance(t.slice, ast.Constant)
                and t.slice.value == "blocking_reasons"
                for t in node.targets
            ):
                candidates = [
                    v
                    for group in ast.walk(node.value)
                    if isinstance(group, ast.Set)
                    for v in group.elts
                    if not isinstance(v, ast.Starred)
                ]
            for value in candidates:
                site = {"module": name, "line": node.lineno}
                if isinstance(value, ast.Constant) and isinstance(value.value, str):
                    codes[value.value].append(site)
                else:
                    indirect.append({**site, "expression": ast.unparse(value)})
    coverage = {}
    for code, sites in sorted(codes.items()):
        keys = ["solver.farmer." + code, "stock.finding." + code, "stock.chemistryStatus." + code]
        coverage[code] = {
            "sites": sites,
            "missing_locales": [
                lang for lang in languages if not any(farmer[lang].get(key) or base[lang].get(key) for key in keys)
            ],
        }
    return {
        "reasons": coverage,
        "indirect": indirect,
        "farmer": catalogue_coverage(farmer),
        "base": catalogue_coverage(base),
    }


def industrial_science_labels(directory):
    source = (directory / "science_messages.js").read_text(encoding="utf-8")
    rows = defaultdict(dict)
    locale = None
    for line in source.splitlines():
        lang = re.fullmatch(r'  "(en|fa|de|nl|zh|es)": \{', line)
        if lang:
            locale = lang[1]
        item = re.fullmatch(r'    "science.value": (".*"),?', line)
        if item and locale:
            rows[locale]["science.value"] = json.loads(item[1])
    return rows


def industrial_ui_catalogue(i18n):
    return {
        locale: json_export_catalogue(i18n / f"industrial/industrial_ui_{locale}.js")
        for locale in ("en", "fa", "de", "es", "nl", "zh")
    }


def industrial_catalogue_coverage(root):
    """Use the same parity check for the existing industrial UI, forms and overview."""
    i18n = root / "frontend/i18n"
    ui = industrial_ui_catalogue(i18n)
    locales = ("en", "fa", "de", "es", "nl", "zh")
    forms = {locale: json_export_catalogue(i18n / f"industrial/industrial_form_{locale}.js") for locale in locales}
    source = (i18n / "industrial/overview_labels.js").read_text(encoding="utf-8")
    section = source.split("export default {", 1)[1]
    overview = {locale: {} for locale in locales}
    for match in re.finditer(r'(?m)^\s*("(?:\\.|[^"\\])*")\s*:\s*(\[[^\n]+\]),?\s*$', section):
        key = json.loads(match[1])
        values = json.loads(match[2])
        for locale, value in zip(locales, [key, *values], strict=False):
            overview[locale]["industrialOverview." + key] = value
    return {
        "ui": catalogue_coverage(ui),
        "forms": catalogue_coverage(forms),
        "overview": catalogue_coverage(overview),
    }


# Read source as data only. Resolve parsers from the existing locked lint dependencies.
_FRONTEND_INVENTORY = r"""
const fs = require("node:fs");
const path = require("node:path");
const {createRequire} = require("node:module");
const offlineRoot = process.argv[1];
const paths = JSON.parse(fs.readFileSync(0, "utf8"));
let espree, lexical, postcss, parserBackend;
if (offlineRoot) {
  // Explicit alternate inventory only: never substitute it for the locked lint backend.
  const offlineRequire = createRequire(path.join(offlineRoot, "package.json"));
  const ts = offlineRequire("typescript");
  const tsNodeRequire = createRequire(offlineRequire.resolve("ts-node/package.json"));
  const acorn = tsNodeRequire("acorn");
  postcss = offlineRequire("postcss");
  espree = {parse: (source, opts) => acorn.parse(source, {...opts, locations: true, ranges: true})};
  parserBackend = {mode: "offline", canonical: false, acorn: acorn.version,
    typescript: ts.version, postcss: offlineRequire("postcss/package.json").version};
  const program = ts.createProgram(paths.filter(p => !p.endsWith(".css")), {
    allowJs: true, noLib: true, noResolve: true, target: ts.ScriptTarget.ESNext, module: ts.ModuleKind.ESNext,
  });
  const checker = program.getTypeChecker();
  lexical = {analyze(tree, _options, file) {
    const astByStart = new Map();
    function collect(n) {
      if (!n || typeof n.type !== "string") return;
      if (n.type === "Identifier") astByStart.set(n.start, n);
      if (n.type === "VariableDeclarator" && n.id?.type === "Identifier") astByStart.set("var:" + n.id.start, n);
      for (const child of Object.values(n)) {
        if (Array.isArray(child)) child.forEach(collect);
        else if (child && typeof child === "object" && child.type) collect(child);
      }
    }
    collect(tree);
    const sf = program.getSourceFile(file), references = [];
    if (!sf) throw Error("No TypeScript source: " + file);
    function visit(n) {
      if (ts.isIdentifier(n) && astByStart.has(n.getStart(sf))) {
        const p = n.parent;
        if (!(ts.isPropertyAccessExpression(p) && p.name === n) &&
            !(ts.isPropertyAssignment(p) && p.name === n) && !(ts.isMethodDeclaration(p) && p.name === n)) {
          const ds = checker.getSymbolAtLocation(n)?.declarations || [];
          if (ds.length === 1 && ds[0].getSourceFile() === sf) {
            const d = ds[0], nm = d.name;
            if (nm && ts.isIdentifier(nm)) {
              let type;
              if (ts.isImportSpecifier(d) || ts.isImportClause(d) || ts.isNamespaceImport(d)) type = "ImportBinding";
              else if (ts.isFunctionDeclaration(d) || ts.isFunctionExpression(d)) type = "FunctionName";
              else if (ts.isVariableDeclaration(d)) type = "Variable";
              else if (ts.isParameter(d)) type = "Parameter";
              else if (ts.isBindingElement(d)) {
                let a = d.parent;
                while (a && !ts.isVariableDeclaration(a) && !ts.isParameter(a)) a = a.parent;
                if (a) type = ts.isParameter(a) ? "Parameter" : "Variable";
              }
              const name = astByStart.get(nm.getStart(sf));
              if (type && name) references.push({identifier: astByStart.get(n.getStart(sf)), resolved: {
                defs: [{type, name, node: astByStart.get("var:" + name.start)}],
              }});
            }
          }
        }
      }
      ts.forEachChild(n, visit);
    }
    visit(sf);
    return {scopes: [{references}]};
  }};
} else {
  espree = createRequire(require.resolve("eslint"))("espree");
  lexical = createRequire(require.resolve("eslint"))("eslint-scope");
  postcss = createRequire(require.resolve("stylelint"))("postcss");
  parserBackend = {mode: "canonical", canonical: true};
}
const known = new Set(paths);
const assets = [], runtimeTokens = [], bindings = [], published = [], handlers = [], cssDefinitions = [], cssUses = [];
// Track migrated helper calls separately from the historical controller census.
const sharedOwnerCalls = [];
const sharedOwnerSymbols = new Map([
  ["frontend/app/nutrition/material_v1.js", new Set(["materialQualityLabel","createNutritionDiagnosticTranslator"])],
  ["frontend/app/dom.js", new Set(["createButton", "bindCheckboxProjection", "createTextElement"])],
  ["frontend/app/industrial/stock_scientific_contract.js", new Set(["finiteWithinScientificBounds"])],
  ["frontend/app/nutrition/nutrition_result_values.js", new Set(["nutritionIonBalanceRows"])],
  ["frontend/i18n/nutrition/nutrition.js", new Set(["materialQualityLabel", "nutritionIonColumnLabel", "nutritionOxideColumnLabel", "solverAlternativeLabel", "solverRemedyStatusLabel", "createNutritionMessageTranslator", "createNutritionDiagnosticTranslator"])],
  ["frontend/i18n/industrial/industrial_labels_v1.js", new Set(["stockChemistryStatusLabel", "stockSolubilityStatusLabel", "stockSolubilityReasonLabel", "stockChemistryAllocationLabel", "stockCitricFormLabel", "stockAcidTemperatureLabel", "stockSeverityLabel", "stockModeLabel", "stockWiredFieldLabel", "stockSolubilitySourceBasisLabel", "stockTemperatureCoverageLabel", "stockInjectionFindingLabel", "stockAcidIncompleteText", "stockPreparedProtectionText"])],
  ["frontend/app/industrial/bounds_v1.js", new Set(["finiteWithinScientificBounds"])],
]);
const bodies = new Map();
const symbol = node => node?.name ?? node?.value;
function names(node) {
  if (!node) return [];
  if (node.type === "Identifier") return [node.name];
  if (node.type === "ObjectPattern") return node.properties.flatMap(p => names(p.value || p.argument));
  if (node.type === "ArrayPattern") return node.elements.flatMap(names);
  return names(node.left || node.argument);
}
const forward = {}, reverse = {}, candidates = [], symbols = {}, errors = [];
for (const file of paths) {
  forward[file] = [];
  reverse[file] = [];
  symbols[file] = [];
}
for (const file of paths) {
  const source = fs.readFileSync(file, "utf8");
  const scope = [];
  function record(kind, line, expression, operation) {
    candidates.push({file, line, kind, expression, operation, owner: scope.join("/") || file, classification: "Unresolved"});
  }
  function edge(spec, line, dynamic) {
    const target = typeof spec === "string" && spec.startsWith(".")
      ? path.posix.normalize(path.posix.join(path.posix.dirname(file), spec)) : null;
    if (!known.has(target)) {
      record("unresolved import", line, spec);
      return;
    }
    forward[file].push({target, line, dynamic});
    reverse[target].push({file, line, dynamic});
    return target;
  }
  try {
    if (file.endsWith(".css")) {
      const root = postcss.parse(source, {from: file});
      root.walkAtRules("import", rule => {
        const match = /^(?:url\()?["']([^"']+)["']/.exec(rule.params);
        edge(match ? match[1] : rule.params, rule.source.start.line, true);
      });
      root.walkDecls(d => {
        const site = {file, line: d.source.start.line, selector: d.parent.selector, property: d.prop};
        if (d.prop.startsWith("--")) cssDefinitions.push({...site, value: d.value});
        for (const match of d.value.matchAll(/var\(\s*(--[\w-]+)/g)) cssUses.push({...site, name: match[1]});
        if (/^(?:font|line-height|color|background|border|fill|stroke|.*shadow|outline)/i.test(d.prop)
            || /#[\da-f]{3,8}\b|(?:rgb|hsl|oklch)a?\(/i.test(d.value)) {
          record("style", d.source.start.line, [d.parent.selector, d.prop, d.value]);
        }
      });
      continue;
    }
    const tree = espree.parse(source, {ecmaVersion: "latest", sourceType: "module", loc: true, range: true});
    const resolved = new Map();
    const initializers = new Map();
    const immutableInitializers = new Map();
    const constDeclarations = new Set();
    function findConstDeclarations(node) {
      if (!node || typeof node.type !== "string") return;
      if (node.type === "VariableDeclaration" && node.kind === "const") {
        for (const item of node.declarations) if (item.id.type === "Identifier") constDeclarations.add(item.start);
      }
      for (const child of Object.values(node)) {
        if (Array.isArray(child)) child.forEach(findConstDeclarations);
        else if (child && typeof child === "object" && child.type) findConstDeclarations(child);
      }
    }
    findConstDeclarations(tree);
    for (const scope of lexical.analyze(tree, {ecmaVersion: 2024, sourceType: "module"}, file).scopes) {
      for (const ref of scope.references) {
        const defs = ref.resolved?.defs || [];
        if (defs.length === 1 && defs[0].node?.init) {
          initializers.set(ref.identifier.start, defs[0].node.init);
          if (constDeclarations.has(defs[0].node.start)) immutableInitializers.set(ref.identifier.start, defs[0].node.init);
        }
        if (defs.length === 1) resolved.set(ref.identifier.start,
          {type: defs[0].type, line: defs[0].name.loc.start.line, name: ref.identifier.name});
      }
    }
    const sharedImports = new Map();
    for (const statement of tree.body) {
      if (statement.type !== "ImportDeclaration" || !statement.source.value.startsWith(".")) continue;
      const target = path.posix.normalize(path.posix.join(path.posix.dirname(file), statement.source.value));
      for (const spec of statement.specifiers) {
        if (spec.type === "ImportSpecifier" && sharedOwnerSymbols.get(target)?.has(symbol(spec.imported))) {
          sharedImports.set(spec.local.name, {target, symbol: symbol(spec.imported), bindingLine: spec.local.loc.start.line});
        }
      }
    }
    // Enumerate only finite string expressions; never evaluate conditions, calls or mutable values.
    function stringBranches(node, depth = 0) {
      if (!node || depth > 16) return null;
      if (node.type === "Literal" && typeof node.value === "string") return [node.value];
      const next = value => stringBranches(value, depth + 1);
      if (node.type === "Identifier") return next(immutableInitializers.get(node.start));
      if (node.type === "ConditionalExpression") {
        const yes = next(node.consequent), no = next(node.alternate);
        return yes && no && yes.length + no.length <= 64 ? [...new Set([...yes, ...no])] : null;
      }
      if (node.type === "BinaryExpression" && node.operator === "+") {
        const left = next(node.left), right = next(node.right);
        return left && right && left.length * right.length <= 64
          ? [...new Set(left.flatMap(a => right.map(b => a + b)))] : null;
      }
      return null;
    }
    function visit(n, parent) {
      if (!n || typeof n.type !== "string") return;
      const line = n.loc.start.line;
      const excerpt = () => source.slice(n.start, n.end);
      const fn = ["FunctionDeclaration","FunctionExpression","ArrowFunctionExpression"].includes(n.type);
      if (fn) {
        const name = n.id?.name || parent?.id?.name || symbol(parent?.key) || "anonymous";
        scope.push(name + "@" + line);
        const body = n.body;
        if (body.type === "BlockStatement" && body.body.length > 1) {
          const signature = JSON.stringify(body, (k, v) => ["start","end","loc","raw","range"].includes(k) ? undefined : v);
          if (!bodies.has(signature)) bodies.set(signature, []);
          bodies.get(signature).push({file, line, owner: scope.join("/")});
        }
      }
      if (n.type === "NewExpression" && n.callee.name === "URL" && n.arguments[0]?.type === "Literal" &&
          n.arguments[1]?.object?.type === "MetaProperty" && n.arguments[1]?.property?.name === "url") {
        const target = path.posix.normalize(path.posix.join(path.posix.dirname(file), n.arguments[0].value));
        assets.push({file, line, target});
      }
      if (n.type === "ExportDefaultDeclaration") published.push({file, line, name: "default"});
      if (n.type === "ExportNamedDeclaration") {
        for (const spec of n.specifiers) published.push({file, line, name: symbol(spec.exported)});
        const decl = n.declaration;
        for (const item of decl?.declarations || (decl ? [decl] : []))
          for (const name of names(item.id)) published.push({file, line, name});
      }
      if (["ImportDeclaration", "ExportNamedDeclaration", "ExportAllDeclaration", "ImportExpression"].includes(n.type) && n.source) {
        if (n.source.type === "Literal") {
          const target = edge(n.source.value, line, n.type === "ImportExpression");
          for (const spec of n.specifiers || []) {
            const name = spec.type === "ImportDefaultSpecifier" ? "default" :
              spec.type === "ImportNamespaceSpecifier" ? "*" : symbol(spec.imported || spec.local);
            bindings.push({file, line, target, name, local: symbol(spec.local)});
          }
          if (n.type === "ExportAllDeclaration" || n.type === "ImportExpression")
            bindings.push({file, line, target, name: "*"});
        }
        else record("computed import", line, excerpt());
      }
      if (n.id && /^(FunctionDeclaration|ClassDeclaration|VariableDeclarator)$/.test(n.type))
        symbols[file].push({line, topLevel: scope.length === (fn ? 1 : 0), name: source.slice(n.id.start, n.id.end), kind: n.type});
      if (n.type === "CallExpression" || n.type === "AssignmentExpression") {
        const callee = n.callee || n.left;
        const name = callee.property || callee;
        const key = name.name || name.value || "";
        if (n.type === "CallExpression" && callee.type === "Identifier" && sharedImports.has(callee.name)) {
          sharedOwnerCalls.push({file, line, expression: excerpt(), local: callee.name,
            ...sharedImports.get(callee.name), definition: resolved.get(callee.start)});
        }
        if (["addEventListener","removeEventListener"].includes(key) && n.arguments) {
          const [event, callback] = n.arguments;
          const code = part => part && source.slice(part.start, part.end);
          const eventValue = event?.type === "Identifier" ? initializers.get(event.start) : event;
          const branches = eventValue?.type === "ConditionalExpression"
            ? [eventValue.consequent, eventValue.alternate] : [eventValue];
          const eventOptions = branches.every(x => x?.type === "Literal" && typeof x.value === "string")
            ? branches.map(x => x.value) : [];
          const factory = callback?.type === "CallExpression" ? resolved.get(callback.callee.start) : null;
          handlers.push({file, line, factory, eventOptions, owner: scope.join("/") || file, kind: key,
            target: code(callee.object), event: code(event), handler: code(callback),
            definition: resolved.get(callback?.start), dynamic: event?.type !== "Literal", callbackType: callback?.type});
        }
        if (key === "setProperty" && n.arguments?.[0]?.type === "Literal" &&
            String(n.arguments[0].value).startsWith("--"))
          runtimeTokens.push({file, line, property: n.arguments[0].value, expression: excerpt()});
        if (callee.computed && name.type !== "Literal") {
          record("computed dispatch or write", line, excerpt(), n.type);
          let base = callee.object;
          while (base.type === "MemberExpression") base = base.object;
          candidates.at(-1).receiver = resolved.get(base.start);
          candidates.at(-1).index = resolved.get(name.start);
        }
        if (/^(?:on\w+|addEventListener|removeEventListener|dispatchEvent|dispatchControlEvent|commitControlEdit|createElementNS|createElement|insertAdjacentHTML|innerHTML|textContent|fillText|strokeText|font|fillStyle|strokeStyle|storageGet|storageSet|getItem|setItem|removeItem|readStoredJson|writeStoredJson|recordArchive|fetch|t)$/.test(key)) {
          record(key, line, excerpt());
          const site = candidates.at(-1);
          site.definition = resolved.get(callee.start);
          if (key === "textContent" && n.right) {
            site.value = source.slice(n.right.start, n.right.end);
            site.producer = resolved.get(n.right.callee?.start ?? n.right.start);
          }
          if (key === "t" || key === "createElement") site.alternatives = stringBranches(n.arguments?.[0]);
          if (key === "t") {
            const arg = n.arguments?.[0];
            if (arg?.type === "CallExpression" && arg.callee.type === "Identifier" && arg.arguments.length === 1) {
              site.keyArgument = {name: arg.callee.name, definition: resolved.get(arg.callee.start), alternatives: stringBranches(arg.arguments[0])};
            }
            if (arg?.type === "BinaryExpression" && arg.operator === "+" && arg.left.type === "Identifier") {
              site.keySuffix = {name: arg.left.name, definition: resolved.get(arg.left.start), alternatives: stringBranches(arg.right)};
            }
          }
          if (key === "innerHTML" && n.right) {
            const rhs = n.right.type === "Identifier" ? immutableInitializers.get(n.right.start) : n.right;
            if (rhs?.type === "Literal" && typeof rhs.value === "string") {
              site.staticMarkup = {literal: rhs.value, line: rhs.loc.start.line};
            }
          }
        }
      }
      for (const child of Object.values(n)) {
        if (Array.isArray(child)) child.forEach(item => visit(item, n));
        else if (child && typeof child === "object" && child.type) visit(child, n);
      }
      if (fn) scope.pop();
    }
    visit(tree);
  } catch (error) {
    errors.push({file, error: String(error)});
  }
}
const id = (file, name) => file + ":" + name;
const exportsById = new Set(published.map(s => id(s.file, s.name)));
const used = new Set(bindings.map(s => id(s.target, s.name)));
for (const site of sharedOwnerCalls) {
  site.classification = site.definition?.type === "ImportBinding" && site.definition.line === site.bindingLine
    && exportsById.has(id(site.target, site.symbol)) ? "Legitimate shared dependency" : "Unresolved";
}
const defined = new Set(cssDefinitions.map(s => s.property));
const missingBindings = bindings.filter(s => s.name !== "*" && !exportsById.has(id(s.target, s.name)));
const unreferencedExports = published.filter(s => !used.has(id(s.file, s.name))).map(s => ({
  ...s, namespaceConsumer: used.has(id(s.file, "*"))
}));
const cssMissing = cssUses.filter(s => !defined.has(s.name));
const cssRuntimeProviders = cssMissing.map(use => ({
  ...use, providers: runtimeTokens.filter(token => token.property === use.name)
}));
const duplicateBodies = [...bodies.values()].filter(group => group.length > 1);
process.stdout.write(JSON.stringify({forward, reverse, symbols, candidates, errors, handlers, published,
  bindings, missingBindings, unreferencedExports, duplicateBodies, cssDefinitions, cssUses, cssMissing, cssRuntimeProviders, assets, sharedOwnerCalls, parserBackend}));
"""


def frontend_owner_inventory(report):
    """Require one top-level implementation, its declared export and an incoming binding."""
    registry = {
        "traditional": {
            "solver": ("createSolverController",),
            "nutrition_request": ("buildNutritionPayload", "nutritionApiRequest", "resolvedNutritionRequest"),
            "nutrition_water_payload": (
                "readNutritionWater",
                "nutritionRecipeWaterFields",
                "nutritionSourceWaterFields",
            ),
            "nutrition_overview": ("mountNutritionOverview",),
        },
        "direct": {
            "calculator": ("createCalculatorController",),
            "nutrition_request": ("buildNutritionCalculationPayload", "nutritionDeliverySettings"),
            "farmer_stock_settings": ("farmerBatchLiters", "farmerAutomaticStockSettings"),
            "nutrition_preparation_view": ("renderMethodDetail", "renderFarmerLiquidDetail"),
        },
        "multi_tank": {
            "stocks": ("createStocksController",),
            "stock_manual_setup_view": ("renderManualAssignments", "renderTankSettingsFields"),
            "preparation_request_v1": ("buildStockPlanPayload", "preparationClientV1"),
            "preparation_v1": ("createPreparationSourceV1", "replaceAcidAdjusters"),
            "industrial_visuals": ("renderTankPreparationVisual",),
            "stock_report_model": ("stockPreparationRows", "preparationSummaryLines"),
        },
        "industrial": {
            "nutrition_industrial": ("createNutritionIndustrial",),
            "industrial_stock_workspace": ("createIndustrialStockWorkspace",),
            "industrial_overview": ("mountIndustrialOverview",),
            "injection_session_view": ("createSessionPreviewView", "createAcidCapacityForm"),
            "acid_feedback_view": ("acidReviewInvalidator", "createAcidFeedbackView"),
            "flowmeter_conversion_view": ("flowmeterConversionControls",),
        },
        "report": {
            "nutrition_report_view": ("renderFarmerDocument", "renderFarmerReportSection"),
            "nutrition_report_actions": ("addNutritionReportActions",),
            "farmer_preparation_report": ("farmerPreparationSection",),
            "stock_report_model": ("buildStockClipboardText",),
            "industrial_visuals": ("renderIndustrialVisuals",),
            "solver_printable": ("buildCurrentSolverPrintableText",),
        },
        "persistence": {
            "storage": (
                "createSnapshotStore",
                "recordArchive",
                "storageGet",
                "storageSet",
                "archiveRaw",
                "backupAndReplace",
                "writeStoredJson",
                "readStoredJson",
                "isStoredFingerprint",
            ),
            "browser_catalogue_storage": ("createBrowserSnapshotStore", "migrateStoredSelections"),
            "history": ("createHistoryController",),
        },
    }
    definitions = defaultdict(list)
    for file, symbols in report["symbols"].items():
        for item in symbols:
            if item["topLevel"]:
                definitions[item["name"]].append({"file": file, "line": item["line"]})
    exported = {(item["file"], item["name"]) for item in report["published"]}
    results = {}
    for domain, modules in registry.items():
        rows = []
        for module, names in modules.items():
            paths = [
                candidate
                for candidate in report["symbols"]
                if candidate.startswith("frontend/app/") and Path(candidate).name == module + ".js"
            ]
            path = paths[0] if len(paths) == 1 else f"frontend/app/{module}.js"
            for name in names:
                sites = definitions[name]
                consumers = [item for item in report["bindings"] if item.get("target") == path and item["name"] == name]
                resolved = len(sites) == 1 and sites[0]["file"] == path and (path, name) in exported and bool(consumers)
                rows.append(
                    {
                        "name": name,
                        "owner": path,
                        "sites": sites,
                        "consumers": consumers,
                        "classification": "Consolidated" if resolved else "Unresolved",
                    }
                )
        results[domain] = rows
    return results


class NutritionMarkup(HTMLParser):
    """Collect source locations, including text fallbacks and inline SVG, without rendering."""

    def __init__(
        self, scope_pattern=r"nutrition|solver|industrial|stock|farmer.report|injection|fertilizer|calculator"
    ):
        super().__init__()
        self.scope_pattern = scope_pattern
        self.stack = []
        self.rows = []
        self.scripts = []
        self.ids = defaultdict(list)

    def handle_starttag(self, tag, attrs):
        attributes = dict(attrs)
        line = self.getpos()[0]
        if tag == "script" and attributes.get("src"):
            self.scripts.append(attributes["src"].split("?")[0])
        if attributes.get("id"):
            self.ids[attributes["id"]].append(line)
        scope = any(re.search(self.scope_pattern, f"{k} {v}", re.I) for k, v in attrs)
        active = scope or bool(self.stack and self.stack[-1][1])
        if active:
            self.rows.append({"line": line, "tag": tag, "attributes": attributes})
        if tag not in {
            "area",
            "base",
            "br",
            "col",
            "embed",
            "hr",
            "img",
            "input",
            "link",
            "meta",
            "param",
            "source",
            "track",
            "wbr",
        }:
            self.stack.append((tag, active, attributes))

    def handle_endtag(self, tag):
        for i in range(len(self.stack) - 1, -1, -1):
            if self.stack[i][0] == tag:
                del self.stack[i:]
                return

    def handle_data(self, data):
        if self.stack and self.stack[-1][1] and data.strip():
            tag, _, attrs = self.stack[-1]
            self.rows.append({"line": self.getpos()[0], "tag": tag, "attributes": attrs, "text": data.strip()})


def source_links(root, report):
    """Distinguish imports, entry scripts, asset URLs and compatibility-only exports."""
    parser = NutritionMarkup()
    parser.feed((root / "frontend/index.html").read_text(encoding="utf-8"))
    parser.close()
    entries = {"frontend/" + name.removeprefix("./") for name in parser.scripts}
    graph = {file: {edge["target"] for edge in edges} for file, edges in report["forward"].items()}
    for asset in report["assets"]:
        graph[asset["file"]].add(asset["target"])
    reached = entries | set(dependency_closure(graph, entries))
    scoped = sorted(
        file
        for file in graph
        if CONTROLLER_SCOPE.search(file)
        or file in {"frontend/app/tissue/nutrition_context_v1.js", "frontend/app/soil/nutrition_context_v1.js"}
    )
    modules = []
    for file in scoped:
        row = {"file": file, "entry": file in entries, "reachable": file in reached, "classification": "Unresolved"}
        if file in reached:
            row["classification"] = "Legitimate shared dependency" if file in entries else "Consolidated"
        elif (
            file == "frontend/app/industrial/stock_mass_balance_view.js"
            and not report["symbols"][file]
            and any(
                b["file"] == file
                and b["name"] == "stockMassBalanceLines"
                and b.get("target") == "frontend/app/industrial/stock_mass_balance_report.js"
                for b in report["bindings"]
            )
        ):
            row["classification"] = "Required compatibility adapter"
        modules.append(row)
    return {
        "entry_scripts": sorted(entries),
        "markup": parser.rows,
        "controller_import_paths": modules,
        "duplicate_ids": {key: lines for key, lines in parser.ids.items() if len(lines) > 1},
        "unreachable_js": sorted(file for file in graph if file.endswith(".js") and file not in reached),
        "scope": "Reachability via explicit imports, entry scripts and module URLs only. Not proof of runtime use.",
    }


def apply_nutrition_source_reviews(root, report, reachable):
    """Apply individually reviewed source evidence, never drop inventory rows.

    Reviews are scoped to ownership, not behavioral acceptance. A changed source,
    dependency or ambiguous AST identity invalidates the associated review.
    """
    manifest_path = root / "scripts/nutrition_source_reviews.json"
    report["sourceReviewEvidence"] = {"applied": [], "stale": []}
    if not manifest_path.is_file():
        return
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    matches = defaultdict(list)
    for row in report["candidates"]:
        matches[(row["file"], row["line"], row["kind"])].append(row)
    digest_cache = {}

    def digest(path):
        if path not in digest_cache:
            source = root / path
            digest_cache[path] = hashlib.sha256(source.read_bytes()).hexdigest() if source.is_file() else None
        return digest_cache[path]

    for path, group in manifest["files"].items():
        hashes = {name: manifest["sha256"].get(name) for name in [path, *group["dependencies"]]}
        valid_source = (
            path in hashes
            and path in reachable
            and all(
                isinstance(expected, str)
                and name.startswith("frontend/")
                and ".." not in Path(name).parts
                and digest(name) == expected
                for name, expected in hashes.items()
            )
        )
        keys = [(path, line, kind) for line, kind, _, _ in group["sites"]]
        counts = Counter(keys)
        for key, (line, kind, classification, rationale) in zip(keys, group["sites"], strict=False):
            rows = matches.get(key, [])
            evidence = {
                "file": path,
                "line": line,
                "kind": kind,
                "classification": classification,
                "rationale": rationale,
                "source_sha256": hashes,
            }
            if (
                not valid_source
                or counts[key] != 1
                or len(rows) != 1
                or classification not in {"Required independent responsibility", "Legitimate shared dependency"}
                or not rationale.strip()
            ):
                report["sourceReviewEvidence"]["stale"].append(evidence)
                continue
            row = rows[0]
            # Automatic positive proof has precedence; do not overwrite it.
            if row["classification"] != "Unresolved":
                continue
            evidence.update(owner=row["owner"], expression=row["expression"])
            row.update(classification=classification, evidence={"source_review": evidence})
            report["sourceReviewEvidence"]["applied"].append(evidence)


def classify_nutrition_sites(root, report):
    """Attach positive evidence to individual sites. Absence of evidence keeps a site open."""
    locales = ("en", "fa", "de", "es", "nl", "zh")
    catalogue = defaultdict(dict)
    directory = root / "frontend/i18n"
    for locale in locales:
        for stem in (locale, "industrial_form_" + locale, "industrial/base_" + locale, "nutrition/base_" + locale):
            path = (directory / "industrial" if stem.startswith("industrial_form_") else directory) / (stem + ".js")
            source = path.read_text(encoding="utf-8")
            for line in source.splitlines():
                match = re.fullmatch(r'\s*("(?:[^"\\]|\\.)*")\s*:\s*("(?:[^"\\]|\\.)*"),?\s*', line)
                if match:
                    key, text = map(json.loads, match.groups())
                    catalogue[key][locale] = (path.name, text)
    for stem in (
        "solver_alternatives",
        "solver_reports",
        "farmer_nutrition_messages",
        "tissue_messages_en_fa_de",
        "tissue_messages_es_nl_zh",
        "extended_messages",
        "industrial/extended",
        "nutrition/extended",
        "../app/soil/context_messages",
        "../app/tissue/context_messages",
        "../app/soil/science_messages",
        "nutrition_workspace_messages",
    ):
        owner = directory.parent / "app" / "tissue" if stem.startswith("tissue_messages_") else directory
        if stem in {
            "solver_alternatives",
            "solver_reports",
            "farmer_nutrition_messages",
            "nutrition_workspace_messages",
        }:
            owner = directory / "nutrition"
        path = owner / (stem + ".js")
        for locale, messages in json_export_catalogue(path).items():
            for key, text in messages.items():
                catalogue[key][locale] = (path.name, text)

    for locale, messages in industrial_ui_catalogue(directory).items():
        for key, text in messages.items():
            catalogue[key][locale] = (f"industrial_ui_{locale}.js", text)
    # Science labels are composed with the six locale catalogues at runtime.
    for locale, messages in industrial_science_labels(directory).items():
        for key, text in messages.items():
            catalogue[key][locale] = ("science_messages.js", text)
    aliases = dict(re.findall(r'(\w+): "([\w.]+)"', (directory / "nutrition/nutrition.js").read_text(encoding="utf-8")))

    def evidence(key):
        rows = catalogue.get(key, {})
        if not all(lang in rows and isinstance(rows[lang][1], str) and rows[lang][1].strip() for lang in locales):
            return None
        if len({tuple(sorted(re.findall(r"\{\w+\}", rows[lang][1]))) for lang in locales}) != 1:
            return None
        return {"key": key, "catalogues": sorted({rows[lang][0] for lang in locales})}

    prefix = re.search(
        r'export const farmerReportPrefix = "([^"]+)";',
        (directory / "nutrition/nutrition.js").read_text(encoding="utf-8"),
    )
    preparation = (root / "frontend/app/nutrition/farmer_preparation_report.js").read_text(encoding="utf-8")
    handlers = {(item["file"], item["line"], item["kind"]): item for item in report["handlers"]}
    imports = {(b["file"], b.get("local")): b.get("target") for b in report["bindings"]}
    reachable = {x["file"] for x in report["source_links"]["controller_import_paths"] if x["reachable"]}
    equipment = (root / "frontend/app/industrial/equipment_profile_view.js").read_text(encoding="utf-8")
    equipment_event = re.search(r'export const equipmentProfilesChanged = "([^"]+)";', equipment)
    duplicates = {(item["file"], item["line"]) for group in report["duplicateBodies"] for item in group}
    for row in report["candidates"]:
        path, kind, line, code = row["file"], row["kind"], row["line"], row["expression"]
        if path not in reachable:
            continue
        proof = None
        status = "Consolidated"
        if kind == "t":
            literal = re.match(r'^(?:i18n\.)?t\(\s*["\']([\w.:-]+)["\']\s*[,)]', code)
            if literal:
                key = literal.group(1)
                if "." not in key and path.startswith("frontend/app/nutrition/nutrition_") and code.startswith("t("):
                    key = aliases.get(key, "nutritionWorkspace." + key)
                proof = evidence(key)
            elif (
                prefix
                and path == "frontend/app/nutrition/farmer_preparation_report.js"
                and "key=name=>farmerReportPrefix+name;" in preparation
            ):
                match = re.match(r't\(key\("([\w.]+)"\)', code)
                if match:
                    proof = evidence(prefix.group(1) + match.group(1))
            elif prefix and imports.get((path, "farmerKey")) == "frontend/i18n/nutrition/nutrition.js":
                match = re.match(r't\(farmerKey\+"([\w.]+)"\s*[,)]', code)
                if match:
                    proof = evidence(prefix.group(1) + match.group(1))
            if not proof and prefix:
                key_arg, suffix = row.get("keyArgument", {}), row.get("keySuffix", {})
                values = None
                if (
                    path == "frontend/app/nutrition/farmer_preparation_report.js"
                    and key_arg.get("name") == "key"
                    and key_arg.get("alternatives")
                    and (key_arg.get("definition") or {}).get("type") == "Variable"
                    and "key=name=>farmerReportPrefix+name;" in preparation
                    and imports.get((path, "farmerReportPrefix")) == "frontend/i18n/nutrition/nutrition.js"
                ):
                    values = key_arg["alternatives"]
                elif (
                    suffix.get("name") == "farmerKey"
                    and suffix.get("alternatives")
                    and (suffix.get("definition") or {}).get("type") == "ImportBinding"
                    and imports.get((path, "farmerKey")) == "frontend/i18n/nutrition/nutrition.js"
                ):
                    values = suffix["alternatives"]
                if values:
                    options = [evidence(prefix.group(1) + value) for value in values]
                    if all(options):
                        proof = {"alternatives": options, "prefix_owner": "frontend/i18n/nutrition/nutrition.js"}
            if not proof and row.get("alternatives"):
                options = []
                for value in row["alternatives"]:
                    if (
                        "." not in value
                        and path.startswith("frontend/app/nutrition/nutrition_")
                        and code.startswith("t(")
                    ):
                        value = aliases.get(value, "nutritionWorkspace." + value)
                    options.append(evidence(value))
                if all(options):
                    proof = {"alternatives": options}
        elif kind == "computed dispatch or write" and row.get("operation") == "AssignmentExpression":
            receiver, index = row.get("receiver"), row.get("index")
            if receiver and index and receiver["type"] == "Variable" and index["type"] in {"Parameter", "Variable"}:
                proof = {"write_target": receiver, "key_source": index}
                status = "Required independent responsibility"
        elif kind == "textContent" and row.get("producer") and row["producer"]["type"] == "ImportBinding":
            name = row["producer"]["name"]
            module = imports.get((path, name))
            if module in {
                "frontend/app/industrial/industrial_display.js",
                "frontend/app/formatting.js",
                "frontend/app/nutrition/nutrition_value_format.js",
                "frontend/app/farmer_report_format.js",
            }:
                proof = {"import": module, "producer": name}
                status = "Legitimate shared dependency"
        elif kind == "createElement" and re.match(r"document\.createElement\(", code) and row.get("alternatives"):
            proof = {"constructor": code, "tags": row["alternatives"]}
            status = "Required independent responsibility"
        elif kind == "createElement" and re.fullmatch(r'document\.createElement\("[a-z0-9-]+"\)', code):
            # Only the DOM construction site is attributed here. Text, style and events are separate rows.
            proof = {"constructor": code, "scope": row["owner"]}
            status = "Required independent responsibility"
        elif kind == "innerHTML" and (row.get("staticMarkup") or {}).get("literal"):
            markup = row["staticMarkup"]["literal"]
            # Static, source-owned presentation only. Dynamic templates remain open.
            if (
                markup
                and not re.search(
                    r"<\s*(?:script|iframe|object|embed)\b|\son[a-z]+\s*=|(?:javascript|vbscript)\s*:", markup, re.I
                )
                and not re.search(r"\$\{", markup)
            ):
                proof = {
                    "operation": "source-owned literal markup",
                    "literal_line": row["staticMarkup"]["line"],
                    "scope": row["owner"],
                    "length": len(markup),
                }
                status = "Required independent responsibility"
        elif kind in {"innerHTML", "textContent"} and re.fullmatch(
            r'.+\.(?:innerHTML|textContent)\s*=\s*"(?:—|-|)"', code
        ):
            proof = {"operation": "clear or empty display marker", "scope": row["owner"]}
            status = "Required independent responsibility"
        elif kind in {"dispatchControlEvent", "commitControlEdit"}:
            if imports.get((path, kind)) == "frontend/app/dom.js":
                proof = {
                    "import": "frontend/app/dom.js",
                    "method": kind,
                    "events": ["input", "change"] if kind == "commitControlEdit" else [code],
                }
                status = "Legitimate shared dependency"
        elif kind in {"storageGet", "storageSet", "readStoredJson", "writeStoredJson", "recordArchive"}:
            if imports.get((path, kind)) == "frontend/app/storage.js":
                proof = {"import": "frontend/app/storage.js", "method": kind}
                status = "Legitimate shared dependency"
        elif (
            kind in {"getItem", "setItem"}
            and path == "frontend/app/industrial/ble_gateway.js"
            and code.startswith("storage.")
        ):
            proof = {"adapter": "BLE checkpoint storage with platform locking and read-back"}
            status = "Required independent responsibility"
        elif (
            kind == "getItem" and path == "frontend/app/industrial/flowmeter_conversion_view.js" and code == "getItem()"
        ):
            proof = {"callback": "flowmeterConversionControls.getItem", "source": "equipment_profile_view.js"}
            status = "Required independent responsibility"
        elif kind in {"addEventListener", "removeEventListener"}:
            binding = handlers.get((path, line, kind))
            if not binding:
                continue
            options = binding["eventOptions"]
            if (
                not options
                and equipment_event
                and binding["event"] == "equipmentProfilesChanged"
                and imports.get((path, binding["event"])) == "frontend/app/industrial/equipment_profile_view.js"
                and "new Event(equipmentProfilesChanged)" in equipment
            ):
                options = [equipment_event.group(1)]
            if (
                options
                and (
                    binding["callbackType"] == "ArrowFunctionExpression"
                    or (binding["callbackType"] == "Identifier" and binding.get("definition"))
                    or (binding.get("factory") or {}).get("type") == "FunctionName"
                )
                and (path, line) not in duplicates
                and binding["handler"] in code
            ):
                proof = {
                    "callback_owner": binding["owner"],
                    "event": binding["event"],
                    "target": binding.get("target"),
                    "definition": binding.get("definition"),
                    "factory": binding.get("factory"),
                    "events": options,
                }
                status = "Required independent responsibility"
        if proof:
            row.update(classification=status, evidence=proof)
    translated = {
        (row["file"], row["line"], row["expression"]): row["evidence"]
        for row in report["candidates"]
        if row["kind"] == "t" and "evidence" in row
    }
    shared_text = {
        (site["file"], site["line"], site["expression"]): site
        for site in report["sharedOwnerCalls"]
        if site["classification"] == "Legitimate shared dependency"
        and site["target"]
        in {"frontend/i18n/nutrition/nutrition.js", "frontend/i18n/industrial/industrial_labels_v1.js"}
    }
    for row in report["candidates"]:
        if row["kind"] == "textContent" and row["classification"] == "Unresolved":
            identity = (row["file"], row["line"], row.get("value"))
            source = translated.get(identity)
            if source:
                row.update(classification="Consolidated", evidence=source)
            elif identity in shared_text:
                # Exact right-hand side, resolved import binding and published shared owner.
                row.update(classification="Legitimate shared dependency", evidence=shared_text[identity])
    apply_nutrition_source_reviews(root, report, reachable)
    return dict(Counter(row["classification"] for row in report["candidates"] if CONTROLLER_SCOPE.search(row["file"])))


def frontend_ast_inventory(root, offline_modules=None):
    paths = sorted(
        path.relative_to(root).as_posix()
        for path in (root / "frontend").rglob("*")
        if path.is_file() and path.suffix in {".js", ".mjs", ".css"}
    )
    command = ["node", "-e", _FRONTEND_INVENTORY]
    if offline_modules is not None:
        command.append(str(Path(offline_modules).resolve()))
    result = subprocess.run(
        command,
        cwd=root,
        input=json.dumps(paths),
        encoding="utf-8",
        capture_output=True,
        check=False,
    )
    if result.returncode:
        raise RuntimeError("Frontend AST inventory failed: " + result.stderr)
    report = json.loads(result.stdout)
    report["ownership"] = frontend_owner_inventory(report)
    report["source_links"] = source_links(root, report)
    report["controller_site_review"] = classify_nutrition_sites(root, report)
    report["shared_owner_call_review"] = dict(
        Counter(site["classification"] for site in report["sharedOwnerCalls"] if CONTROLLER_SCOPE.search(site["file"]))
    )
    report["cycles"] = components(
        {file: {edge["target"] for edge in edges} for file, edges in report["forward"].items()}
    )
    return report


def diagnostic_variants(value):
    """Extract both conditional branches and simple named fields without evaluating code."""
    if isinstance(value, ast.IfExp):
        yield from diagnostic_variants(value.body)
        yield from diagnostic_variants(value.orelse)
    elif isinstance(value, ast.Constant) and isinstance(value.value, str):
        yield value.value
    elif isinstance(value, ast.JoinedStr):
        parts = []
        for node in value.values:
            if isinstance(node, ast.Constant) and isinstance(node.value, str):
                parts.append(node.value)
            elif (
                isinstance(node, ast.FormattedValue)
                and isinstance(node.value, ast.Name)
                and node.conversion == -1
                and node.format_spec is None
            ):
                parts.append("{" + node.value.id + "}")
            elif (
                isinstance(node, ast.FormattedValue)
                and node.conversion == -1
                and node.format_spec is None
                and isinstance(node.value, ast.Subscript)
                and isinstance(node.value.value, ast.Name)
                and isinstance(node.value.slice, ast.Constant)
                and isinstance(node.value.slice.value, str)
                and node.value.slice.value.isidentifier()
            ):
                parts.append("{" + node.value.value.id + "_" + node.value.slice.value + "}")
            else:
                return
        yield "".join(parts)


def industrial_diagnostic_inventory(root):
    """Inventory literal exception diagnostics; dynamic expressions remain candidates."""
    i18n = root / "frontend/i18n"
    catalogue = industrial_ui_catalogue(i18n)
    sources = sorted(
        set((root / "src/horticalc/industrial").glob("industrial_*.py"))
        | set((root / "src/horticalc/industrial").glob("injection_*.py"))
        | set((root / "src/horticalc/industrial").glob("stock_*.py"))
        | {
            root / "api/industrial/__init__.py",
            root / "src/horticalc/industrial/modbus_read.py",
            root / "src/horticalc/industrial/windows_ble.py",
        }
    )
    occurrences = defaultdict(list)
    dynamic = []
    for path in sources:
        if not path.is_file():
            continue
        relative = path.relative_to(root).as_posix()
        for node in ast.walk(ast.parse(path.read_text(encoding="utf-8"))):
            if not isinstance(node, ast.Raise) or not isinstance(node.exc, ast.Call):
                continue
            call = node.exc
            name = call.func.id if isinstance(call.func, ast.Name) else ""
            if name == "HTTPException":
                value = next((kw.value for kw in call.keywords if kw.arg == "detail"), None)
            elif name == "DeliveryError" and len(call.args) > 1:
                # The first argument is a stable code, the second the display diagnostic.
                value = call.args[1]
            elif name.endswith(("Error", "Exception")) and call.args:
                value = call.args[0]
            else:
                continue
            site = {"file": relative, "line": node.lineno}
            if isinstance(value, ast.Constant) and isinstance(value.value, str):
                occurrences[value.value].append(site)
            elif value is not None:
                variants = list(diagnostic_variants(value))
                # The API only relays these existing diagnostics; it does not own their text.
                expression = ast.unparse(value)
                forwarded = (
                    relative == "api/industrial/__init__.py"
                    and name == "HTTPException"
                    and expression in {"detail", "str(exc)"}
                )
                dynamic.append(
                    {
                        **site,
                        "expression": expression,
                        "kind": "forwarded" if forwarded else "template" if variants else "unresolved",
                        "variants": [
                            {
                                "message": message,
                                "missing_locales": [
                                    locale
                                    for locale in ("en", "fa", "de", "es", "nl", "zh")
                                    if not catalogue.get(locale, {}).get("industrial.ui." + message)
                                ],
                            }
                            for message in variants
                        ],
                    }
                )
    coverage = {}
    for message, sites in sorted(occurrences.items()):
        key = "industrial.ui." + message
        coverage[message] = {
            "sites": sites,
            "missing_locales": [
                locale for locale in ("en", "fa", "de", "es", "nl", "zh") if not catalogue.get(locale, {}).get(key)
            ],
        }
    return {
        "literal_candidates": coverage,
        "candidate_count": len(coverage),
        "covered_count": sum(not row["missing_locales"] for row in coverage.values()),
        "dynamic_candidates": dynamic,
        "dynamic_template_count": sum(len(row["variants"]) for row in dynamic),
        "covered_dynamic_templates": sum(
            not variant["missing_locales"] for row in dynamic for variant in row["variants"]
        ),
        "forwarded_count": sum(row["kind"] == "forwarded" for row in dynamic),
        "unresolved_dynamic_count": sum(row["kind"] == "unresolved" for row in dynamic),
    }


def acid_diagnostic_inventory(root):
    """Literal diagnostic candidates from acid and its chemical model dependencies.

    Candidates may be unreachable in acid review; computed codes and missing-field
    lists are not exhaustively resolved by this inventory.
    """
    sources = ("stock_acid.py", "solution_chemistry.py", "measured_water.py", "solution_equilibrium.py")
    occurrences = defaultdict(list)
    for name in sources:
        tree = ast.parse(
            (root / "src/horticalc" / ("industrial" if name.startswith("stock_") else "nutrition") / name).read_text(
                encoding="utf-8"
            )
        )
        for node in ast.walk(tree):
            code = None
            if (
                isinstance(node, ast.Call)
                and isinstance(node.func, ast.Name)
                and node.func.id == "DeliveryError"
                and node.args
            ):
                code = node.args[0]
            elif isinstance(node, ast.Assign) and any(
                isinstance(target, ast.Subscript)
                and isinstance(target.slice, ast.Constant)
                and target.slice.value == "reason"
                for target in node.targets
            ):
                code = node.value
            # DeliveryError(code or "literal") retains a literal fallback.
            codes = code.values if isinstance(code, ast.BoolOp) and isinstance(code.op, ast.Or) else [code]
            for candidate in codes:
                if isinstance(candidate, ast.Constant) and isinstance(candidate.value, str):
                    occurrences[candidate.value].append({"file": name, "line": node.lineno})
            if isinstance(node, ast.Dict):
                for key, value in zip(node.keys, node.values, strict=False):
                    if (
                        isinstance(key, ast.Constant)
                        and key.value == "reason"
                        and isinstance(value, ast.Constant)
                        and isinstance(value.value, str)
                        and re.fullmatch(r"[a-z][a-z0-9_]*", value.value)
                    ):
                        occurrences[value.value].append({"file": name, "line": value.lineno})
    catalogue = json_export_catalogue(root / "frontend/i18n/nutrition/nutrition_workspace_messages.js")
    coverage = {}
    for code, sites in sorted(occurrences.items()):
        key = "stock.acidReason." + code
        coverage[code] = {
            "sites": sites,
            "missing_locales": [
                locale for locale in ("en", "fa", "de", "es", "nl", "zh") if not catalogue.get(locale, {}).get(key)
            ],
        }
    return {
        "literal_candidates": coverage,
        "candidate_count": len(coverage),
        "covered_count": sum(not row["missing_locales"] for row in coverage.values()),
    }


def shared_nutrition_typography_candidates(root):
    """Scan explicit nutrition selectors in shared CSS; inherited rules need separate review."""
    scope = re.compile(r"nutrition|solver|stock|industrial|farmer-report", re.I)
    declaration = re.compile(r"\b(font(?:-size|-family|-weight)?|line-height)\s*:\s*([^;{}]+);")
    candidates = []
    for path in sorted((root / "frontend/styles").glob("*.css")):
        source = path.read_text(encoding="utf-8")
        for rule in re.finditer(r"([^{}]+)\{([^{}]*)\}", source):
            selector, body = rule.groups()
            if not scope.search(selector):
                continue
            for match in declaration.finditer(body):
                value = match[2].strip()
                if not value.startswith("var("):
                    candidates.append(
                        {
                            "file": str(path.relative_to(root)),
                            "selector": selector.strip(),
                            "property": match[1],
                            "value": value,
                        }
                    )
    return {
        "literal_candidates": candidates,
        "candidate_count": len(candidates),
        "scope": "explicit selector regex; no computed-style or inherited-rule acceptance",
    }


def fertilizer_bank_inventory(root):
    """Audit the single shipped fertilizer catalogue against the approved manifest."""
    path = root / "data/nutrition/fertilizers.csv"
    manifest = json.loads((root / "data/nutrition/greenhouse_catalogue_manifest.json").read_text(encoding="utf-8"))
    with path.open(encoding="utf-8", newline="") as handle:
        rows = list(csv.DictReader(handle))
    names = Counter(row.get("Düngername", "").strip() for row in rows)
    identities = Counter(row.get("CatalogueId", "").strip() for row in rows)
    approved = set(manifest["fertilizers"])
    missing = sorted(approved - names.keys())
    unexpected = sorted(names.keys() - approved)
    duplicate_names = sorted(name for name, count in names.items() if count > 1)
    duplicate_ids = sorted(identity for identity, count in identities.items() if count > 1)
    missing_ids = identities.get("", 0)
    valid = sum(names[name] == 1 for name in approved)
    return {
        "owner": "data/nutrition/fertilizers.csv",
        "approved_count": len(approved),
        "shipped_count": len(rows),
        "matched_approved_count": valid,
        "unique_nonempty_id_count": len(identities) - int("" in identities),
        "missing_names": missing,
        "unexpected_names": unexpected,
        "duplicate_names": duplicate_names,
        "duplicate_ids": duplicate_ids,
        "missing_ids": missing_ids,
        "complete": len(rows) == len(approved)
        and not any((missing, unexpected, duplicate_names, duplicate_ids, missing_ids)),
        "scope": "Shipped bank names and catalogue identifiers; not assay or runtime acceptance",
    }


def formula_bank_inventory(root):
    """Distinguish shipped scientific targets from historical regression fixtures."""
    shipped = root / "data/nutrient_solutions"
    historical = root / "tests/fixtures/legacy_catalogue/data/nutrient_solutions"
    if not shipped.is_dir() or not historical.is_dir():
        raise ValueError("Incomplete formula bank or historical reference fixtures")
    live = {path.name: hashlib.sha256(path.read_bytes()).hexdigest() for path in shipped.glob("*.yml")}
    fixture = {path.name: hashlib.sha256(path.read_bytes()).hexdigest() for path in historical.glob("*.yml")}
    common = set(live) & set(fixture)
    return {
        "shipped_count": len(live),
        "historical_fixture_count": len(fixture),
        "historical_missing_from_shipped": sorted(set(fixture) - set(live)),
        "shipped_additions": sorted(set(live) - set(fixture)),
        "identical_historical_files": sum(live[name] == fixture[name] for name in common),
        "changed_historical_files": sorted(name for name in common if live[name] != fixture[name]),
    }


def components(graph):
    """Return strongly connected components with at least two distinct modules."""
    index = {}
    low = {}
    stack = []
    active = set()
    output = []

    def visit(node):
        index[node] = low[node] = len(index)
        stack.append(node)
        active.add(node)
        for child in sorted(graph.get(node, ())):
            if child not in index:
                visit(child)
                low[node] = min(low[node], low[child])
            elif child in active:
                low[node] = min(low[node], index[child])
        if low[node] == index[node]:
            group = []
            while True:
                child = stack.pop()
                active.remove(child)
                group.append(child)
                if child == node:
                    break
            if len(group) > 1:
                output.append(sorted(group))

    for node in sorted(graph):
        if node not in index:
            visit(node)
    return sorted(output)


def global_candidates(source, path):
    """Potential unresolved globals, including inside deferred functions."""
    table = symtable.symtable(source, path, "exec")
    bound = {
        symbol.get_name()
        for symbol in table.get_symbols()
        if symbol.is_assigned() or symbol.is_imported() or symbol.is_namespace()
    }
    allowed = bound | set(dir(builtins)) | IMPLICIT_GLOBALS
    result = set()
    pending = [table]
    while pending:
        current = pending.pop()
        pending.extend(current.get_children())
        for symbol in current.get_symbols():
            name = symbol.get_name()
            if symbol.is_global() and symbol.is_referenced() and name not in allowed:
                result.add(name)
    return sorted(result)


def body_fingerprint(node):
    body = list(node.body)
    if (
        body
        and isinstance(body[0], ast.Expr)
        and isinstance(body[0].value, ast.Constant)
        and isinstance(body[0].value.value, str)
    ):
        body.pop(0)
    if sum(1 for statement in body for _ in ast.walk(statement)) < 25:
        return None
    shape = (
        ast.dump(node.args, include_attributes=False)
        + "|"
        + "|".join(ast.dump(statement, include_attributes=False) for statement in body)
    )
    return hashlib.sha256(shape.encode()).hexdigest()


def nutrition_typography_inventory(root, style_paths):
    """Measure direct central references separately from inherited/local/literal values."""
    owners = (
        "frontend/styles/agrinest-palette.css",
        "frontend/styles/base.css",
        "frontend/styles/themes.css",
        "frontend/styles/agrinest-global-skin.css",
    )
    central_tokens = set()
    for owner in owners:
        path = root / owner
        if path.is_file():
            central_tokens.update(re.findall(r"(?m)^\s*(--[\w-]+)\s*:", path.read_text(encoding="utf-8")))
    inventory = {}
    pattern = re.compile(r"(?im)(?:^|(?<=[;{]))\s*(font-family|font-size|font-weight|line-height|font)\s*:\s*([^;}]+)")
    for path in style_paths:
        source = re.sub(r"/\*.*?\*/", "", path.read_text(encoding="utf-8"), flags=re.S)
        counts = Counter()
        candidates = []
        for match in pattern.finditer(source):
            prop, value = match.groups()
            value = re.sub(r"\s*!important\s*$", "", value.strip(), flags=re.I)
            refs = set(re.findall(r"var\(\s*(--[\w-]+)", value))
            if value.lower() in {"inherit", "unset", "revert", "revert-layer", "normal"}:
                kind = "inherited_or_intrinsic"
            elif refs and refs <= central_tokens:
                kind = "central_reference"
            elif refs:
                kind = "local_or_unresolved_reference"
            else:
                kind = "literal_or_expression"
            counts[kind] += 1
            if kind not in {"central_reference", "inherited_or_intrinsic"}:
                candidates.append(
                    {"property": prop, "value": value, "noncentral_tokens": sorted(refs - central_tokens)}
                )
        inventory[path.relative_to(root).as_posix()] = {
            "declarations": sum(counts.values()),
            "classification": dict(counts),
            "candidates": candidates,
        }
    return inventory


def javascript_dynamic_import_candidates(source, relative):
    """Flag literal and computed import() sites without evaluating JavaScript."""
    result = []
    for match in re.finditer(r"\bimport\s*\(\s*", source):
        literal = re.match(r"""(["'])([^"'\n]+)\1\s*(?=[,)])""", source[match.end() :])
        result.append(
            {
                "file": relative,
                "line": source.count("\n", 0, match.start()) + 1,
                "literal_target": literal[2] if literal else None,
            }
        )
    return result


STOCK_CONTRACT_PATH = "frontend/app/industrial/stock_scientific_contract.js"


def stock_contract_source(root):
    """Generate the offline JS contract from scientific source, without importing runtime modules."""

    def tree(name):
        return ast.parse(
            (root / "src/horticalc" / ("industrial" if name.startswith("stock_") else "nutrition") / name).read_text(
                encoding="utf-8"
            )
        )

    acid = tree("stock_acid.py")
    models = tree("stock_models.py")
    stock_chemistry = tree("stock_chemistry.py")
    temperature = tree("solution_temperature.py")

    def class_fields(source, name):
        cls = next(node for node in source.body if isinstance(node, ast.ClassDef) and node.name == name)
        return {
            node.target.id: node
            for node in cls.body
            if isinstance(node, ast.AnnAssign) and isinstance(node.target, ast.Name)
        }

    def literal(source, name, field):
        annotation = class_fields(source, name)[field].annotation
        if (
            not isinstance(annotation, ast.Subscript)
            or not isinstance(annotation.value, ast.Name)
            or annotation.value.id != "Literal"
        ):
            raise ValueError(f"{name}.{field} no longer uses a Literal")
        return list(ast.literal_eval(annotation.slice))

    def bounds(source, name, field):
        declaration = class_fields(source, name)[field]
        value = declaration.value
        if (
            value is None
            and isinstance(declaration.annotation, ast.Name)
            and declaration.annotation.id == "FiniteFloat"
        ):
            return {}
        if not isinstance(value, ast.Call) or not isinstance(value.func, ast.Name) or value.func.id != "Field":
            raise ValueError(f"{name}.{field} no longer uses Field")
        return {
            kw.arg: ast.literal_eval(kw.value)
            for kw in value.keywords
            if kw.arg in {"gt", "ge", "lt", "le", "min_length", "max_length"}
        }

    def constant(name):
        node = next(
            node
            for node in temperature.body
            if isinstance(node, ast.Assign)
            and any(isinstance(target, ast.Name) and target.id == name for target in node.targets)
        )
        value = ast.literal_eval(node.value)
        return int(value) if int(value) == value else value

    def function(source, name):
        return next(node for node in ast.walk(source) if isinstance(node, ast.FunctionDef) and node.name == name)

    def comparison(owner, left, operator, right):
        matches = [
            node
            for node in ast.walk(owner)
            if isinstance(node, ast.Compare)
            and len(node.ops) == 1
            and isinstance(node.ops[0], operator)
            and ast.unparse(node.left) == left
            and ast.unparse(node.comparators[0]) == right
        ]
        if len(matches) != 1:
            raise ValueError(f"Scientific predicate changed: {left} / {right}")
        return matches[0]

    endpoint_owner = next(
        node for node in acid.body if isinstance(node, ast.ClassDef) and node.name == "UreaSulfuricEndpoint"
    )
    ph = comparison(function(endpoint_owner, "validate_assay"), "self.target_ph", ast.Gt, "self.inlet_ph")
    residual = comparison(
        function(acid, "_manual_water_treatments"), "advice.residual_meq_l", ast.Gt, "advice.alkalinity_meq_l"
    )
    point_owner = function(stock_chemistry, "assess_stock_points")
    carbon = [
        node.left.value
        for node in ast.walk(point_owner)
        if isinstance(node, ast.Compare)
        and len(node.ops) == 1
        and isinstance(node.ops[0], ast.NotIn)
        and isinstance(node.left, ast.Constant)
        and isinstance(node.left.value, str)
        and ast.unparse(node.comparators[0]) == "stream.totals_mol_per_kg_water"
    ]
    minimum = [
        node.comparators[0].value
        for node in ast.walk(point_owner)
        if isinstance(node, ast.Compare)
        and len(node.ops) == 1
        and isinstance(node.ops[0], ast.Lt)
        and ast.unparse(node.left) == "value"
        and isinstance(node.comparators[0], ast.Constant)
        and type(node.comparators[0].value) in (int, float)
    ]
    if len(carbon) != 1 or len(minimum) != 1:
        raise ValueError("Stock inventory predicates changed; review JS translation before regenerating")

    chemistry = json.loads((root / "src/horticalc/nutrition/chemistry_25c.json").read_text(encoding="utf-8"))
    data = {
        "acidBank": {
            "irrigation": literal(acid, "IrrigationAcidAdvice", "chemical"),
            # WaterAcidAdvice inherits the preparation chemical declaration.
            "preparation": literal(acid, "AcidProduct", "chemical"),
        },
        "endpointKeys": list(class_fields(acid, "UreaSulfuricEndpoint")),
        "chemistryBases": chemistry["bases"],
        "temperature": {"ge": constant("TEMPERATURE_MIN_C"), "le": constant("TEMPERATURE_MAX_C")},
        "measuredPh": bounds(models, "StockChemistryPoint", "measured_ph"),
        "phaseScopes": literal(models, "StockChemistryPoint", "phase_scope"),
        "streams": bounds(models, "StockChemistryPoint", "streams"),
        "points": bounds(models, "StockSettings", "chemistry_points"),
        "solvent": bounds(models, "ChemistryStream", "solvent_kg"),
        "chemistryRequiredComponent": carbon[0],
        "chemistryComponentMinimum": minimum[0],
        "irrigationFields": {
            name: bounds(acid, "IrrigationAcidAdvice", name)
            for name in ("target_ph", "concentration_wt_percent", "density_g_ml", "water_temperature_c")
        },
        "waterFields": {
            name: bounds(models, "InventoryChemistryEvidence", name)
            for name in ("measured_ph", "alkalinity_mg_l_as_caco3")
        },
        "solutionFields": {
            name: bounds(models, "InventoryChemistryEvidence", field)
            for name, field in (
                ("solvent_kg_per_l", "solvent_kg_per_l"),
                ("inorganic_carbon_mmol_per_l", "inorganic_carbon_mmol_per_l"),
                ("measured_final_ph", "measured_ph"),
            )
        },
        "endpointFields": {
            name: bounds(acid, "UreaSulfuricEndpoint", name) for name in class_fields(acid, "UreaSulfuricEndpoint")
        },
        "preparationFields": {
            **{
                name: bounds(acid, "WaterAcidAdvice", name)
                for name in ("water_liters", "alkalinity_meq_l", "residual_meq_l")
            },
            **{name: bounds(acid, "AcidProduct", name) for name in ("concentration_wt_percent", "density_g_ml")},
        },
    }
    validator = next(
        node for node in acid.body if isinstance(node, ast.FunctionDef) and node.name == "_validate_urea_sulfuric_mass"
    )
    predicate = validator.body[0]
    allowed = (ast.Compare, ast.Gt, ast.BinOp, ast.Add, ast.Mult, ast.Div, ast.Name, ast.Load, ast.Constant)
    if (
        not isinstance(predicate, ast.If)
        or not isinstance(predicate.test, ast.Compare)
        or len(predicate.test.ops) != 1
        or not all(isinstance(node, allowed) for node in ast.walk(predicate.test))
        or any(
            isinstance(node, ast.Constant) and type(node.value) not in (int, float) for node in ast.walk(predicate.test)
        )
    ):
        raise ValueError("Mass validator changed; review JS translation before regenerating")
    names = {node.id for node in ast.walk(predicate.test) if isinstance(node, ast.Name)}
    if names != {"nitrogen_wt_percent", "sulfur_wt_percent"}:
        raise ValueError("Unexpected mass validator inputs")
    expression = ast.unparse(predicate.test)
    return (
        "// Generated by scripts/audit_nutrition_architecture.py --write-stock-contract; do not edit.\n"
        "// Offline input contract only; Python remains authoritative for scientific acceptance.\n"
        "export const stockScientificContract = " + json.dumps(data, ensure_ascii=False, indent=2) + ";\n\n"
        "export function finiteWithinScientificBounds(value, rule) {\n"
        "  return Number.isFinite(value) && (rule.gt == null || value > rule.gt) && (rule.ge == null || value >= rule.ge)\n"
        "    && (rule.lt == null || value < rule.lt) && (rule.le == null || value <= rule.le);\n"
        "}\n\n"
        "export function ureaSulfuricMassExceeds(nitrogen_wt_percent, sulfur_wt_percent) {\n"
        f"  return {expression};\n"
        "}\n\n"
        "export function acidEndpointRaisesPh(target_ph, inlet_ph) {\n"
        f"  return {ast.unparse(ph).replace('self.', '')};\n"
        "}\n\n"
        "export function acidRaisesAlkalinity(residual_meq_l, alkalinity_meq_l) {\n"
        f"  return {ast.unparse(residual).replace('advice.', '')};\n"
        "}\n"
    )


def stock_contract_inventory(root):
    expected = stock_contract_source(root)
    path = root / STOCK_CONTRACT_PATH
    return {
        "file": STOCK_CONTRACT_PATH,
        "matches_scientific_source": path.is_file() and path.read_text(encoding="utf-8") == expected,
    }


def scientific_definition_candidates(tree, relative, inventory):
    """Short exact AST matches, including validators and schema declarations.

    Equal syntax is a review signal only: distinct schemas, scope and safety
    gates may intentionally have equal constraints.
    """
    parents = {child: parent for parent in ast.walk(tree) for child in ast.iter_child_nodes(parent)}

    def owner(node):
        scopes = []
        while node in parents:
            node = parents[node]
            if isinstance(node, (*FUNCTIONS, ast.ClassDef)):
                scopes.append(node.name)
        return ".".join(reversed(scopes))

    def record(kind, signature, node, name):
        key = hashlib.sha256(signature.encode()).hexdigest()
        inventory[kind][key].append(
            {
                "file": relative,
                "owner": owner(node),
                "name": name,
                "line": node.lineno,
            }
        )

    for node in ast.walk(tree):
        if isinstance(node, ast.If) and any(isinstance(item, ast.Raise) for item in node.body):
            record("validation_predicates", ast.dump(node.test, include_attributes=False), node, "if")
        elif isinstance(node, FUNCTIONS) and isinstance(parents.get(node), ast.ClassDef):
            fingerprint = body_fingerprint(node)
            if fingerprint:
                record("class_method_bodies", fingerprint, node, node.name)
        elif (
            isinstance(node, ast.AnnAssign)
            and isinstance(parents.get(node), ast.ClassDef)
            and isinstance(node.target, ast.Name)
        ):
            record("schema_field_declarations", ast.dump(node, include_attributes=False), node, node.target.id)
    for node in tree.body:
        if not isinstance(node, (ast.Assign, ast.AnnAssign)):
            continue
        targets = node.targets if isinstance(node, ast.Assign) else [node.target]
        for target in targets:
            if isinstance(target, ast.Name) and target.id.isupper() and node.value is not None:
                try:
                    ast.literal_eval(node.value)
                except (ValueError, TypeError, SyntaxError):
                    continue
                signature = target.id + ":" + ast.dump(node.value, include_attributes=False)
                record("constant_declarations", signature, node, target.id)


def inventory_delta(previous, current):
    """Compare explicit inventories, not percentages of architectural acceptance."""
    before = previous["source_inventory"]
    after = current["source_inventory"]
    return {
        domain: {
            "before": len(before.get(domain, [])),
            "after": len(after.get(domain, [])),
            "added": sorted(set(after.get(domain, [])) - set(before.get(domain, []))),
            "removed": sorted(set(before.get(domain, [])) - set(after.get(domain, []))),
        }
        for domain in sorted(set(before) | set(after))
    }


CONTROLLER_SCOPE = re.compile(
    r"^frontend/app/(?:(?:nutrition|industrial)/[^/]+|(?:nutrition|solver|stock|industrial|injection|farmer|acid_|"
    r"calculator|equipment_profile|sensor_monitor|flowmeter|ble_gateway|virtual_wired|"
    r"browser_catalogue_storage|inventory_controls|solution_chemistry|"
    r"fertilizer_)[^/]*|water|history|profiles|editor|main)\.js$"
)
HTTP_METHODS = {"getJson": "GET", "postJson": "POST", "putJson": "PUT", "deleteJson": "DELETE"}
JS_API_EXPORT = re.compile(r"(?m)^export\s+(?:(?:async\s+)?function|const)\s+([\w$]+)\b")
JS_API_CALL = re.compile(r"\bapi\.([A-Za-z_$][\w$]*)\s*\(")
JS_LITERAL_HTTP = re.compile(
    r"""\b(getJson|postJson|putJson|deleteJson|fetch|request)\s*\(\s*(["'\x60])(/[^"'\x60\n]+)\2"""
)


def nutrition_controller_inventory(root, js_paths):
    """Match literal HTTP routes and named client calls; not runtime reachability."""
    server = defaultdict(list)

    def normalized(path):
        path = re.sub(r"\$\{encodeURIComponent\(\w+\)\}", "{}", path)
        return re.sub(r"\{[^{}]+\}", "{}", path)

    for relative in ("api/app.py", "api/industrial/__init__.py"):
        tree = ast.parse((root / relative).read_text(encoding="utf-8"))
        for node in tree.body:
            if not isinstance(node, FUNCTIONS):
                continue
            for decorator in node.decorator_list:
                if not isinstance(decorator, ast.Call) or not decorator.args:
                    continue
                function = decorator.func
                argument = decorator.args[0]
                if (
                    isinstance(function, ast.Attribute)
                    and isinstance(function.value, ast.Name)
                    and function.value.id in {"app", "router"}
                    and function.attr in {"get", "post", "put", "delete", "patch"}
                    and isinstance(argument, ast.Constant)
                    and isinstance(argument.value, str)
                ):
                    route = (function.attr.upper(), normalized(argument.value))
                    server[route].append(
                        {
                            "file": relative,
                            "handler": node.name,
                            "line": node.lineno,
                            "path": argument.value,
                        }
                    )

    # Resolve named domain exports through the composition layer. A function
    # removed from the facade must not be counted just because its file exists.
    facade = root / "frontend/app/api.js"
    adapter = facade.read_text(encoding="utf-8")
    methods = {}
    owners = defaultdict(list)
    adapter_paths = set()
    missing_exports = []

    def collect(path, source, exposed=None):
        relative = path.relative_to(root).as_posix()
        adapter_paths.add(relative)
        exports = list(JS_API_EXPORT.finditer(source))
        found = set()
        for index, export in enumerate(exports):
            local = export[1]
            if exposed is not None and local not in exposed:
                continue
            found.add(local)
            name = exposed[local] if exposed is not None else local
            owners[name].append(relative)
            end = exports[index + 1].start() if index + 1 < len(exports) else len(source)
            routes = methods.setdefault(name, [])
            for match in JS_LITERAL_HTTP.finditer(source[export.end() : end]):
                method = HTTP_METHODS.get(match[1])
                if method:
                    route = (method, normalized(match[3]))
                    routes.append(
                        {
                            "method": method,
                            "path": match[3],
                            "server_owners": server.get(route, []),
                        }
                    )
        for local in sorted(set(exposed or {}) - found):
            missing_exports.append({"file": relative, "name": local})

    collect(facade, adapter)
    for names, module in re.findall(r"""export\s*\{([^{}]*)\}\s*from\s*["'](\./[\w-]+/api_v1\.js)["']""", adapter):
        exposed = {}
        for item in names.split(","):
            if item.strip():
                parts = re.split(r"\s+as\s+", item.strip())
                exposed[parts[0]] = parts[-1]
        path = facade.parent / module
        collect(path, path.read_text(encoding="utf-8") if path.is_file() else "", exposed)

    files, calls, raw, factories = [], [], [], []
    for path in js_paths:
        relative = path.relative_to(root).as_posix()
        if not CONTROLLER_SCOPE.fullmatch(relative) or relative in adapter_paths:
            continue
        files.append(relative)
        source = path.read_text(encoding="utf-8")
        for match in JS_API_CALL.finditer(source):
            name = match[1]
            routes = methods.get(name, [])
            calls.append(
                {
                    "file": relative,
                    "line": source.count("\n", 0, match.start()) + 1,
                    "method": name,
                    "export_exists": name in methods,
                    "unique_server_owner": len(owners[name]) == 1
                    and bool(routes)
                    and all(len(row["server_owners"]) == 1 for row in routes),
                }
            )
        for match in JS_LITERAL_HTTP.finditer(source):
            raw.append(
                {
                    "file": relative,
                    "line": source.count("\n", 0, match.start()) + 1,
                    "transport": match[1],
                    "path": match[3],
                }
            )
        for match in JS_API_EXPORT.finditer(source):
            if match[1].startswith(("create", "mount")):
                factories.append({"file": relative, "name": match[1]})

    routes = [row for rows in methods.values() for row in rows]
    return {
        "scoped_files": files,
        "controller_factory_candidates": factories,
        "named_api_calls": calls,
        "named_api_call_count": len(calls),
        "resolved_named_api_call_count": sum(row["unique_server_owner"] for row in calls),
        "unresolved_named_api_calls": [row for row in calls if not row["unique_server_owner"]],
        "raw_transport_candidates": raw,
        "client_route_count": len(routes),
        "unique_client_route_owner_count": sum(len(row["server_owners"]) == 1 for row in routes),
        "server_route_count": sum(len(rows) for rows in server.values()),
        "duplicate_server_route_candidates": [
            {"method": method, "path": path, "owners": rows}
            for (method, path), rows in sorted(server.items())
            if len(rows) > 1
        ],
        "client_methods": methods,
        "client_adapter_paths": sorted(adapter_paths),
        "client_method_owners": dict(owners),
        "missing_client_exports": missing_exports,
        "duplicate_client_exports": {k: v for k, v in owners.items() if len(v) > 1},
        "limitations": [
            "Lexical JS matching covers the declared nutrition file scope and literal HTTP calls.",
            "Computed URLs, indirect dispatch, DOM bindings, state ownership and runtime behavior require separate review.",
        ],
    }


def collect(root):
    required = ("src/horticalc", "api", "frontend/app", "frontend/i18n", "frontend/styles", "tests", "scripts")
    absent = [folder for folder in required if not (root / folder).is_dir()]
    if absent:
        raise ValueError("Incomplete architecture source tree: " + ", ".join(absent))
    python_paths = sorted(path for folder in ("src", "api") for path in (root / folder).rglob("*.py"))
    js_paths = sorted((root / "frontend").rglob("*.js"))
    py_sources = {module_name(path, root): path for path in python_paths}
    js_sources = {path.resolve(): path.relative_to(root).as_posix() for path in js_paths}
    eager, all_edges, runtime_edges, js_graph = {}, {}, {}, {}
    import_sites, dynamic_imports = [], []
    duplicate_bodies, same_names = defaultdict(list), defaultdict(list)
    scientific_candidates = defaultdict(lambda: defaultdict(list))
    top_level_definitions = defaultdict(list)
    private, unresolved, parse_errors, large = [], [], [], []
    missing_python = []
    counts = Counter()
    for folder in ("src", "api", "frontend", "tests", "scripts"):
        for path in (root / folder).rglob("*"):
            if path.suffix not in {".py", ".js", ".mjs", ".cjs", ".html"} or not path.is_file():
                continue
            if any(part in {"node_modules", "__pycache__", ".venv", "dist", "vendor"} for part in path.parts):
                continue
            counts.update(IDENTIFIER.findall(path.read_text(encoding="utf-8")))
    for module, path in sorted(py_sources.items()):
        relative = path.relative_to(root).as_posix()
        source = path.read_text(encoding="utf-8")
        try:
            tree = ast.parse(source, filename=relative)
            for node in tree.body:
                if isinstance(node, (*FUNCTIONS, ast.ClassDef)):
                    top_level_definitions[node.name].append(
                        {
                            "module": module,
                            "file": relative,
                            "line": node.lineno,
                        }
                    )
            sites = python_import_sites(tree, module, path.name == "__init__.py", py_sources)
            calls = python_dynamic_import_candidates(tree, module, py_sources, path.name == "__init__.py")
            dynamic_imports.extend(calls)
            sites.extend(
                {
                    "source": module,
                    "target": target,
                    "line": call["line"],
                    "context": call["context"],
                    "conditional": call["conditional"],
                    "kind": "dynamic_literal",
                }
                for call in calls
                for target in call["resolved_targets"]
            )
            import_sites.extend(sites)
            eager[module] = {site["target"] for site in sites if site["context"] == "eager"}
            all_edges[module] = {site["target"] for site in sites}
            runtime_edges[module] = {site["target"] for site in sites if site["context"] != "type_checking"}
            if not SCOPE.search(relative):
                continue
            scientific_definition_candidates(tree, relative, scientific_candidates)
            missing = unresolved_relative_python_modules(tree, module, path.name == "__init__.py", py_sources)
            if missing:
                missing_python.append({"file": relative, "imports": missing})
            candidates = global_candidates(source, relative)
            if candidates:
                unresolved.append({"file": relative, "names": candidates})
        except SyntaxError as error:
            parse_errors.append({"file": relative, "line": error.lineno, "message": error.msg})
            continue
        for node in tree.body:
            if not isinstance(node, FUNCTIONS):
                continue
            location = {"file": relative, "name": node.name, "line": node.lineno}
            same_names[node.name].append(location)
            fingerprint = body_fingerprint(node)
            if fingerprint:
                duplicate_bodies[fingerprint].append(location)
            if node.name.startswith("_") and not node.name.startswith("__") and counts[node.name] == 1:
                private.append(location)
            length = node.end_lineno - node.lineno + 1
            if length >= 150:
                large.append({**location, "lines": length})
    js_names = defaultdict(list)
    missing_js = []
    dynamic_js = []
    for path in js_paths:
        relative = path.relative_to(root).as_posix()
        source = path.read_text(encoding="utf-8")
        js_graph[relative] = set()
        dynamic_js.extend(javascript_dynamic_import_candidates(source, relative))
        for target in JS_IMPORT.findall(source):
            candidate = (path.parent / target).resolve()
            options = (candidate, candidate.with_suffix(".js"), candidate / "index.js")
            resolved = next((js_sources[item] for item in options if item in js_sources), None)
            if resolved:
                js_graph[relative].add(resolved)
            elif not candidate.exists():
                missing_js.append({"file": relative, "import": target})
        if SCOPE.search(relative):
            for match in JS_FUNCTION.finditer(source):
                js_names[match[1]].append({"file": relative, "line": source.count("\n", 0, match.start()) + 1})
    style_paths = sorted(
        path
        for directory in ("frontend/styles", "frontend/app/industrial", "frontend/app/nutrition")
        for path in (root / directory).glob("*.css")
        if path.name.startswith(("nutrition-", "industrial-", "stock"))
    )
    literal_styles = []
    for path in style_paths:
        source = re.sub(r"/\*.*?\*/", "", path.read_text(encoding="utf-8"), flags=re.S)
        for match in re.finditer(r"(?im)(?:^|[;{])\s*(?:--[\w-]+|[\w-]+)\s*:\s*([^;}]+)", source):
            value = match[1]
            if re.search(r"#[0-9a-f]{3,8}\b|\b(?:rgb|hsl)a?\s*\(", value, re.I) or (
                re.search(r"\bfont-family\s*:", match[0], re.I)
                and value.strip() not in {"inherit", "unset", "revert"}
                and "var(--" not in value
            ):
                literal_styles.append(
                    {"file": path.relative_to(root).as_posix(), "declaration": match[0].lstrip(";{ \n").strip()}
                )
    # File inventory includes bank data and markup without claiming semantic acceptance.
    source_inventory = {}
    for folder in ("src/horticalc", "api", "frontend", "data", "recipes"):
        source_inventory[folder] = sorted(
            path.relative_to(root).as_posix()
            for path in (root / folder).rglob("*")
            if path.is_file()
            and path.suffix in {".py", ".js", ".html", ".css", ".svg", ".json", ".csv", ".yml", ".yaml"}
            and not any(part in {"node_modules", "__pycache__", ".venv", "dist", "vendor"} for part in path.parts)
        )

    def scoped_cycles(graph):
        return [
            group
            for group in components(graph)
            if any(SCOPE.search(node) or SCOPE.search(node.replace(".", "/")) for node in group)
        ]

    return {
        "scope": "Nutrition, stock preparation, industrial injection and related core/API/frontend",
        "inventory": {
            "python_modules": len(py_sources),
            "javascript_files": len(js_paths),
            "scoped_python_modules": sum(
                bool(SCOPE.search(path.relative_to(root).as_posix())) for path in python_paths
            ),
            "scoped_javascript_files": sum(bool(SCOPE.search(path.relative_to(root).as_posix())) for path in js_paths),
            "nutrition_industrial_stylesheets": len(style_paths),
        },
        "source_inventory": source_inventory,
        "dependency_graphs": {
            "python_eager": {name: sorted(edges) for name, edges in sorted(eager.items())},
            "python_runtime": {name: sorted(edges) for name, edges in sorted(runtime_edges.items())},
            "python_all": {name: sorted(edges) for name, edges in sorted(all_edges.items())},
            "javascript_relative": {name: sorted(edges) for name, edges in sorted(js_graph.items())},
        },
        "scientific_definition_candidates": {
            kind: [entries for entries in groups.values() if len(entries) > 1]
            for kind, groups in sorted(scientific_candidates.items())
        },
        "domain_import_inventory": domain_import_inventory(root, py_sources, js_graph, import_sites),
        "nutrition_controller_inventory": nutrition_controller_inventory(root, js_paths),
        "reviewed_owner_inventory": reviewed_owner_inventory(top_level_definitions),
        "additional_owners": reviewed_owner_inventory(top_level_definitions, ADDITIONAL_OWNERS),
        "repository_reference_candidates": repository_reference_candidates(root),
        "central_nutrition_catalogue_coverage": nutrition_catalogue_coverage(root),
        "central_industrial_catalogue_coverage": industrial_catalogue_coverage(root),
        "delivery_reasons": delivery_reason_inventory(root),
        "formula_bank_inventory": formula_bank_inventory(root),
        "fertilizer_bank_inventory": fertilizer_bank_inventory(root),
        "stock_contract_inventory": stock_contract_inventory(root),
        "acid_diagnostic_inventory": acid_diagnostic_inventory(root),
        "industrial_diagnostic_inventory": industrial_diagnostic_inventory(root),
        "shared_nutrition_typography_candidates": shared_nutrition_typography_candidates(root),
        "unresolved_relative_python_module_candidates": missing_python,
        "literal_nutrition_industrial_style_candidates": literal_styles,
        "nutrition_typography_inventory": nutrition_typography_inventory(root, style_paths),
        "parse_errors": parse_errors,
        "potential_unresolved_python_globals": unresolved,
        "eager_python_cycles": scoped_cycles(eager),
        "all_python_import_cycle_candidates": scoped_cycles(all_edges),
        "runtime_python_import_cycle_candidates": scoped_cycles(runtime_edges),
        "python_import_sites": import_sites,
        "python_import_context_counts": dict(Counter(site["context"] for site in import_sites)),
        "python_dynamic_import_candidates": dynamic_imports,
        "javascript_dynamic_import_candidates": dynamic_js,
        "javascript_import_cycle_candidates": scoped_cycles(js_graph),
        "unresolved_relative_javascript_import_candidates": missing_js,
        "identical_python_function_body_candidates": [
            entries for entries in duplicate_bodies.values() if len({item["file"] for item in entries}) > 1
        ],
        "parallel_python_name_candidates": {
            name: entries for name, entries in sorted(same_names.items()) if len({item["file"] for item in entries}) > 1
        },
        "parallel_javascript_name_candidates": {
            name: entries for name, entries in sorted(js_names.items()) if len({item["file"] for item in entries}) > 1
        },
        "unreferenced_private_python_candidates": private,
        "large_python_responsibility_candidates": large,
        "limitations": [
            "Static inventory only; no numerical, runtime, dynamic import, UI or equipment acceptance.",
            "Name overlap and identical bodies are review candidates, not proof of duplicate responsibility.",
            "Exact AST matches of short validation predicates, class methods, constants and schema fields are review candidates, not deletion authorization.",
            "Token counts include tests, comments and strings; reflection may hide real callers.",
            "JavaScript regex is approximate; confirm in source and with established lint/test entrypoints.",
            "CSS candidates and direct token counts cover dedicated nutrition/industrial/stock stylesheets only; inherited styles, local aliases, markup, SVG and computed styles require separate inspection.",
            "Bank data and markup inventory is path coverage only; it does not validate data schemas or rendered HTML/SVG.",
            "Catalogue key and placeholder parity do not prove translation correctness or coverage of dynamic UI keys.",
            "Relative Python module checks do not resolve imported member attributes; literal dynamic calls are candidates, computed calls remain unresolved.",
            "Import contexts are syntactic: deferred or conditional edges are not proof that a cycle executes; TYPE_CHECKING recognizes conventional guards, not arbitrary aliases.",
            "Domain seeds are overlapping entrypoint candidates, not an exhaustive responsibility inventory; direct imports do not capture data access, HTML events, reflection or runtime dispatch.",
            "Reviewed owner counts cover only explicit top-level responsibility names, not all code or runtime acceptance.",
            "Repository reference signals are lexical and include non-runtime references; no deletion is authorized by absence of a signal.",
            "No overall consolidation percentage or automatic deletion is derived from these counts.",
        ],
    }


# The reviewed CSS declaration sets are exact AST identities, not path exemptions.
# A changed selector, declaration, or inventory invalidates its group for review.
CLIMATE_CSS_REVIEWS = {
    "frontend/app/climate/climate-v4.css": (
        256,
        "416f6c5a13255d8bc1706d56165ab37eee0d6135caecdd6b6e00063c41f7d489",
        "Climate module, detail, quick-edit and chart selectors; semantic palette/type consumers",
    ),
    "frontend/styles/agrinest-dialogs.css": (
        7,
        "18edaa77e88923ef064a152959c56628c07e0d46fee5d3806edb65feb30757fc",
        "Shared dark dialog and picker rules also used by soil, tissue, atlas and settings",
    ),
    "frontend/styles/agrinest-global-skin.css": (
        12,
        "ebc3f052f6dc0ddf6144944214f451c905b500573f02ca34b7858d1511e4a759",
        "Shared hero and tab geometry for independent scientific modules",
    ),
    "frontend/styles/agrinest-palette.css": (
        27,
        "6e69c07fe91bd953e2add22bc58adcbb22d1435e0f4979240d3c3364ec782c61",
        "Central root palette is the authority for climate semantic and scientific color tokens",
    ),
    "frontend/app/dashboard/dashboard-mobile.css": (
        11,
        "3103fff76fa1f48c08302d167388fb07e033ac408415a420a814a1dbd2373771",
        "Mobile dashboard display and shared workspace title rules",
    ),
    "frontend/app/dashboard/dashboard.css": (
        17,
        "4473f3eb19be85ab044ac2a734096114c584c3ac12f3cb56a0a1950b28a5d1d0",
        "Dashboard owns read-only summary cards, gauges and status layout",
    ),
    "frontend/app/dashboard/home-approved.css": (
        3,
        "138895751fc6ed14e95e87a37c08d93d7a38cda52c0fe5396d025902e1e177ee",
        "Approved home dashboard mobile presentation, not climate workspace",
    ),
    "frontend/app/dashboard/home-v3.css": (
        11,
        "38023ebe6a1922d434c38b139741d31a990b7f9cf8b99609f58494cba46b6845",
        "Home V3 read-only VPD card, not climate workspace",
    ),
    "frontend/styles/mobile-shell.css": (
        6,
        "08aafe0654e198cf75a4c504341500616ef49db744d254f588188889e72e4954",
        "Shared navigation and header consume the active workspace palette",
    ),
    "frontend/styles/responsive.css": (
        1,
        "56a0be9a2ab594cd7b62dcac347271d50013d9744347d7e30954b549e2bb801a",
        "Shared responsive button line-height for multiple independent workspaces",
    ),
}

CLIMATE_EXTERNAL_UI_REVIEWS = {
    "9b5d04c103589afdfea5": "Shell delegates visibility to public climate navigation",
    "e00624e01d11c6395439": "Shell consumes public climate route keys",
    "16cf69ef263956e0cbaf": "Read-only validated manual journal request, no equipment or dosing path",
    "0a381804dd50959e7dc4": "Read-only validated manual journal request, no equipment or dosing path",
    "4fb994734d5205b21dee": "Dashboard uses climate-owned leaf VPD band classification in kPa",
    "211aaaa4340fa53f7bbf": "Dashboard reads persisted climate snapshot through public entry",
    "ebe75cd1beaaa3788f58": "Atlas owns the label for linking an existing climate journal",
    "23641e3e8a9d41727255": "Dashboard emits climate detail navigation to mounted workspace",
    "a1c99e6f61afa1ee9791": "Dashboard formats VPD axis ticks, without a scientific calculation",
    "356f5266e31ee8cc52b2": "Central locale runtime registers the canonical climate UI catalogue through its compatibility entry point",
    "e084c48a99da19370344": "Central science catalogue composes the canonical climate readings and engineering messages through its compatibility entry point",
    "3797c83201c1d62365d6": "Atlas report print label uses the central translation service",
    "5b0c7936144c1785506b": "Dashboard read-only below-target alert label",
    "4db861ada8bfb4b86a71": "Dashboard read-only above-target alert label",
    "3243ca4fe000971fd67b": "Dashboard VPD display scale labels, not a physical calculation",
    "8975f1d0d100e87b6d91": "Dashboard route event consumed by climate_workspace",
    "df2fcc0bdac1be93f67d": "Dashboard delegated navigation for all dashboard routes",
    "0907bc729dedb8282b66": "Industrial overview navigation only; no calculation or actuator command",
    "196ebe62b734dbab628b": "Atlas dossier read-only journal link label",
    "5799217d042dc32b0c58": "Main application view-change event consumed by climate_workspace",
    "34953c655b9179384533": "Dashboard reads the latest climate record from its canonical archive owner",
    "a2eecc3503ca06c6731d": "Home uses climate's public journal visualization entry point",
    "d9153dd9a30674f175b0": "Science module composition mounts the public climate workspace",
    "e4e449ab07ab4678f60d": "Shared shell consumes climate's route keys",
    "09d8ec20a4156c9c10d1": "Shared shell delegates visibility to climate's route adapter",
}


class ClimateMarkup(NutritionMarkup):
    """Record ownership ancestry separately from stable markup evidence IDs."""

    def __init__(self, scope_pattern):
        super().__init__(scope_pattern)
        self.ownership_anchors = []

    def handle_starttag(self, tag, attrs):
        before = len(self.rows)
        ancestors = [attributes for _, _, attributes in self.stack] + [dict(attrs)]
        super().handle_starttag(tag, attrs)
        self.ownership_anchors.extend([ancestors] * (len(self.rows) - before))

    def handle_data(self, data):
        before = len(self.rows)
        super().handle_data(data)
        self.ownership_anchors.extend([[attributes for _, _, attributes in self.stack]] * (len(self.rows) - before))


# Reviewed source and dependency fingerprints bind the ownership decisions to the
# inspected implementations. A changed implementation or consumer graph reopens review.
CLIMATE_PYTHON_OWNERSHIP = {
    "photoperiod.py": (
        "9decb8477d0e0e5cb6c3c72620b90391b5df961be2a5a91376c0364321297b3e",
        "8b0069762e0533a44bed9c45b4d2f6632dd2fbc261a74c82def588b75095947c",
        "SolarDay:local time pair and date validation;LeafResponse:measured curve calibration;SolarRequest:bounded four-date request;sun_window:NOAA solar hour angle;annual_extremes:annual daylight endpoints;temperature_backtest:station-local thermal change training and out-of-time validation;analyze_solar_day:day and night partition, seasonal difference and calibrated compensation threshold",
    ),
    "climate.py": (
        "6d8309592d70c76f1d067817c15ede0b6c9650c0c48c71c53accac41a0e3ec3e",
        "9e0c963c161fa8ae76394946cb2d384c35aa5ef2483a9d059174e027ebb9426d",
        "_svp:saturation pressure equation;_air_vapor_pressures:actual and saturated pressure pair;actual_vapor_pressure_kpa:public vapor-pressure projection;_inverse_svp:inverse saturation equation;vapor_pressure_deficits:air and leaf VPD;vpd:public VPD compatibility projection;dli:constant PPFD exposure integral;fao56_et0:FAO56 reference evapotranspiration",
    ),
    "climate_monitor.py": (
        "6075fda208972a7cd6c848b5391d03eaa2b5c01841e2406e1618a821102f34f4",
        "45bdab3062365753d2ab595bd2b17775cfcabc2aa5df6dc0ed6fc5a2c03f4a99",
        "_bounded:climate input range;_stamp:observation timestamp validation;pressure_and_psychrometric_from_elevation:atmospheric pressure and psychrometric constant;saturation_vapor_pressure_slope_kpa_per_c:saturation slope;dewpoint_c:dew-point derivation;climate_reading:single observation physics;_reading:validated sample extraction;_source_thresholds:source-specific thresholds;_compare:threshold comparison;_linear_in_range_fraction:interpolated duration fraction;_daily_group:integrate validated intervals including net-positive light duration and daily measured integration;climate_capabilities:monitor capability contract;analyze_climate_timeseries:measured series aggregation",
    ),
    "dynamics.py": (
        "9778eed7451cc349d8c9904fbdaa6f4a018775bb09dcfb8283dfae6b3b733e19",
        "c67b0955ff6b81365c3ad3850483ed970a4ee0be890ef5f2cfb0be9799197f56",
        "Opening:vent opening input;VentilationPlan:ventilation input model;vent_plan:ventilation calculation;ClimateForcing:scenario forcing;ClimateScenario:scenario input model;_advance:scenario timestep integration;simulate:scenario orchestration",
    ),
    "engineering.py": (
        "a7ecaeda67dfc30f9f4d91854912feed6fab2051284a03c49a4add1502cb1469",
        "015cbcf59f413ad32f600458a653f220edacd5ddad8305137b8761da859db654",
        "GreenhouseBalance:engineering model;humidity_ratio:moist air mass ratio;dry_air_density:dry air density;greenhouse_balance:greenhouse heat and moisture balance",
    ),
    "expert.py": (
        "9633baaa101bf5a4675679f5984a158a4f7b1cc483da08d6232ad912ca7a5341",
        "451c8edc98975494a271d2bdad67c72dfacdceb11713a3cebaa59fbb24ddf55f",
        "_row:diagnostic row;diagnose:climate diagnosis from physics and reference bank",
    ),
    "farmer_advice.py": (
        "ecb18698432be1fcb1e2253dac310ac3105218ffc9316b2cb78ca540f2c6ab03",
        "30bc045c42a114f6cf3f8d220c93568e968b0a9a806711d2392cc5e834a9975d",
        "_n:advice number formatting;farmer_advice_fa:Persian advice content contract (translation review separate)",
    ),
    "journal.py": (
        "6576bd39afd9aa25c0027e4d7e47c29766d0a26f36e0e33ec0dbbac94592203d",
        "5bd0111bef4e116e534a84921475ccd8b81a21e93a9d89bc07d0ca7ae46e610f",
        "JournalConflict:journal conflict contract;_instant:UTC observation identity;_path:climate journal namespace;_read:bounded validated records;save_reading:idempotent write via shared atomic writer;load_day:zone and station filtered observation retrieval",
    ),
    "light_planning.py": (
        "e783bd2af67d2bef29a84c0ab95d610f64da247e5f804854078a25171789006c",
        "d201d168790ee73e05e9537a3b54bcce733ccc621fbab8b961f071a2bd70c6e8",
        "StrictModel:strict climate light input base;LightInterval:declared light interval;LightPlan:light planning model;light_capabilities:light capability contract;convert_lux:source-dependent light conversion;calculate_light:declared interval light integral",
    ),
    "manual_advice.py": (
        "504415745cf7039bd048389e893ff42215a269b1a4c2442ea63e81497776a4e2",
        "67137e3a27bbd9820f65e404e79d945f2d31d46ea8d8621c873012bda3e3ce54",
        "moisture_advice:manual moisture advice from shared climate physics (translation review separate)",
    ),
    "manual_entry.py": (
        "202e30d0be64eab2de8210445a7f3a1a01847b07e9bdc94b4b0ffb63a01f8910",
        "8443d5704a7e9a6067de7111aca1a37d61b641dd1cb40cc4a5fe55e9595bf37a",
        "DocumentedRange:documented target model;ManualClimateReading:manual observation schema;snapshot_light:observation light interpretation;analyze_manual:manual analysis composition",
    ),
    "reference_bank.py": (
        "8a9af9fd5f463f93e4d44c257ad4be3a724dc0b3e2be64cbb429f25268d5749f",
        "62c4ae4fcaf48d8a7b1234adaef60d0545bf87986519b07c576801a6e12e0cae",
        "reference_bank:scientific reference catalogue;classify:reference band classification;profile:crop climate profile lookup",
    ),
    "thermal_screen.py": (
        "9b37554d326e2b014fc0da0d59a0b455900e68654166d1403c111f19d3861f8f",
        "715cb8d00bb66125fec52235e86406f0d25b0e8a461d11c864ea410eaa374ab8",
        "ThermalScreen:screen input model;thermal_screen:screen energy and light assessment",
    ),
    "vpd_chart.py": (
        "015237f47851d0af46c48582aa71102a5cebc68ebbee302fc583e899ba69a8a9",
        "ea6958670506986c32f67363f353a0894a5f37a5d1e4a7f1c94b587cfab7b0af",
        "build_vpd_chart:chart grid generated from canonical climate physics",
    ),
    # Reviewed all 13 HTTP endpoints and the feature_router composition: only
    # api.science_modules consumes the feature, and all science stays in climate_core.
    "api/climate/__init__.py": (
        "b7f6cf26dffee46e0edda06c32a1e75a83b09a4484dd1ff354b9de9f53211438",
        "e51a3ec98cbcc42db09225aeea60efb2a2a4e18b2de9ab6cfa493f6c57179072",
        "climate_manual:manual analysis endpoint;climate_journal_save:journal write endpoint and conflict mapping;climate_journal_day:journal read endpoint;climate_analyze:series endpoint via shared validation;climate_schema:physics capability endpoint;climate_light_schema:light capability endpoint;climate_light:light endpoint;climate_engineering:engineering endpoint;climate_reference_bank:reference endpoint;climate_ventilation_plan:ventilation endpoint;climate_scenario:scenario endpoint;climate_thermal_screen:screen endpoint;climate_photoperiod:local journal read and versioned solar analysis adapter",
    ),
    "api/climate/cloud.py": (
        "ca86d854cd623daba80428f0d8dfe68776f4ae44e3bcb7157864625075fac617",
        "96a709ba8f9f98e167459f34260d42789a3726a1a4921f27d27ba49d1217fda4",
        "CloudRequest:explicit consent and cloud request schema;NoRedirect:cloud redirect rejection;cloud_capabilities:cloud capabilities endpoint;_validate_choice:compatibility choice validation;_validate_plan:ordered plan validation;_scientific_context:deterministic local analysis context;_remote_choice:remote provider transport;_review:cloud review content;cloud_analyze:consent-gated cloud endpoint",
    ),
}


def review_climate_python(root, rows, report):
    """Record reviewed Python ownership, not scientific or translation acceptance."""
    if report["identical_python_function_body_candidates"]:
        return
    prefix = "src/horticalc/science_reference/climate_core/"
    for row in rows:
        if row["category"] != "python_symbol":
            continue
        path = row["source_path"]
        key = path.removeprefix(prefix) if path.startswith(prefix) else path
        review = CLIMATE_PYTHON_OWNERSHIP.get(key)
        if review is None:
            continue
        source_hash, graph_hash, roles = review
        responsibility = dict(part.split(":", 1) for part in roles.split(";")).get(row["symbol"])
        current_hash = hashlib.sha256((root / path).read_bytes()).hexdigest()
        current_graph = hashlib.sha256(
            json.dumps(row["dependency_relationships"], sort_keys=True, separators=(",", ":")).encode()
        ).hexdigest()
        if not responsibility or current_hash != source_hash or current_graph != graph_hash:
            continue
        row.update(
            resolution_status="Canonically centralized",
            current_owner=path,
            correct_destination_owner=path,
            required_action="Preserve the verified owner",
            ownership_evidence={
                "responsibility": responsibility,
                "source_sha256": source_hash,
                "consumer_graph_sha256": graph_hash,
                "duplicate_body_inventory": "empty",
                "scope": "ownership only",
            },
        )


# The inspected binding chains are anchored to their complete source and import
# graph, including the composition root and central runtime. New/different
# bindings are not silently accepted.
CLIMATE_TRANSLATION_BINDINGS = {
    "climate_approved_dashboard.js": ("climateUi.dashboard.", "climateUi.overview."),
    "climate_overview.js": ("climateUi.overview.",),
    "photoperiod.js": ("climateUi.sun.",),
    **dict.fromkeys(
        (
            "climate_cloud.js",
            "climate_engineering.js",
            "climate_light_planner.js",
            "climate_reading_form.js",
            "climate_reading_view.js",
            "climate_reports.js",
            "climate_sensors.js",
            "climate_shared_context.js",
            "climate_target_picker.js",
            "climate_visuals.js",
            "climate_workspace.js",
        ),
        ("science.",),
    ),
    **dict.fromkeys(("climate_approved_settings.js", "climate_quick_edit.js", "climate_v4_messages.js"), ()),
}
CLIMATE_FRONTEND_REVIEW_SHA256 = "a5767bb25483971ebb17f2e37c2acd0383837a4bf5a88f1280169fb97fce8cdf"
CLIMATE_FRONTEND_SITE_REVIEWS = {
    "0150231d13f627dad63c": ("translation", "Atlas report caption for a linked climate observation (renderWalk, t)"),
    "1753aed848318c7698e6": (
        "translation",
        "Atlas record picker selects a climate day via readClimateDayV1 (climatePicker, t)",
    ),
    "286cafeb44639a994706": (
        "dom",
        "Render observed trend and direction arrow without deriving a new target via dom.createElement (renderTrend, createElement)",
    ),
    "7bb97f38f0851745b32c": (
        "controller",
        "Render observed trend and direction arrow without deriving a new target (renderTrend, textContent)",
    ),
    "90a2d13b5d116679203f": (
        "dom",
        "Fixed icon and series template from dashboard specs; observations assigned separately via dom.createElement (chart, createElement)",
    ),
    "f9af68f6b7e2bf2089f9": (
        "controller",
        "Fixed icon and series template from dashboard specs; observations assigned separately (chart, innerHTML)",
    ),
    "64693ef9c71869bb4f22": (
        "controller",
        "Fixed icon and series template from dashboard specs; observations assigned separately (chart, textContent)",
    ),
    "7d8cf2b909ad51443a2f": (
        "controller",
        "Fixed icon and series template from dashboard specs; observations assigned separately (chart, textContent)",
    ),
    "8c555a2296812ff74134": (
        "controller",
        "Fixed icon and series template from dashboard specs; observations assigned separately (chart, textContent)",
    ),
    "bff72f9f11f44ef0bdd3": (
        "controller",
        "Project current assessment and crop labels into the approved overview (renderApprovedClimate, textContent)",
    ),
    "0a089ab5e5bf908bd703": (
        "controller",
        "Project current assessment and crop labels into the approved overview (renderApprovedClimate, textContent)",
    ),
    "081197c0094231d5956d": (
        "controller",
        "Project current assessment and crop labels into the approved overview (renderApprovedClimate, textContent)",
    ),
    "bec43558981d2dca34a1": (
        "dom",
        "Bind existing measurement controls and PPFD/lux selectors; preserve form authority via dom.createElement (mountApprovedSettings, createElement)",
    ),
    "a89271db9f5b45403653": (
        "dom",
        "Bind existing measurement controls and PPFD/lux selectors; preserve form authority via dom.createElement (mountApprovedSettings, createElement)",
    ),
    "ac5835217b4594894eff": (
        "dom",
        "Bind existing measurement controls and PPFD/lux selectors; preserve form authority via dom.createElement (mountApprovedSettings, createElement)",
    ),
    "3608260bb55110d4ba1a": (
        "dom",
        "Bind existing measurement controls and PPFD/lux selectors; preserve form authority via dom.createElement (mountApprovedSettings, createElement)",
    ),
    "bbd7dca21f888b80afe9": (
        "dom",
        "Bind existing measurement controls and PPFD/lux selectors; preserve form authority via dom.createElement (mountApprovedSettings, createElement)",
    ),
    "14f0dfe9710b9b9c254d": (
        "dom",
        "Bind existing measurement controls and PPFD/lux selectors; preserve form authority via dom.createElement (mountApprovedSettings, createElement)",
    ),
    "490af8899c20520fc8b7": (
        "dom",
        "Bind existing measurement controls and PPFD/lux selectors; preserve form authority via dom.createElement (mountApprovedSettings, createElement)",
    ),
    "c7a57241d4e6f6c82674": (
        "dom",
        "Bind existing measurement controls and PPFD/lux selectors; preserve form authority via dom.createElement (mountApprovedSettings, createElement)",
    ),
    "72f20251bb99d7ca9982": (
        "dom",
        "Bind existing measurement controls and PPFD/lux selectors; preserve form authority via dom.createElement (mountApprovedSettings, createElement)",
    ),
    "25d61ba8f31dbb48d706": (
        "dom",
        "Bind existing measurement controls and PPFD/lux selectors; preserve form authority via dom.createElement (mountApprovedSettings, createElement)",
    ),
    "b72685345be81412fd78": (
        "dom",
        "Bind remote observation intake and display synchronization results via dom.createElement (mountClimateCloud, createElement)",
    ),
    "a71383ffaff4d62bbe34": (
        "controller",
        "Bind remote observation intake and display synchronization results (mountClimateCloud, addEventListener)",
    ),
    "90a6bda261556548b9af": (
        "controller",
        "Bind remote observation intake and display synchronization results (mountClimateCloud, textContent)",
    ),
    "64debf6dbe8345b7ddec": (
        "controller",
        "Bind remote observation intake and display synchronization results (mountClimateCloud, textContent)",
    ),
    "8edfb51924a950e1628d": (
        "controller",
        "Bind remote observation intake and display synchronization results (mountClimateCloud, textContent)",
    ),
    "d6446c6d716cb1c412d3": (
        "controller",
        "Bind remote observation intake and display synchronization results (mountClimateCloud, textContent)",
    ),
    "fe8450759fecd42f38c2": (
        "controller",
        "Bind remote observation intake and display synchronization results (mountClimateCloud, addEventListener)",
    ),
    "5f08a00fffe41cf768fe": (
        "controller",
        "Bind remote observation intake and display synchronization results (mountClimateCloud, textContent)",
    ),
    "0a4314cce8fe40c34551": (
        "controller",
        "Bind remote observation intake and display synchronization results (mountClimateCloud, addEventListener)",
    ),
    "97201b3f21518ec186f3": (
        "controller",
        "Bind remote observation intake and display synchronization results (mountClimateCloud, textContent)",
    ),
    "be32076783752c624909": (
        "controller",
        "Bind remote observation intake and display synchronization results (mountClimateCloud, textContent)",
    ),
    "1894491671fd1b3cc982": (
        "controller",
        "Bind remote observation intake and display synchronization results (mountClimateCloud, textContent)",
    ),
    "a2a2481437f2ccfd7b3b": (
        "controller",
        "Bind remote observation intake and display synchronization results (mountClimateCloud, addEventListener)",
    ),
    "69a358b831a9a8586e03": (
        "controller",
        "Bind remote observation intake and display synchronization results (mountClimateCloud, addEventListener)",
    ),
    "23405db76ad5598b7b05": (
        "controller",
        "Bind remote observation intake and display synchronization results (mountClimateCloud, addEventListener)",
    ),
    "4258b77d92fcf1d60048": (
        "controller",
        "Bind remote observation intake and display synchronization results (mountClimateCloud, textContent)",
    ),
    "ffc4290145ed749a206f": (
        "controller",
        "Bind remote observation intake and display synchronization results (mountClimateCloud, textContent)",
    ),
    "5afa72fdf63b9cffa87b": (
        "controller",
        "Bind remote observation intake and display synchronization results (mountClimateCloud, addEventListener)",
    ),
    "20d9198eb2d169bd4fe1": (
        "controller",
        "Bind remote observation intake and display synchronization results (mountClimateCloud, addEventListener)",
    ),
    "5193d7953014c98a0486": (
        "controller",
        "Bind remote observation intake and display synchronization results (mountClimateCloud, textContent)",
    ),
    "9a50b91655bd8a2ee731": (
        "controller",
        "Bind remote observation intake and display synchronization results (mountClimateCloud, addEventListener)",
    ),
    "d0f7c33de39e32a2080a": (
        "controller",
        "Bind remote observation intake and display synchronization results (mountClimateCloud, addEventListener)",
    ),
    "bd648764c762307a8aca": (
        "controller",
        "Relabel the mounted view via the shared locale listener (mountClimateCloud, onLocaleChange)",
    ),
    "0666909a44e315416995": (
        "controller",
        "Bind remote observation intake and display synchronization results (mountClimateCloud, textContent)",
    ),
    "93b8af565f0711e770fc": (
        "controller",
        "Bind remote observation intake and display synchronization results (mountClimateCloud, textContent)",
    ),
    "fce86b762eba5ee66f86": (
        "controller",
        "Bind remote observation intake and display synchronization results (mountClimateCloud, textContent)",
    ),
    "d403d7cdb8c3846ab9fa": (
        "controller",
        "Build equipment inputs from the engineering field definitions (formFields, addEventListener)",
    ),
    "576204a3d92a66f25324": (
        "controller",
        "Build equipment inputs from the engineering field definitions (formFields, addEventListener)",
    ),
    "2242f51052f353758568": (
        "controller",
        "Build equipment inputs from the engineering field definitions (formFields, addEventListener)",
    ),
    "0712db08d8ffb220f95b": (
        "controller",
        "Build equipment inputs from the engineering field definitions (formFields, addEventListener)",
    ),
    "8e6580d29e5d01343dfc": (
        "controller",
        "Bind engineering panel inputs and present API results (createPanel, dispatchEvent)",
    ),
    "0c212d0d402dd777568b": (
        "controller",
        "Bind engineering panel inputs and present API results (createPanel, addEventListener)",
    ),
    "f0245c1077762e7a5e1b": (
        "controller",
        "Bind engineering panel inputs and present API results (createPanel, textContent)",
    ),
    "dd5867106b796f79f045": (
        "controller",
        "Bind engineering panel inputs and present API results (createPanel, textContent)",
    ),
    "7cb4badaaafa1fd207c9": (
        "controller",
        "Bind engineering panel inputs and present API results (createPanel, textContent)",
    ),
    "85c2368eeca66982eea3": (
        "controller",
        "Bind engineering panel inputs and present API results (createPanel, textContent)",
    ),
    "2f91dc82598dc76571d1": (
        "controller",
        "Bind engineering panel inputs and present API results (createPanel, textContent)",
    ),
    "4869d1844ab87ab43d12": (
        "controller",
        "Bind engineering panel inputs and present API results (createPanel, textContent)",
    ),
    "d2230966236e0e72ed3c": (
        "controller",
        "Relabel the mounted view via the shared locale listener (createPanel, onLocaleChange)",
    ),
    "06f31cf659cd3f1b8a14": (
        "controller",
        "Bind engineering panel inputs and present API results (createPanel, textContent)",
    ),
    "b402545a8199b409fc1c": (
        "controller",
        "Bind engineering panel inputs and present API results (createPanel, textContent)",
    ),
    "aa14caa0a282cccbe843": (
        "controller",
        "Bind engineering panel inputs and present API results (createPanel, textContent)",
    ),
    "e187fff9a63cffa4a96e": (
        "controller",
        "Bind engineering panel inputs and present API results (createPanel, textContent)",
    ),
    "bce6b7727c34fa50160d": (
        "controller",
        "Bind engineering panel inputs and present API results (createPanel, textContent)",
    ),
    "c2dc1b124f798f0a5cd2": (
        "controller",
        "Select engineering tool by mode and display simulation results (mountClimateEngineering, computed dispatch or write)",
    ),
    "bc86b6c8ebe805ecad99": (
        "controller",
        "Bind light schedule and present returned DLI and crop references (mountLightPlanner, addEventListener)",
    ),
    "feacb9251baefe16ed56": (
        "controller",
        "Bind light schedule and present returned DLI and crop references (mountLightPlanner, addEventListener)",
    ),
    "548df5e176585845fb97": (
        "controller",
        "Bind light schedule and present returned DLI and crop references (mountLightPlanner, textContent)",
    ),
    "c34347ec685c4e220be9": (
        "controller",
        "Bind light schedule and present returned DLI and crop references (mountLightPlanner, addEventListener)",
    ),
    "4581522533ff90d80290": (
        "controller",
        "Bind light schedule and present returned DLI and crop references (mountLightPlanner, addEventListener)",
    ),
    "42b431b3c70433d194be": (
        "controller",
        "Bind light schedule and present returned DLI and crop references (mountLightPlanner, textContent)",
    ),
    "ad6d931d199bb41e13c5": (
        "controller",
        "Bind light schedule and present returned DLI and crop references (mountLightPlanner, textContent)",
    ),
    "e7503d4f04f0215d2fba": (
        "controller",
        "Bind light schedule and present returned DLI and crop references (mountLightPlanner, textContent)",
    ),
    "36c14fdc064bce94b619": (
        "controller",
        "Bind light schedule and present returned DLI and crop references (mountLightPlanner, dispatchEvent)",
    ),
    "bdda4f0a2554ea780df0": (
        "controller",
        "Bind light schedule and present returned DLI and crop references (mountLightPlanner, addEventListener)",
    ),
    "f919eaef89debac75089": (
        "controller",
        "Bind light schedule and present returned DLI and crop references (mountLightPlanner, addEventListener)",
    ),
    "524925e093d505aec015": (
        "controller",
        "Relabel the mounted view via the shared locale listener (mountLightPlanner, onLocaleChange)",
    ),
    "a81088191f46a0012183": (
        "controller",
        "Bind light schedule and present returned DLI and crop references (mountLightPlanner, textContent)",
    ),
    "314faaaf70a38d25cd77": (
        "controller",
        "Bind light schedule and present returned DLI and crop references (mountLightPlanner, textContent)",
    ),
    "2c2879779f4807231925": (
        "controller",
        "Select the climate detail view and its translated heading (selectClimateDetail, textContent)",
    ),
    "4790a61c4c060151ec41": (
        "dom",
        "Select the climate detail view and its translated heading via dom.createElement (selectClimateDetail, createElement)",
    ),
    "1ba28b22dc52db525d09": (
        "controller",
        "Select the climate detail view and its translated heading (selectClimateDetail, textContent)",
    ),
    "e43c0749c2809224c5f9": (
        "controller",
        "Select the climate detail view and its translated heading (selectClimateDetail, addEventListener)",
    ),
    "fa708d26787e2be528cb": (
        "controller",
        "Select the climate detail view and its translated heading (selectClimateDetail, dispatchEvent)",
    ),
    "424ead45b2809c67779b": (
        "controller",
        "Select the climate detail view and its translated heading (selectClimateDetail, onChoice)",
    ),
    "6149b846241e722f1e15": (
        "controller",
        "Route overview actions to detail panels (bindClimateOverview, addEventListener)",
    ),
    "85879d975191cc8fb611": (
        "dom",
        "Project crop reference ranges and citations via dom.createElement (renderReferences, createElement)",
    ),
    "417bbfb3fdb94d221926": (
        "controller",
        "Project crop reference ranges and citations (renderReferences, textContent)",
    ),
    "63546ac034106d1a6c7e": (
        "dom",
        "Project crop reference ranges and citations via dom.createElement (renderReferences, createElement)",
    ),
    "04c9277cb8f068826a44": (
        "controller",
        "Project crop reference ranges and citations (renderReferences, textContent)",
    ),
    "98ac7c1388a775b5c4cf": (
        "dom",
        "Project crop reference ranges and citations via dom.createElement (renderReferences, createElement)",
    ),
    "fbe6f7fa9d5bd07dfc85": (
        "dom",
        "Project crop reference ranges and citations via dom.createElement (renderReferences, createElement)",
    ),
    "a12b555e27ceb3245211": (
        "controller",
        "Project crop reference ranges and citations (renderReferences, textContent)",
    ),
    "36f74fcf1607ef8099ae": (
        "dom",
        "Project crop reference ranges and citations via dom.createElement (renderReferences, createElement)",
    ),
    "92f743819ce3100bd315": (
        "dom",
        "Bind equipment choices to climate context via dom.createElement (mountEquipment, createElement)",
    ),
    "487b79f42ed04c3da87f": (
        "dom",
        "Bind equipment choices to climate context via dom.createElement (mountEquipment, createElement)",
    ),
    "b745bd12c9e720f601ea": (
        "dom",
        "Bind equipment choices to climate context via dom.createElement (mountEquipment, createElement)",
    ),
    "9332422feb3d20108208": (
        "dom",
        "Bind equipment choices to climate context via dom.createElement (mountEquipment, createElement)",
    ),
    "23526781ab73b39fa7ce": (
        "controller",
        "Bind equipment choices to climate context (mountEquipment, addEventListener)",
    ),
    "3a05afa8605e90be5fbd": ("controller", "Bind equipment choices to climate context (mountEquipment, textContent)"),
    "dc384e6c1484628e6948": ("controller", "Bind equipment choices to climate context (mountEquipment, textContent)"),
    "facd8e127d52dc94aa2b": (
        "dom",
        "Edit the original measurement via its existing control events via dom.createElement (mountClimateQuickEdit, createElement)",
    ),
    "35dad05ca3000784f7d2": (
        "controller",
        "Bind sensor import and display timestamps, quality and warnings (mountClimateSensors, textContent)",
    ),
    "c30dd7cfb338649a965f": (
        "controller",
        "Bind sensor import and display timestamps, quality and warnings (mountClimateSensors, addEventListener)",
    ),
    "2a7b22c8abecf43ddd7d": (
        "controller",
        "Bind sensor import and display timestamps, quality and warnings (mountClimateSensors, addEventListener)",
    ),
    "b4a533dfff04696fde16": (
        "controller",
        "Bind sensor import and display timestamps, quality and warnings (mountClimateSensors, addEventListener)",
    ),
    "58a41013553d6b53df6e": (
        "controller",
        "Bind sensor import and display timestamps, quality and warnings (mountClimateSensors, textContent)",
    ),
    "8112394bd61ac199fbd2": (
        "controller",
        "Bind sensor import and display timestamps, quality and warnings (mountClimateSensors, addEventListener)",
    ),
    "9ff33a52755444e0cbea": (
        "controller",
        "Bind sensor import and display timestamps, quality and warnings (mountClimateSensors, textContent)",
    ),
    "dd0f8a9ee42bbea875bb": (
        "controller",
        "Bind sensor import and display timestamps, quality and warnings (mountClimateSensors, addEventListener)",
    ),
    "c786314c09b08351a54b": (
        "controller",
        "Bind sensor import and display timestamps, quality and warnings (mountClimateSensors, addEventListener)",
    ),
    "004a60cb4760e635875c": (
        "controller",
        "Bind sensor import and display timestamps, quality and warnings (mountClimateSensors, addEventListener)",
    ),
    "d4cea78f1385197b5d9c": (
        "controller",
        "Relabel the mounted view via the shared locale listener (mountClimateSensors, onLocaleChange)",
    ),
    "ffecfcfeda31fe3f8ca2": (
        "controller",
        "Bind sensor import and display timestamps, quality and warnings (mountClimateSensors, textContent)",
    ),
    "c664af4d95e37fd8466d": (
        "dom",
        "Bind crop and stage choices to the reference picker via dom.createElement (mountTargetPicker, createElement)",
    ),
    "77479653a2970867acae": (
        "dom",
        "Bind crop and stage choices to the reference picker via dom.createElement (mountTargetPicker, createElement)",
    ),
    "f3682185010e17969bc2": (
        "controller",
        "Bind crop and stage choices to the reference picker (mountTargetPicker, addEventListener)",
    ),
    "a4588a11cea3e3b1c92a": (
        "controller",
        "Bind crop and stage choices to the reference picker (mountTargetPicker, textContent)",
    ),
    "70efefbc070926ec70af": (
        "controller",
        "Bind crop and stage choices to the reference picker (mountTargetPicker, textContent)",
    ),
    "d9335e87ea8319011734": (
        "controller",
        "Bind crop and stage choices to the reference picker (mountTargetPicker, textContent)",
    ),
    "135b3a37b1e7fdf0788a": (
        "controller",
        "Bind crop and stage choices to the reference picker (mountTargetPicker, textContent)",
    ),
    "6cf2922e4dc8d6712a14": (
        "controller",
        "Bind crop and stage choices to the reference picker (mountTargetPicker, textContent)",
    ),
    "d58651fb15607c3c64f4": (
        "controller",
        "Bind crop and stage choices to the reference picker (mountTargetPicker, onChange)",
    ),
    "103bc9e4692402e0ebc3": (
        "controller",
        "Bind crop and stage choices to the reference picker (mountTargetPicker, addEventListener)",
    ),
    "adbdc0dfc316799b31d1": (
        "dom",
        "Select a reference DLI target for the light form via dom.createElement (bindDliTargetPicker, createElement)",
    ),
    "0b13bda0f95ac8fe87d8": (
        "dom",
        "Select a reference DLI target for the light form via dom.createElement (bindDliTargetPicker, createElement)",
    ),
    "2eb402868070c6421c97": (
        "dom",
        "Select a reference DLI target for the light form via dom.createElement (bindDliTargetPicker, createElement)",
    ),
    "94b5eb0e399f374b57cc": (
        "controller",
        "Select a reference DLI target for the light form (bindDliTargetPicker, textContent)",
    ),
    "7160fa0468fc983afc05": (
        "controller",
        "Select a reference DLI target for the light form (bindDliTargetPicker, addEventListener)",
    ),
    "c7951bb27ab5df50eea0": (
        "controller",
        "Select a reference DLI target for the light form (bindDliTargetPicker, addEventListener)",
    ),
    "8fe4c142142d9779e523": (
        "controller",
        "Select a reference DLI target for the light form (bindDliTargetPicker, addEventListener)",
    ),
    "8f503555dc5b0ca6ab0e": (
        "dom",
        "Annotate observed journal series and sample counts via dom.createElement (renderClimateHistoryVisuals, createElement)",
    ),
    "e81975f083d62b46f51b": (
        "controller",
        "Annotate observed journal series and sample counts (renderClimateHistoryVisuals, textContent)",
    ),
    "0f85289f8fe5e1655e05": (
        "dom",
        "Annotate observed journal series and sample counts via dom.createElement (renderClimateHistoryVisuals, createElement)",
    ),
    "852ce24a456fa8fba161": (
        "controller",
        "Annotate observed journal series and sample counts (renderClimateHistoryVisuals, textContent)",
    ),
    "b8de3825acf00c5a3420": (
        "dom",
        "Map tag and text to shared DOM factory via dom.createElement (element, createElement)",
    ),
    "8e1ae5a3069643f8b59d": (
        "palette",
        "Draw observed VPD series with computed theme colors and shared canvas typography (drawTimeline, fillStyle)",
    ),
    "37a5c5aae9c31fea1e0b": (
        "palette",
        "Draw observed VPD series with computed theme colors and shared canvas typography (drawTimeline, strokeStyle)",
    ),
    "92b3ae71decf02360419": (
        "controller",
        "Draw observed VPD series with computed theme colors and shared canvas typography (drawTimeline, fillText)",
    ),
    "a5384765896e8378f5b1": (
        "controller",
        "Draw observed VPD series with computed theme colors and shared canvas typography (drawTimeline, fillText)",
    ),
    "7933950eea1c807de97b": (
        "palette",
        "Draw observed VPD series with computed theme colors and shared canvas typography (drawTimeline, fillStyle)",
    ),
    "dfc93f8fc1674289c9a7": (
        "storage",
        "Read only the climate draft via shared storage (mountClimateWorkspace, storageGet)",
    ),
    "a90537dafbf4d4a10180": (
        "controller",
        "Coordinate climate drafts, journal and measurement lifecycle; science stays in the API (mountClimateWorkspace, computed dispatch or write)",
    ),
    "72e85be8af3c0320632a": (
        "controller",
        "Coordinate climate drafts, journal and measurement lifecycle; science stays in the API (mountClimateWorkspace, addEventListener)",
    ),
    "76618625a6f6188b4c0b": (
        "controller",
        "Notify the dashboard of a reading or its invalidation (mountClimateWorkspace, onReading)",
    ),
    "05448fbd9bf452e8499d": (
        "controller",
        "Coordinate climate drafts, journal and measurement lifecycle; science stays in the API (mountClimateWorkspace, textContent)",
    ),
    "4d01793e70e278f7920e": (
        "controller",
        "Coordinate climate drafts, journal and measurement lifecycle; science stays in the API (mountClimateWorkspace, textContent)",
    ),
    "c251853404b364956680": (
        "controller",
        "Coordinate climate drafts, journal and measurement lifecycle; science stays in the API (mountClimateWorkspace, addEventListener)",
    ),
    "4fffb572a40a01ef0e4b": (
        "controller",
        "Coordinate climate drafts, journal and measurement lifecycle; science stays in the API (mountClimateWorkspace, textContent)",
    ),
    "bdf82a3b77b8f9a0da31": (
        "controller",
        "Coordinate climate drafts, journal and measurement lifecycle; science stays in the API (mountClimateWorkspace, addEventListener)",
    ),
    "881c69331a0fe93db5a0": (
        "controller",
        "Coordinate climate drafts, journal and measurement lifecycle; science stays in the API (mountClimateWorkspace, textContent)",
    ),
    "f04c45a04e9026f5a239": (
        "controller",
        "Coordinate climate drafts, journal and measurement lifecycle; science stays in the API (mountClimateWorkspace, addEventListener)",
    ),
    "452de313d71abccaf070": (
        "controller",
        "Coordinate climate drafts, journal and measurement lifecycle; science stays in the API (mountClimateWorkspace, computed dispatch or write)",
    ),
    "8e1ecb8b2915b8081ee7": (
        "controller",
        "Coordinate climate drafts, journal and measurement lifecycle; science stays in the API (mountClimateWorkspace, computed dispatch or write)",
    ),
    "ddccc2481d836b1c0484": (
        "controller",
        "Coordinate climate drafts, journal and measurement lifecycle; science stays in the API (mountClimateWorkspace, addEventListener)",
    ),
    "ba74676243075773bbde": (
        "controller",
        "Coordinate climate drafts, journal and measurement lifecycle; science stays in the API (mountClimateWorkspace, textContent)",
    ),
    "698b08fa073aa0e47477": (
        "controller",
        "Coordinate climate drafts, journal and measurement lifecycle; science stays in the API (mountClimateWorkspace, textContent)",
    ),
    "531b963a373d59365953": (
        "controller",
        "Notify the dashboard of a reading or its invalidation (mountClimateWorkspace, onReading)",
    ),
    "8f14e028d25652f5a93b": (
        "controller",
        "Coordinate climate drafts, journal and measurement lifecycle; science stays in the API (mountClimateWorkspace, textContent)",
    ),
    "50886969d492f5f466f5": (
        "controller",
        "Coordinate climate drafts, journal and measurement lifecycle; science stays in the API (mountClimateWorkspace, textContent)",
    ),
    "77845fdf6f31951fdb75": (
        "controller",
        "Coordinate climate drafts, journal and measurement lifecycle; science stays in the API (mountClimateWorkspace, textContent)",
    ),
    "70658acc5a76f8644450": (
        "controller",
        "Publish greenhouse reference profiles to the dashboard (mountClimateWorkspace, onProfiles)",
    ),
    "c26182493dfeb693d714": (
        "controller",
        "Coordinate climate drafts, journal and measurement lifecycle; science stays in the API (mountClimateWorkspace, textContent)",
    ),
    "d9f995aa4f6441def0aa": (
        "controller",
        "Coordinate climate drafts, journal and measurement lifecycle; science stays in the API (mountClimateWorkspace, addEventListener)",
    ),
    "ba74a22cd80362aa438b": (
        "controller",
        "Coordinate climate drafts, journal and measurement lifecycle; science stays in the API (mountClimateWorkspace, addEventListener)",
    ),
    "151893f410718557b168": (
        "controller",
        "Coordinate climate drafts, journal and measurement lifecycle; science stays in the API (mountClimateWorkspace, addEventListener)",
    ),
    "acccfeb5dffc603286b9": (
        "controller",
        "Coordinate climate drafts, journal and measurement lifecycle; science stays in the API (mountClimateWorkspace, textContent)",
    ),
    "eb439dff2afce6ea8b6a": (
        "controller",
        "Track connectivity for the climate cloud view (mountClimateWorkspace, onlineMode)",
    ),
    "341cca3ebbe4ba720002": (
        "controller",
        "Coordinate climate drafts, journal and measurement lifecycle; science stays in the API (mountClimateWorkspace, textContent)",
    ),
    "6f02a1bb71bac1de6d07": (
        "controller",
        "Coordinate climate drafts, journal and measurement lifecycle; science stays in the API (mountClimateWorkspace, addEventListener)",
    ),
    "9a90427077737659444a": (
        "controller",
        "Coordinate climate drafts, journal and measurement lifecycle; science stays in the API (mountClimateWorkspace, addEventListener)",
    ),
    "7b3975ece2f2069cb139": (
        "controller",
        "Coordinate climate drafts, journal and measurement lifecycle; science stays in the API (mountClimateWorkspace, onBack)",
    ),
    "a3736f1dd5e22f923040": (
        "controller",
        "Coordinate climate drafts, journal and measurement lifecycle; science stays in the API (mountClimateWorkspace, addEventListener)",
    ),
    "50e8a39e915a74e33eb7": (
        "controller",
        "Coordinate climate drafts, journal and measurement lifecycle; science stays in the API (mountClimateWorkspace, addEventListener)",
    ),
    "7da426ee502953e74cdb": (
        "controller",
        "Coordinate climate drafts, journal and measurement lifecycle; science stays in the API (mountClimateWorkspace, addEventListener)",
    ),
    "937c261f73140711e60c": (
        "controller",
        "Coordinate climate drafts, journal and measurement lifecycle; science stays in the API (mountClimateWorkspace, addEventListener)",
    ),
    "b488905b336cb8ef8ed8": (
        "controller",
        "Coordinate climate drafts, journal and measurement lifecycle; science stays in the API (mountClimateWorkspace, addEventListener)",
    ),
    "446d52a55b33db936979": (
        "controller",
        "Coordinate climate drafts, journal and measurement lifecycle; science stays in the API (mountClimateWorkspace, addEventListener)",
    ),
    "12b17b35dd309d180df7": (
        "controller",
        "Coordinate climate drafts, journal and measurement lifecycle; science stays in the API (mountClimateWorkspace, addEventListener)",
    ),
    "4522b7df1586cb284515": (
        "controller",
        "Coordinate climate drafts, journal and measurement lifecycle; science stays in the API (mountClimateWorkspace, addEventListener)",
    ),
    "bb5c01e367fce012a2f6": (
        "controller",
        "Coordinate climate drafts, journal and measurement lifecycle; science stays in the API (mountClimateWorkspace, addEventListener)",
    ),
    "0a94b312c5fa2593039f": (
        "controller",
        "Coordinate climate drafts, journal and measurement lifecycle; science stays in the API (mountClimateWorkspace, addEventListener)",
    ),
    "af523ddc1240a4322748": (
        "controller",
        "Coordinate climate drafts, journal and measurement lifecycle; science stays in the API (mountClimateWorkspace, addEventListener)",
    ),
    "0e324485f03fdb4f6eb6": (
        "controller",
        "Coordinate climate drafts, journal and measurement lifecycle; science stays in the API (mountClimateWorkspace, textContent)",
    ),
    "0002d3eedbe710089ae8": (
        "controller",
        "Delegate detail navigation to the shell (mountClimateWorkspace, onNavigate)",
    ),
    "2e73adf53e3256aba063": (
        "navigation",
        "Coordinate climate drafts, journal and measurement lifecycle; science stays in the API (mountClimateWorkspace, addEventListener)",
    ),
    "56f3e1a73ab5177b0869": (
        "navigation",
        "Coordinate climate drafts, journal and measurement lifecycle; science stays in the API (mountClimateWorkspace, addEventListener)",
    ),
    "b12d67643c8fc544d58c": (
        "controller",
        "Coordinate climate drafts, journal and measurement lifecycle; science stays in the API (mountClimateWorkspace, addEventListener)",
    ),
    "a977a83a0c251d0a4de0": (
        "controller",
        "Coordinate climate drafts, journal and measurement lifecycle; science stays in the API (mountClimateWorkspace, onBack)",
    ),
    "cae3047f4d7016da3c84": (
        "controller",
        "Coordinate climate drafts, journal and measurement lifecycle; science stays in the API (mountClimateWorkspace, textContent)",
    ),
    "bccb1454473ab46257f0": (
        "controller",
        "Coordinate climate drafts, journal and measurement lifecycle; science stays in the API (mountClimateWorkspace, addEventListener)",
    ),
    "8845abe74237b29db551": (
        "controller",
        "Coordinate climate drafts, journal and measurement lifecycle; science stays in the API (mountClimateWorkspace, addEventListener)",
    ),
    "7ecf4d4ec281cbab2096": (
        "controller",
        "Coordinate climate drafts, journal and measurement lifecycle; science stays in the API (mountClimateWorkspace, addEventListener)",
    ),
    "36d0f6b33b33e5fd3fe2": (
        "controller",
        "Relabel the mounted view via the shared locale listener (mountClimateWorkspace, onLocaleChange)",
    ),
    "c61149cc4e3f6d774dcd": (
        "controller",
        "Coordinate climate drafts, journal and measurement lifecycle; science stays in the API (mountClimateWorkspace, textContent)",
    ),
    "a36ac778fc6b64b3bd4b": (
        "controller",
        "Coordinate climate drafts, journal and measurement lifecycle; science stays in the API (mountClimateWorkspace, textContent)",
    ),
    "4bdc7f8016a4a8609427": (
        "controller",
        "Coordinate climate drafts, journal and measurement lifecycle; science stays in the API (mountClimateWorkspace, textContent)",
    ),
    "30a230d4f8d2867043f5": (
        "controller",
        "Coordinate climate drafts, journal and measurement lifecycle; science stays in the API (mountClimateWorkspace, textContent)",
    ),
    "7a9cd70f2102b94436db": (
        "controller",
        "Bind solar day inputs and render returned daylight data (mountPhotoperiod, textContent)",
    ),
    "6d9cc5fe73b7071b9e41": (
        "controller",
        "Bind solar day inputs and render returned daylight data (mountPhotoperiod, addEventListener)",
    ),
    "72017a096c09cfef9b02": (
        "controller",
        "Bind solar day inputs and render returned daylight data (mountPhotoperiod, textContent)",
    ),
    "773d1f19ba66760682cb": (
        "controller",
        "Bind solar day inputs and render returned daylight data (mountPhotoperiod, addEventListener)",
    ),
    "c589e8aa7505e612c262": (
        "controller",
        "Bind solar day inputs and render returned daylight data (mountPhotoperiod, addEventListener)",
    ),
    "040c7e9d33d9be44dd02": (
        "controller",
        "Bind solar day inputs and render returned daylight data (mountPhotoperiod, addEventListener)",
    ),
    "fcecc9fcebc35d072b46": (
        "controller",
        "Bind solar day inputs and render returned daylight data (mountPhotoperiod, addEventListener)",
    ),
    "e092cbc9bea4778640f8": (
        "controller",
        "Bind solar day inputs and render returned daylight data (mountPhotoperiod, addEventListener)",
    ),
    "5664c56d8eff71f5ea40": (
        "controller",
        "Bind solar day inputs and render returned daylight data (mountPhotoperiod, addEventListener)",
    ),
    "9d64a9146824eff81781": (
        "controller",
        "Relabel the mounted view via the shared locale listener (mountPhotoperiod, onLocaleChange)",
    ),
    "f6a420ccfcce44da9588": (
        "controller",
        "Bind solar day inputs and render returned daylight data (mountPhotoperiod, textContent)",
    ),
    "3a5e627e27fadab546e2": (
        "translation",
        "Read-only VPD gauge and navigation to climate details (mountDashboard, t)",
    ),
    "e0edbd217e55f8420e2e": (
        "translation",
        "Read-only VPD gauge and navigation to climate details (mountDashboard, t)",
    ),
    "f5c7c2755b40dd6bef52": (
        "controller",
        "Read-only VPD gauge and navigation to climate details (mountDashboard, textContent)",
    ),
    "1b8a92f3bd24a3350120": (
        "navigation",
        "Read-only VPD gauge and navigation to climate details (mountDashboard, dispatchEvent)",
    ),
    "3f6970182f5f2297e7af": (
        "controller",
        "Read-only VPD gauge and navigation to climate details (mountDashboard, addEventListener)",
    ),
    "96039dd54173880888ed": (
        "navigation",
        "Shell delegates overview selection through the climate event contract (onViewChange, dispatchEvent)",
    ),
    "7d330aa278e9f97d835d": (
        "navigation",
        "Consume frozen navigation event names via the climate entry point (climateNavigationEvents, import)",
    ),
    "f47d8fba86cf2bf8975a": (
        "navigation",
        "Consume frozen navigation event names via the climate entry point (climateNavigationEvents, import)",
    ),
    "f0d6664002a469b3f3cc": (
        "controller",
        "Construct accessible SVG marks and format observed values (svg@12, createElementNS)",
    ),
    "dc81368d07d543bfdfe4": (
        "controller",
        "Construct accessible SVG marks and format observed values (svg@12, textContent)",
    ),
    "75e2ca06fbb9c4c4fe61": (
        "controller",
        "Construct accessible SVG marks and format observed values (display@19/anonymous@19, textContent)",
    ),
    "f8f556c1a431903ee0d0": (
        "controller",
        "Render classification and a fixed palette legend with separate localized text (renderMap@43, innerHTML)",
    ),
    "6db7cb3bcbe4a060d6e0": (
        "controller",
        "Render classification and a fixed palette legend with separate localized text (renderMap@43/anonymous@65, textContent)",
    ),
    "7bf6efcda0ab0d10ba47": (
        "controller",
        "Set evidence-based trend indicators and accessible descriptions (renderTrend@91, createElement)",
    ),
    "26c5b222d65e218bf8c0": (
        "controller",
        "Set evidence-based trend indicators and accessible descriptions (renderTrend@91, textContent)",
    ),
    "88f720d84540ebfed22d": (
        "controller",
        "Compose chart labels, units and SVG geometry from climate series (chart@99, createElement)",
    ),
    "8cf7c856e61c5e91a7fa": (
        "controller",
        "Compose chart labels, units and SVG geometry from climate series (chart@99, innerHTML)",
    ),
    "1b16a0db93f2e4ef5d30": (
        "controller",
        "Compose chart labels, units and SVG geometry from climate series (chart@99, textContent)",
    ),
    "e58636f3fde13da4bf26": (
        "controller",
        "Compose chart labels, units and SVG geometry from climate series (chart@99/anonymous@108, textContent)",
    ),
    "9c97d393e1f74933ffd1": (
        "controller",
        "Compose chart labels, units and SVG geometry from climate series (chart@99/anonymous@110, textContent)",
    ),
    "6b1744564931730cc1ce": (
        "controller",
        "Refresh localized crop, map and latest reading status (renderApprovedClimate@135/anonymous@137, textContent)",
    ),
    "1285ab901e8137d35095": (
        "controller",
        "Refresh localized crop, map and latest reading status (renderApprovedClimate@135, textContent)",
    ),
    "0ba70a69abcd47d2594b": (
        "controller",
        "Refresh localized crop, map and latest reading status (renderApprovedClimate@135, textContent)",
    ),
    "187d5c37885e1e03e531": (
        "controller",
        "Group reading inputs and emit input on explicit step adjustment (mountApprovedSettings@15, createElement)",
    ),
    "91316dd80382c8c5d963": (
        "controller",
        "Group reading inputs and emit input on explicit step adjustment (mountApprovedSettings@15, createElement)",
    ),
    "4222fe3e699d472f7c0e": (
        "controller",
        "Bind mutually exclusive PPFD and lux modes to existing fields (mountApprovedSettings@15, createElement)",
    ),
    "a1083cb4c2b78da5f608": (
        "controller",
        "Bind mutually exclusive PPFD and lux modes to existing fields (mountApprovedSettings@15, createElement)",
    ),
    "6e5d5cbf1da6e63e5d58": (
        "controller",
        "Group reading inputs and emit input on explicit step adjustment (mountApprovedSettings@15, createElement)",
    ),
    "cc5e901bea5d04341d5a": (
        "controller",
        "Group reading inputs and emit input on explicit step adjustment (mountApprovedSettings@15, textContent)",
    ),
    "b72b76f83839a0e22b44": (
        "controller",
        "Group reading inputs and emit input on explicit step adjustment (mountApprovedSettings@15/control@35, createElement)",
    ),
    "b2c7412681e6aecdf821": (
        "controller",
        "Group reading inputs and emit input on explicit step adjustment (mountApprovedSettings@15/control@35, textContent)",
    ),
    "1ad069160c31b6d37830": (
        "controller",
        "Group reading inputs and emit input on explicit step adjustment (mountApprovedSettings@15/control@35, addEventListener)",
    ),
    "e1479bfa69d1671ed53e": (
        "controller",
        "Group reading inputs and emit input on explicit step adjustment (mountApprovedSettings@15/control@35/anonymous@38, dispatchEvent)",
    ),
    "d5a8b67558628beecc04": (
        "controller",
        "Bind mutually exclusive PPFD and lux modes to existing fields (mountApprovedSettings@15, createElement)",
    ),
    "e42f08c08d0a0ece1d05": (
        "controller",
        "Bind mutually exclusive PPFD and lux modes to existing fields (mountApprovedSettings@15, createElement)",
    ),
    "5660020a309a79c24633": (
        "controller",
        "Bind mutually exclusive PPFD and lux modes to existing fields (mountApprovedSettings@15, textContent)",
    ),
    "a716dd11a737f620bb91": (
        "controller",
        "Bind mutually exclusive PPFD and lux modes to existing fields (mountApprovedSettings@15, createElement)",
    ),
    "ca9ceeb1a62b10c8b175": (
        "controller",
        "Bind mutually exclusive PPFD and lux modes to existing fields (mountApprovedSettings@15, createElement)",
    ),
    "6ed479eb31f52ca37ca8": (
        "controller",
        "Bind mutually exclusive PPFD and lux modes to existing fields (mountApprovedSettings@15, computed dispatch or write)",
    ),
    "cf8d8fd09b33d8cc7885": (
        "controller",
        "Bind mutually exclusive PPFD and lux modes to existing fields (mountApprovedSettings@15, addEventListener)",
    ),
    "a157297f294091a05112": (
        "controller",
        "Relabel settings groups and units on locale change (mountApprovedSettings@15/localize@69/anonymous@70, textContent)",
    ),
    "73b9c1df0c64e3088abf": (
        "controller",
        "Relabel settings groups and units on locale change (mountApprovedSettings@15/localize@69, textContent)",
    ),
    "2372fa4566ca280ec9ec": (
        "dom",
        "Cloud element construction delegates to the central DOM factory; climate supplies content",
    ),
    "a7c5c53ff9de4c8a7db5": ("controller", "Cloud entry button invokes the workspace reading navigation callback"),
    "4b4a8518bf4fd8aad615": ("controller", "Cloud archive read failure is displayed in its own localized status"),
    "d86b7d87fc69d28380c0": ("controller", "Cloud invalidation clears local status and report state"),
    "ef15b6d70ef6fd759cf4": ("controller", "Cloud local report requires a validated reading"),
    "eeeaa0144b5cd280405e": ("controller", "Cloud local-only result uses its dedicated localized status"),
    "146483aafe8af816055b": ("controller", "Cloud capability refresh uses the climate API and rejects stale revisions"),
    "a0fec9d489a5912ec0a9": (
        "controller",
        "Refresh consent, provider and archive labels without sending data (mountClimateCloud@10/anonymous@88, textContent)",
    ),
    "0598c7b4f29f66d66864": ("controller", "Cloud analysis requires reading and consent and rejects stale revisions"),
    "3f980aade97dd425b175": ("controller", "Cloud submission displays the missing-reading guard"),
    "2ac592760b06ddec9bff": ("controller", "Cloud submission displays the missing-consent guard"),
    "487c768041f2b91e5c4b": (
        "controller",
        "Refresh consent, provider and archive labels without sending data (mountClimateCloud@10/anonymous@98, textContent)",
    ),
    "9049bb7162e73b7deccd": ("controller", "Copy current analysis via climate report adapter"),
    "2305807506fe6e31549b": ("report_adapter", "Cloud report printing delegates to the central report printer"),
    "7435400bfa235e0725e3": (
        "controller",
        "Cloud report save uses the independent climate archive and reading context",
    ),
    "a4ccaeb9f79b9a79d51d": ("controller", "Cloud archive save success uses the climate settings translation"),
    "af732314897f49c552f9": ("controller", "Cloud archive save failure uses the central translation"),
    "c9b5518e80cd879c2a13": (
        "controller",
        "Cloud archive selection restores only the selected cloud report and context",
    ),
    "e55c2f6d3eb2db6fa763": (
        "report_adapter",
        "Cloud report download uses shared PDF and download services with a revision guard",
    ),
    "bb40f7abf169b1455234": (
        "controller",
        "Refresh consent, provider and archive labels without sending data (mountClimateCloud@10/anonymous@138, textContent)",
    ),
    "7a2a890ca9a1f05162bc": ("controller", "Cloud provider changes invalidate the prior analysis"),
    "e62d1202c001247c23f4": ("controller", "Cloud consent changes invalidate the prior analysis"),
    "ecde7f663a662a681d09": (
        "controller",
        "Refresh consent, provider and archive labels without sending data (mountClimateCloud@10, onLocaleChange)",
    ),
    "8ddbd97ceda1428bdfb7": (
        "controller",
        "Refresh consent, provider and archive labels without sending data (mountClimateCloud@10/anonymous@154, textContent)",
    ),
    "f9e4b34ab58f053f2b72": (
        "controller",
        "Refresh consent, provider and archive labels without sending data (mountClimateCloud@10/anonymous@154, textContent)",
    ),
    "f6d4437f777c182f828a": (
        "controller",
        "Refresh consent, provider and archive labels without sending data (mountClimateCloud@10/anonymous@154, textContent)",
    ),
    "ed163fda02bd7b3ba03d": (
        "controller",
        "Invalidate panel input and toggle geometry-specific angle controls (formFields@77/anonymous@82, addEventListener)",
    ),
    "d0c3e5cd74a886c707e9": (
        "controller",
        "Invalidate panel input and toggle geometry-specific angle controls (formFields@77/anonymous@82, addEventListener)",
    ),
    "9230c647b02cbeedf472": (
        "controller",
        "Invalidate panel input and toggle geometry-specific angle controls (formFields@77, addEventListener)",
    ),
    "1d10f08de7000ee59643": (
        "controller",
        "Invalidate panel input and toggle geometry-specific angle controls (formFields@77, addEventListener)",
    ),
    "350547ccf49a88c7b9bc": (
        "controller",
        "Initialize engineering controls and clear stale results (createPanel@183/appendGroup@192, dispatchEvent)",
    ),
    "8849f973ddc55d391743": (
        "controller",
        "Initialize engineering controls and clear stale results (createPanel@183/button@202, addEventListener)",
    ),
    "1b38b0e6018c25cfe2dd": (
        "controller",
        "Initialize engineering controls and clear stale results (createPanel@183/invalidate@210, textContent)",
    ),
    "85b7a487e43222b9f4c4": (
        "controller",
        "Bind measured context to an explicitly selected calculation (createPanel@183/syncReading@228, textContent)",
    ),
    "225a9b2e5add5fd26a0f": (
        "controller",
        "Validate inputs and display revision-checked engineering outcome (createPanel@183/calculate@321, textContent)",
    ),
    "5be4a43357021b3b1bb2": (
        "controller",
        "Validate inputs and display revision-checked engineering outcome (createPanel@183/calculate@321, textContent)",
    ),
    "31505481eb910e7d1650": (
        "controller",
        "Validate inputs and display revision-checked engineering outcome (createPanel@183/calculate@321, textContent)",
    ),
    "1b7e29dea39d60c6185e": (
        "controller",
        "Validate inputs and display revision-checked engineering outcome (createPanel@183/calculate@321, textContent)",
    ),
    "fa833d442bbda0f8494e": (
        "controller",
        "Refresh engineering, geometry and provenance labels (createPanel@183, onLocaleChange)",
    ),
    "506adcea54adb0ae3065": (
        "controller",
        "Refresh engineering, geometry and provenance labels (createPanel@183/anonymous@349, textContent)",
    ),
    "f5e1a5cc99571f9256c9": (
        "controller",
        "Refresh engineering, geometry and provenance labels (createPanel@183/anonymous@349, textContent)",
    ),
    "b8833185c55e47895317": (
        "controller",
        "Refresh engineering, geometry and provenance labels (createPanel@183/anonymous@349, textContent)",
    ),
    "b4ae33080a34d8961f03": (
        "controller",
        "Refresh engineering, geometry and provenance labels (createPanel@183/anonymous@349, textContent)",
    ),
    "38d48d377e3c19ccffd1": (
        "controller",
        "Refresh engineering, geometry and provenance labels (createPanel@183/anonymous@349, textContent)",
    ),
    "58eb4a3e1e3d9b28af21": (
        "controller",
        "Mount distinct engineering modes using local tool handles (mountClimateEngineering@365, computed dispatch or write)",
    ),
    "8adbbf82bb399e16b04f": (
        "controller",
        "Bind interval, location and spectrum controls to planner invalidation (mountLightPlanner@19/button@42, addEventListener)",
    ),
    "430014ff6ebe187026cb": (
        "controller",
        "Bind interval, location and spectrum controls to planner invalidation (mountLightPlanner@19, addEventListener)",
    ),
    "38824bd9c42954cd9164": (
        "controller",
        "Bind interval, location and spectrum controls to planner invalidation (mountLightPlanner@19/invalidate@89, textContent)",
    ),
    "a03a6ff370a4d921ece2": (
        "controller",
        "Bind interval, location and spectrum controls to planner invalidation (mountLightPlanner@19/addRow@97, addEventListener)",
    ),
    "af1322cef1427df83e43": (
        "controller",
        "Bind interval, location and spectrum controls to planner invalidation (mountLightPlanner@19/addRow@97, addEventListener)",
    ),
    "634e34f42e94db04db5b": (
        "controller",
        "Display calculation outcome or import validated measured context (mountLightPlanner@19/calculate@168, textContent)",
    ),
    "0a5e5a4460d17700911c": (
        "controller",
        "Display calculation outcome or import validated measured context (mountLightPlanner@19/calculate@168, textContent)",
    ),
    "510e97f5390bbb84db38": (
        "controller",
        "Display calculation outcome or import validated measured context (mountLightPlanner@19/updateSourceNotice@193, textContent)",
    ),
    "5fd52417359a7a8b24a0": (
        "controller",
        "Display calculation outcome or import validated measured context (mountLightPlanner@19/syncReading@202, dispatchEvent)",
    ),
    "bcfb39f262c3bc5c5212": (
        "controller",
        "Invalidate changed planning inputs and relabel existing intervals (mountLightPlanner@19, addEventListener)",
    ),
    "2d39a5a0f49551f5eb4c": (
        "controller",
        "Invalidate changed planning inputs and relabel existing intervals (mountLightPlanner@19, addEventListener)",
    ),
    "537d3e963296d6611781": (
        "controller",
        "Invalidate changed planning inputs and relabel existing intervals (mountLightPlanner@19, onLocaleChange)",
    ),
    "4e348792a67e0916090c": (
        "controller",
        "Invalidate changed planning inputs and relabel existing intervals (mountLightPlanner@19/anonymous@214, textContent)",
    ),
    "02dcf7be6e33106d7a41": (
        "controller",
        "Invalidate changed planning inputs and relabel existing intervals (mountLightPlanner@19/anonymous@214, textContent)",
    ),
    "d651155f6ac7571fa467": (
        "controller",
        "Delegate selected detail to existing choice controls and route title (selectClimateDetail@38, textContent)",
    ),
    "3aa3d8204bee9ff225ff": (
        "controller",
        "Delegate selected detail to existing choice controls and route title (selectClimateDetail@38, createElement)",
    ),
    "f1ea7bc1d8791c5cba28": (
        "controller",
        "Delegate selected detail to existing choice controls and route title (selectClimateDetail@38, textContent)",
    ),
    "9b00e3f15e627d58a386": (
        "controller",
        "Delegate selected detail to existing choice controls and route title (selectClimateDetail@38, addEventListener)",
    ),
    "1e7f830390d8f787d3e1": (
        "controller",
        "Delegate selected detail to existing choice controls and route title (selectClimateDetail@38/anonymous@85, dispatchEvent)",
    ),
    "f4ff641f981d2c6ec984": (
        "controller",
        "Delegate selected detail to existing choice controls and route title (selectClimateDetail@38/anonymous@85, onChoice)",
    ),
    "a7ae4c6421a9d325c894": (
        "controller",
        "Delegate scoped overview clicks (bindClimateOverview@95, addEventListener)",
    ),
    "07c1fa570317d7c0ba75": (
        "controller",
        "Render documented crop ranges and reference links as text (renderReferences@107, createElement)",
    ),
    "d0b1aebf8af12fe1047c": (
        "controller",
        "Render documented crop ranges and reference links as text (renderReferences@107, textContent)",
    ),
    "fa17360cf811cc1876e2": (
        "controller",
        "Render documented crop ranges and reference links as text (renderReferences@107, createElement)",
    ),
    "631f862abd1d8e570943": (
        "controller",
        "Render documented crop ranges and reference links as text (renderReferences@107, textContent)",
    ),
    "524f72cedc41069383f6": (
        "controller",
        "Render documented crop ranges and reference links as text (renderReferences@107, createElement)",
    ),
    "30be8a0e20ccbc05fbea": (
        "controller",
        "Render documented crop ranges and reference links as text (renderReferences@107, createElement)",
    ),
    "e03194644edfbc7562c7": (
        "controller",
        "Render documented crop ranges and reference links as text (renderReferences@107, textContent)",
    ),
    "927e3cfd6dfe230c46bf": (
        "controller",
        "Render documented crop ranges and reference links as text (renderReferences@107, createElement)",
    ),
    "b4835c5878932afe1f5e": (
        "controller",
        "Bind tri-state equipment observations and preserve unknown state (mountEquipment@129, createElement)",
    ),
    "37d5e1a76202f14090f8": (
        "controller",
        "Bind tri-state equipment observations and preserve unknown state (mountEquipment@129/anonymous@133, createElement)",
    ),
    "a65c0d101b5190f2d853": (
        "controller",
        "Bind tri-state equipment observations and preserve unknown state (mountEquipment@129/anonymous@133, createElement)",
    ),
    "87f2374719f40a4acebe": (
        "controller",
        "Bind tri-state equipment observations and preserve unknown state (mountEquipment@129/anonymous@133, createElement)",
    ),
    "0907d491d5e537a6a66c": (
        "controller",
        "Bind tri-state equipment observations and preserve unknown state (mountEquipment@129/anonymous@133, addEventListener)",
    ),
    "c428e1ba8956601b39fb": (
        "controller",
        "Bind tri-state equipment observations and preserve unknown state (mountEquipment@129/localize@140, textContent)",
    ),
    "bbc257b8ffb7592d523b": (
        "controller",
        "Bind tri-state equipment observations and preserve unknown state (mountEquipment@129/localize@140, textContent)",
    ),
    "a6825f9034f0037c45c2": ("controller", "Quick edit owns the climate-specific modal mount"),
    "e50b231dce111b4e5ba5": ("dom", "Quick edit delegates bubbling input/change dispatch to the shared DOM adapter"),
    "5117965902d4457da31f": ("controller", "Quick edit option selection writes through the original climate control"),
    "7397ca06eac142c023ae": ("controller", "Quick edit search refreshes only the local option list"),
    "1dc110498dcca2eb5a15": ("controller", "Quick edit disconnects its source observer on modal close"),
    "1c3300abc42cc3cd0d34": ("controller", "Quick edit prevents native form navigation"),
    "921bac6f5a3a89e7007c": ("controller", "Quick edit cancellation closes without changing the source"),
    "46d4ef69fdbf52b6a6c5": (
        "controller",
        "Quick edit validates the climate field before writing through its original control",
    ),
    "6c56dcd6457dff2f4e9e": ("controller", "Quick edit renders the central invalid-input message on rejection"),
    "786e2e318555e510c68f": (
        "controller",
        "Quick edit intercepts pointer activation only on its climate panel controls",
    ),
    "b89ad727ac05ed0834e7": ("controller", "Quick edit maps pointer and keyboard activation to the climate modal"),
    "66c98afd31149cbab30f": ("controller", "Quick edit prevents replay on its own modal"),
    "9e1093de448b8bca79f2": ("controller", "Quick edit closes its modal when the central locale changes"),
    "5236884193c7e3cc75ea": (
        "controller",
        "Populate finite manual observation, spectrum and range fields (createReadingForm@18/payload@21, computed dispatch or write)",
    ),
    "5de394955881f24e6286": (
        "controller",
        "Populate finite manual observation, spectrum and range fields (createReadingForm@18/payload@21, computed dispatch or write)",
    ),
    "8cac631986fdd3e133b5": (
        "controller",
        "Populate finite manual observation, spectrum and range fields (createReadingForm@18/payload@21, computed dispatch or write)",
    ),
    "fc437136b226226f0105": (
        "controller",
        "Indicate required field before focusing it (createReadingForm@18/validateReading@56, textContent)",
    ),
    "e0ead3f0be995bfd552b": ("palette", "Reading ring uses semantic border and green tokens from computed styles"),
    "03992ec52dc29bb12cb0": (
        "controller",
        "Render journal matrix caption and localized finite cell values (createReadingView@6/renderVpdTable@99, textContent)",
    ),
    "1f33ba7f2b369e956463": (
        "controller",
        "Render journal matrix caption and localized finite cell values (createReadingView@6/renderVpdTable@99, textContent)",
    ),
    "1da9e393a925b4f942ef": (
        "controller",
        "Climate archive read error is rendered in the climate report status through the shared translation runtime",
    ),
    "b60179cedc20efe33735": (
        "controller",
        "Climate report archive selection invokes its own renderer without changing the scientific reading",
    ),
    "f9a226302ba0ba15a05e": (
        "report_adapter",
        "Climate copy control delegates actual rendered text extraction and clipboard access to shared services",
    ),
    "072a805e74744cc01437": (
        "controller",
        "Delegate copy/download to central services and show local outcome (mountClimateReports@9/anonymous@47, textContent)",
    ),
    "8c04ced4e1a28ac9d941": (
        "controller",
        "Delegate copy/download to central services and show local outcome (mountClimateReports@9, addEventListener)",
    ),
    "f4455088c80fb992951c": (
        "controller",
        "Delegate copy/download to central services and show local outcome (mountClimateReports@9/anonymous@51, textContent)",
    ),
    "c6830b89bdab2e83c516": (
        "controller",
        "Climate save control requests validation through the workspace and archives only its accepted session report",
    ),
    "af62e9af7b51f16c5036": (
        "controller",
        "Climate archive write result uses its localized success label or the central save failure label",
    ),
    "836c84b262705903f992": (
        "controller",
        "Use reading status and revision guards for shared PDF export (mountClimateReports@9/anonymous@60, textContent)",
    ),
    "21f0b9f74d47529e1ea6": (
        "report_adapter",
        "Climate current-reading print requires the session report and delegates to the central printer",
    ),
    "66343e5d18d5026dbe6a": (
        "report_adapter",
        "Climate journal print requires saved entries and delegates to the central printer",
    ),
    "2db9c7a1839280db41d5": (
        "controller",
        "Use reading status and revision guards for shared PDF export (mountClimateReports@9/bindPdf@70, addEventListener)",
    ),
    "b2c07e3ed90740701833": (
        "controller",
        "Use reading status and revision guards for shared PDF export (mountClimateReports@9/bindPdf@70/anonymous@72, textContent)",
    ),
    "689c9ea0e41167f68ab9": ("controller", "Report clipboard failure to the calling panel"),
    "c20816bf1da047eeedb4": (
        "controller",
        "Clear stale analysis and select sampled day (mountClimateSensors@8/invalidate@31, textContent)",
    ),
    "78f970a4f4f27174e7ce": (
        "controller",
        "Bind JSON upload and revision-guarded sensor analysis (mountClimateSensors@8/render@39, addEventListener)",
    ),
    "a1041956af2fa47d0dbe": (
        "controller",
        "Bind JSON upload and revision-guarded sensor analysis (mountClimateSensors@8, addEventListener)",
    ),
    "87900707beea7a003616": (
        "controller",
        "Bind JSON upload and revision-guarded sensor analysis (mountClimateSensors@8, addEventListener)",
    ),
    "0ca6c6bbe4a30369caad": (
        "controller",
        "Delegate clipboard, printing and download of validated stream report (mountClimateSensors@8/anonymous@118, textContent)",
    ),
    "aeb7f2c2dc638bb1fafb": (
        "controller",
        "Bind JSON upload and revision-guarded sensor analysis (mountClimateSensors@8, addEventListener)",
    ),
    "003b81ac82ad396131f1": (
        "controller",
        "Delegate clipboard, printing and download of validated stream report (mountClimateSensors@8/anonymous@130, textContent)",
    ),
    "751045799dc453c5be1d": ("controller", "Copy current sensor analysis via climate report adapter"),
    "9e542c712795d3c73bc3": (
        "controller",
        "Delegate clipboard, printing and download of validated stream report (mountClimateSensors@8, addEventListener)",
    ),
    "49f00372a2a277d9f247": (
        "controller",
        "Delegate clipboard, printing and download of validated stream report (mountClimateSensors@8, addEventListener)",
    ),
    "24ae7d90f4d7f87e2ec0": (
        "controller",
        "Refresh labels and re-render the active report (mountClimateSensors@8, onLocaleChange)",
    ),
    "f352df7ae0066369b79d": (
        "controller",
        "Refresh labels and re-render the active report (mountClimateSensors@8/anonymous@150, textContent)",
    ),
    "0e6f18733a656ad679dd": (
        "controller",
        "Render documented preset and notify workspace on crop or period change (mountTargetPicker@15, createElement)",
    ),
    "68afd70c5ee51c6c45e2": (
        "controller",
        "Render documented preset and notify workspace on crop or period change (mountTargetPicker@15/anonymous@20, createElement)",
    ),
    "65ca9c06625fa868c54b": (
        "controller",
        "Render documented preset and notify workspace on crop or period change (mountTargetPicker@15/anonymous@20, addEventListener)",
    ),
    "8b32744e6f1427a62d68": (
        "controller",
        "Render documented preset and notify workspace on crop or period change (mountTargetPicker@15/refresh@32, textContent)",
    ),
    "06cd7dd945c81b682e7a": (
        "controller",
        "Render documented preset and notify workspace on crop or period change (mountTargetPicker@15/refresh@32, textContent)",
    ),
    "e575c1b77c923a9bf02e": (
        "controller",
        "Render documented preset and notify workspace on crop or period change (mountTargetPicker@15/refresh@32, textContent)",
    ),
    "98946b275035a06d9a67": (
        "controller",
        "Render documented preset and notify workspace on crop or period change (mountTargetPicker@15/refresh@32, textContent)",
    ),
    "1aab809931ee0e63b049": (
        "controller",
        "Render documented preset and notify workspace on crop or period change (mountTargetPicker@15/refresh@32, textContent)",
    ),
    "62d578680519b97da22f": ("controller", "Refresh selection before notifying workspace"),
    "db7d3d13327c360e9fe1": ("controller", "Bind crop and period to one change handler"),
    "c6a2c9d099332129496c": (
        "controller",
        "Build DLI selector from source-linked reference (bindDliTargetPicker@55, createElement)",
    ),
    "343524f043be5bdb880a": (
        "controller",
        "Build DLI selector from source-linked reference (bindDliTargetPicker@55, createElement)",
    ),
    "ae0e852ce4e5d8e59317": (
        "controller",
        "Build DLI selector from source-linked reference (bindDliTargetPicker@55, createElement)",
    ),
    "50428d78087efeb8d900": (
        "controller",
        "Build DLI selector from source-linked reference (bindDliTargetPicker@55/refresh@65, textContent)",
    ),
    "da5e89b3982824e5e571": (
        "controller",
        "Clear applied reference on manual input or crop change (bindDliTargetPicker@55, addEventListener)",
    ),
    "226bd99470cae707efe2": (
        "controller",
        "Clear applied reference on manual input or crop change (bindDliTargetPicker@55, addEventListener)",
    ),
    "5545d2332a975cf3683f": (
        "controller",
        "Clear applied reference on manual input or crop change (bindDliTargetPicker@55, addEventListener)",
    ),
    "d6ae7e1dea08d0f6029a": (
        "controller",
        "Annotate central observation plots with sampled mean and provenance (renderClimateHistoryVisuals@16/anonymous@25, createElement)",
    ),
    "592077bb9b5f6c0193b3": (
        "controller",
        "Annotate central observation plots with sampled mean and provenance (renderClimateHistoryVisuals@16/anonymous@25, textContent)",
    ),
    "92f4bdd2ae00eb2f42ce": (
        "controller",
        "Annotate central observation plots with sampled mean and provenance (renderClimateHistoryVisuals@16, createElement)",
    ),
    "1a2d3976481b5394e866": (
        "controller",
        "Annotate central observation plots with sampled mean and provenance (renderClimateHistoryVisuals@16, textContent)",
    ),
    "5071334b624e67a17726": ("dom", "Route climate elements through central DOM creation (element@7, createElement)"),
    "8760d01ac1e48f9a7d5e": ("typography", "Canvas inherits computed font family and central 13px size token"),
    "586b206a36398e8395ec": ("palette", "Journal plot inherits semantic text color from computed styles"),
    "64fa7e6122e95ee6ffc7": ("palette", "Journal plot grid uses semantic border token"),
    "4c8b05526182298b5333": (
        "nonlinguistic",
        "Canvas tick is formatted numeric data, not a hardcoded interface message",
    ),
    "1c0a5f91bae349c010dc": ("nonlinguistic", "Canvas tick is a 24-hour time coordinate, not prose"),
    "d560242bfc0ccc4b86b4": ("palette", "Journal series use semantic cyan and green tokens"),
    "a907740cc40580cc6d32": (
        "storage",
        "Workspace reads its historical climate draft namespace through shared storage",
    ),
    "dc2e567d349537c05899": (
        "controller",
        "Build finite preview draft from climate inputs (mountClimateWorkspace@75/refreshOverview@118, computed dispatch or write)",
    ),
    "b8c770e1696eabda34a1": (
        "controller",
        "Enter reading view, notify listeners and invalidate old reading/history (mountClimateWorkspace@75/renderEmptyReport@141, addEventListener)",
    ),
    "50dbea8f3db3ee7f80b3": (
        "controller",
        "Enter reading view, notify listeners and invalidate old reading/history (mountClimateWorkspace@75/clearReport@151, onReading)",
    ),
    "4ea5bbc10b4586556482": (
        "controller",
        "Enter reading view, notify listeners and invalidate old reading/history (mountClimateWorkspace@75/clearReport@151, textContent)",
    ),
    "bf2275d5c7e0ed33df11": (
        "controller",
        "Enter reading view, notify listeners and invalidate old reading/history (mountClimateWorkspace@75/clearHistory@166, textContent)",
    ),
    "cf34d51f65bd9a91a064": (
        "controller",
        "Bind observation, spectrum and substrate controls to invalidation (mountClimateWorkspace@75/anonymous@178, addEventListener)",
    ),
    "b151775bfc3a68501963": (
        "controller",
        "Bind observation, spectrum and substrate controls to invalidation (mountClimateWorkspace@75/refreshSpectra@200, textContent)",
    ),
    "50abda45b48fa188f5c8": ("controller", "Invalidate after spectrum selection"),
    "66a0a8c8e1a444ccdaaa": (
        "controller",
        "Bind observation, spectrum and substrate controls to invalidation (mountClimateWorkspace@75/refreshSubstrate@220, textContent)",
    ),
    "1465532b56b32efb0789": ("controller", "Invalidate after substrate selection"),
    "fc34da2cdaa901d69946": (
        "controller",
        "Register range controls and titles for validation and retranslation (mountClimateWorkspace@75, computed dispatch or write)",
    ),
    "082efef52ad1a919e32e": (
        "controller",
        "Register range controls and titles for validation and retranslation (mountClimateWorkspace@75, computed dispatch or write)",
    ),
    "5597888b58e8a1ac1920": ("controller", "Debounce edited local reference bounds"),
    "675c8b762f4c3f66b76d": (
        "controller",
        "Caption saved observation table (mountClimateWorkspace@75/renderHistory@266, textContent)",
    ),
    "842e40b90ad06449ac58": (
        "controller",
        "Reject stale journal responses (mountClimateWorkspace@75/loadHistory@306, textContent)",
    ),
    "8c846f2d03c7b79491a4": (
        "controller",
        "Publish validated reading and localized save, conflict or failure state (mountClimateWorkspace@75/calculate@344, onReading)",
    ),
    "99d0e0b5171b234a0e7c": (
        "controller",
        "Publish validated reading and localized save, conflict or failure state (mountClimateWorkspace@75/calculate@344, textContent)",
    ),
    "ad2578573aed54f0e8b0": (
        "controller",
        "Publish validated reading and localized save, conflict or failure state (mountClimateWorkspace@75/calculate@344, textContent)",
    ),
    "cd94d8fddc536e13eb8e": (
        "controller",
        "Refresh crop labels and expose documented profiles to dashboard (mountClimateWorkspace@75/refreshCropLabels@389, textContent)",
    ),
    "ad356943dd2b14e9fa99": (
        "controller",
        "Refresh crop labels and expose documented profiles to dashboard (mountClimateWorkspace@75/anonymous@392, onProfiles)",
    ),
    "ccc76d44e39672f8b9dc": (
        "controller",
        "Invalidate on context change and delegate report copy (mountClimateWorkspace@75/anonymous@411, textContent)",
    ),
    "9e06357b1c2174bbf69b": (
        "controller",
        "Refresh crop labels and expose documented profiles to dashboard (mountClimateWorkspace@75, addEventListener)",
    ),
    "35c903ca4fa6b14c4883": (
        "controller",
        "Invalidate on context change and delegate report copy (mountClimateWorkspace@75, addEventListener)",
    ),
    "4bba3632e413dc13fd89": (
        "controller",
        "Invalidate on context change and delegate report copy (mountClimateWorkspace@75, addEventListener)",
    ),
    "eeb853c6c803e075fb67": (
        "controller",
        "Invalidate on context change and delegate report copy (mountClimateWorkspace@75/anonymous@414, textContent)",
    ),
    "79e01e2a128097905a4b": (
        "controller",
        "Switch local/online view and return after manual apply (mountClimateWorkspace@75/setMode@430, onlineMode)",
    ),
    "895c8589f632f6ec9090": (
        "controller",
        "Switch local/online view and return after manual apply (mountClimateWorkspace@75/setMode@430, textContent)",
    ),
    "05965247f85d6523be1b": (
        "controller",
        "Switch local/online view and return after manual apply (mountClimateWorkspace@75, addEventListener)",
    ),
    "48fa3b8e5d10c5ea3db1": (
        "controller",
        "Switch local/online view and return after manual apply (mountClimateWorkspace@75, addEventListener)",
    ),
    "f685f2af489ff8e041de": (
        "controller",
        "Consume climate navigation events and scoped Escape action (mountClimateWorkspace@75/anonymous@438, onBack)",
    ),
    "10fe0963070c68a1f06d": (
        "controller",
        "Switch local/online view and return after manual apply (mountClimateWorkspace@75, addEventListener)",
    ),
    "654f93f1649b904e4ce5": (
        "controller",
        "Clear or recalculate only from climate controls and export independent reports (mountClimateWorkspace@75, addEventListener)",
    ),
    "36d59a93c5ac37ca7a20": (
        "controller",
        "Clear or recalculate only from climate controls and export independent reports (mountClimateWorkspace@75, addEventListener)",
    ),
    "59a0b233acf2c3889bea": (
        "controller",
        "Clear or recalculate only from climate controls and export independent reports (mountClimateWorkspace@75, addEventListener)",
    ),
    "a7e96fa3ca8394222f57": (
        "controller",
        "Clear or recalculate only from climate controls and export independent reports (mountClimateWorkspace@75, addEventListener)",
    ),
    "921a27093beeb98e0b4a": (
        "controller",
        "Clear or recalculate only from climate controls and export independent reports (mountClimateWorkspace@75, addEventListener)",
    ),
    "b4b90873fda940f11c14": (
        "controller",
        "Clear or recalculate only from climate controls and export independent reports (mountClimateWorkspace@75, addEventListener)",
    ),
    "031e4f4da0f2cd6ad29a": (
        "controller",
        "Clear or recalculate only from climate controls and export independent reports (mountClimateWorkspace@75, addEventListener)",
    ),
    "acf954dc1111f4be717e": (
        "controller",
        "Clear or recalculate only from climate controls and export independent reports (mountClimateWorkspace@75, addEventListener)",
    ),
    "c3e952b1daa20a9d10ac": (
        "controller",
        "Clear or recalculate only from climate controls and export independent reports (mountClimateWorkspace@75, addEventListener)",
    ),
    "fa873b883c5095b07acb": (
        "controller",
        "Clear or recalculate only from climate controls and export independent reports (mountClimateWorkspace@75, addEventListener)",
    ),
    "36f807fd21e54912e12c": (
        "controller",
        "Export independent session bundle or navigate to selected detail (mountClimateWorkspace@75/anonymous@474, textContent)",
    ),
    "0a31b6a06ce81d6ca674": (
        "controller",
        "Export independent session bundle or navigate to selected detail (mountClimateWorkspace@75/openOverviewDetail@483, onNavigate)",
    ),
    "2c59d9a6d326749fd5ef": (
        "controller",
        "Consume climate navigation events and scoped Escape action (mountClimateWorkspace@75, addEventListener)",
    ),
    "afe8daf541df47e94d07": (
        "controller",
        "Consume climate navigation events and scoped Escape action (mountClimateWorkspace@75, addEventListener)",
    ),
    "050f573255dc5e728c50": (
        "controller",
        "Consume climate navigation events and scoped Escape action (mountClimateWorkspace@75, addEventListener)",
    ),
    "d6ecea9cb66cf7909711": (
        "controller",
        "Consume climate navigation events and scoped Escape action (mountClimateWorkspace@75/anonymous@515, onBack)",
    ),
    "8ba1556e12364200fb48": (
        "controller",
        "Surface draft failure and debounce manual edits (mountClimateWorkspace@75/onFailure@543, textContent)",
    ),
    "12b3e5fb6b28e00b7a08": ("controller", "Debounce settings changes through the shared manual callback"),
    "c132bf628c6ffd739278": (
        "controller",
        "Surface draft failure and debounce manual edits (mountClimateWorkspace@75, addEventListener)",
    ),
    "9715b0dd42d58b4c3def": (
        "controller",
        "Surface draft failure and debounce manual edits (mountClimateWorkspace@75, addEventListener)",
    ),
    "54ecd6809c9c488704c4": (
        "controller",
        "Refresh localized fields and active report without changing readings (mountClimateWorkspace@75, onLocaleChange)",
    ),
    "eef4e6675bb17f0e020f": (
        "controller",
        "Refresh localized fields and active report without changing readings (mountClimateWorkspace@75/anonymous@558, textContent)",
    ),
    "54cd1a98d3fe0ca9d614": (
        "controller",
        "Refresh localized fields and active report without changing readings (mountClimateWorkspace@75/anonymous@558, textContent)",
    ),
    "1fdd7908ea1b37e0b4e9": (
        "controller",
        "Refresh localized fields and active report without changing readings (mountClimateWorkspace@75/anonymous@558, textContent)",
    ),
    "b75f6ecf9e643882b7b9": (
        "controller",
        "Refresh localized fields and active report without changing readings (mountClimateWorkspace@75/anonymous@558, textContent)",
    ),
    "bcca046d4d69f5c1587c": ("controller", "Clear stale results and errors"),
    "add94df096093242864a": ("controller", "Submit validated civil days and calibration, discard stale replies"),
    "3d88549ba48dd735b3f4": ("controller", "Show localized validation or storage error"),
    "0abc58199d2736fd0465": ("report_adapter", "Delegate printing to central infrastructure"),
    "6bbe5daf61a3fbf8be28": ("report_adapter", "Export only existing results via central download"),
    "a0e9fceb2a7ce05b6279": ("controller", "Invalidate edited solar parameters"),
    "6928186da8f6e7fa83a9": ("controller", "Invalidate after zone or station edits"),
    "b108e813cbf5250d2c0b": ("controller", "Invalidate on context selection"),
    "49a688f63aa9a985e3ab": ("controller", "Synchronize the first date with the journal"),
    "d0d542141c625426f15c": ("controller", "Relabel solar fields and results via central runtime"),
    "809c6b64f12496ce89b6": ("controller", "Relabel solar fields and results via central runtime"),
    "85c6ef5d63312e4d45b4": (
        "storage",
        "Latest climate reading uses historical dashboard compatibility key through shared storage",
    ),
    "844be1ef362c93ac1e70": (
        "storage",
        "Only persisted readings update the latest climate record through shared storage",
    ),
    "78fcb90d57e139d46782": (
        "storage",
        "Separate local and cloud record contracts consume shared archive infrastructure",
    ),
    "78a93dc4d08af77f9281": (
        "controller",
        "Climate archive delegates read failures to the consuming report status callback",
    ),
}


# Finite values traced to physicsFields in climate_shared_context.js and the
# advice code branches in climate_core/manual_advice.py, not arbitrary API text.
CLIMATE_FINITE_REVIEW_KEYS = {
    "2eecafa66caa777e5352": ("air_vpd_kpa", "leaf_vpd_kpa", "dewpoint_c"),
    "c887252e31bd32f1b4ec": (
        "condensation",
        "leaf_missing",
        "outside_missing",
        "drying_gradient",
        "moistening_gradient",
        "no_gradient",
        "below_target",
        "above_target",
        "within_target",
    ),
}


def review_climate_frontend(root, rows, frontend):
    """Verify finite translation calls and the reviewed storage/rendering bindings."""
    if frontend["errors"] or frontend["missingBindings"] or frontend["cycles"]:
        return
    prefix = "frontend/app/climate/"
    paths = sorted(
        {prefix + name for name in CLIMATE_TRANSLATION_BINDINGS}
        | {
            prefix + "report_archive.js",
            "frontend/app/science_modules.js",
            "frontend/app/main.js",
            "frontend/i18n/runtime.js",
            "frontend/i18n/catalogs.js",
            "frontend/app/storage.js",
            "frontend/app/dom.js",
            "frontend/app/farmer_report.js",
            "frontend/app/report_export.js",
            "frontend/app/download.js",
            "frontend/app/notifications.js",
            prefix + "climate_session.js",
            "frontend/index.html",
            "src/horticalc/science_reference/climate_core/manual_advice.py",
        }
    )
    paths = sorted(
        set(paths)
        | {
            "frontend/app/dashboard/dashboard.js",
            "frontend/app/dashboard/home_v3.js",
            "frontend/app/atlas/land_dossier.js",
            "frontend/app/shell.js",
            prefix + "index.js",
            "frontend/app/atlas/atlas_farmer_report.js",
            "frontend/app/typography.js",
            "frontend/app/graphics.js",
            "frontend/app/climate/climate_messages.js",
            "frontend/i18n/science_messages.js",
            "frontend/i18n/climate_ui_messages.js",
            prefix + "climate_routes.js",
            prefix + "climate_ui_catalog.js",
            prefix + "climate_ui_dashboard_messages.js",
            prefix + "climate_ui_controls_messages.js",
            "api/climate/cloud.py",
            "src/horticalc/science_reference/climate_core/climate_reference_bank.json",
            *(
                path.relative_to(root).as_posix()
                for path in (root / "src/horticalc/science_reference/climate_core").glob("*.py")
            ),
        }
    )
    proof = [
        [
            path,
            hashlib.sha256((root / path).read_bytes()).hexdigest(),
            frontend["forward"].get(path, []),
            frontend["reverse"].get(path, []),
        ]
        for path in paths
    ]
    digest = hashlib.sha256(json.dumps(proof, sort_keys=True, separators=(",", ":")).encode()).hexdigest()
    historical_review_is_current = digest == CLIMATE_FRONTEND_REVIEW_SHA256
    # Evaluate only the static message-data composition, never the application.
    script = (
        'import {buildCatalogs} from "./frontend/i18n/catalogs.js";'
        'import data from "./frontend/i18n/climate_ui_messages.js";'
        "console.log(JSON.stringify(buildCatalogs(locale=>({...data[locale]}))));"
    )
    result = subprocess.run(
        ["node", "--input-type=module", "-e", script], cwd=root, encoding="utf-8", capture_output=True, check=False
    )
    if result.returncode:
        return
    catalogs = json.loads(result.stdout)
    if set(catalogs) != {"en", "fa", "de", "es", "nl", "zh"}:
        return
    manifest = root / "scripts/climate_translation_reviews.json"
    if (
        not manifest.is_file()
        or hashlib.sha256(manifest.read_bytes()).hexdigest()
        != "6c1905564a07c51c62a40aa1bfc22bc64a2dfa440c7d928151301019f61b9b55"
    ):
        return
    dynamic = json.loads(manifest.read_text(encoding="utf-8"))
    sites = {
        (site["file"], site["line"], site["owner"], site["expression"]): site
        for site in frontend["candidates"]
        if site["kind"] == "t"
    }
    translation_wrappers = {}
    for path in {site["file"] for site in sites.values() if site["file"].startswith(prefix)}:
        # Use the AST binding's declaration line to confirm this specific .t wrapper.
        # Source-wide historical reviews still gate inferred or indirect expressions.
        translation_wrappers[path] = (root / path).read_text(encoding="utf-8").splitlines()
    definitions = {
        item["property"] for item in frontend["cssDefinitions"] if item["file"].startswith("frontend/styles/")
    }
    for row in rows:
        if row["resolution_status"] != "review_pending":
            continue
        path = row["source_path"]
        review = CLIMATE_FRONTEND_SITE_REVIEWS.get(row["audit_id"]) if historical_review_is_current else None
        if review:
            kind, responsibility = review
            if kind == "palette" and not {"--ag-border", "--ag-cyan", "--ag-green"} <= definitions:
                continue
            if kind == "typography" and not {"--ag-type-size-13px"} <= definitions:
                continue
            status = (
                "Independent responsibility with correct ownership"
                if kind == "controller"
                else "Canonically centralized"
                if kind == "nonlinguistic"
                else "Authorized shared infrastructure or adapter"
            )
            row.update(
                resolution_status=status,
                current_owner=path,
                correct_destination_owner=path,
                required_action="Preserve the verified owner",
                ownership_evidence={"responsibility": responsibility, "reviewed_binding_graph_sha256": digest},
            )
            continue
        if row["category"] != "frontend_t" or not path.startswith(prefix):
            continue
        site = sites.get((path, row["line"], row["symbol"], row["evidence"]))
        if not site:
            continue
        finite = CLIMATE_FINITE_REVIEW_KEYS.get(row["audit_id"])
        contract = dynamic["sites"].get(row["audit_id"])
        if historical_review_is_current and (finite or contract):
            if contract:
                if (path, row["line"], site["expression"]) != (
                    contract["source"],
                    contract["line"],
                    contract["expression"],
                ):
                    continue
                keys = dynamic["groups"].get(contract["group"])
                if not keys:
                    continue
            else:
                keys = ["science." + key for key in finite]
            values = [catalogs[locale].get(key) for key in keys for locale in sorted(catalogs)]
            if not all(
                isinstance(value, str) and value.strip() and not re.search(r"\{[A-Za-z0-9_]+\}", value)
                for value in values
            ):
                continue
            row.update(
                resolution_status="Canonically centralized",
                current_owner=path,
                correct_destination_owner=path,
                required_action="Preserve the verified owner",
                ownership_evidence={
                    "responsibility": "Finite labels traced to climate fields, UI options and scientific contracts",
                    "resolved_keys": keys,
                    "locales": sorted(catalogs),
                    "placeholders": [],
                    "reviewed_binding_graph_sha256": digest,
                },
            )
            continue
        if not site.get("alternatives"):
            continue
        expression, binding = site["expression"], site.get("definition") or {}
        binding_line = binding.get("line", 0)
        if expression.startswith("i18n.t(") and binding.get("name") == "i18n" and binding.get("type") == "Parameter":
            prefixes = ("",)
        elif expression.startswith("t(") and binding.get("name") == "t":
            lines = translation_wrappers[path]
            wrapper = lines[binding_line - 1] if 0 < binding_line <= len(lines) else ""
            traced = re.fullmatch(r'\s*const t\s*=\s*key\s*=>\s*i18n\.t\("([a-zA-Z.]+)"\s*\+\s*key\);\s*', wrapper)
            if traced:
                prefixes = (traced[1],)
            elif historical_review_is_current:
                prefixes = CLIMATE_TRANSLATION_BINDINGS.get(path.removeprefix(prefix), ())
            else:
                continue
        else:
            continue
        keys = []
        for alternative in site["alternatives"]:
            key = next((p + alternative for p in prefixes if p + alternative in catalogs["en"]), None)
            if key is None:
                break
            keys.append(key)
        else:
            values = [catalogs[locale].get(key) for key in keys for locale in sorted(catalogs)]
            if not all(isinstance(value, str) and value.strip() for value in values):
                continue
            params = set(re.findall(r"[,\{]\s*([A-Za-z_][A-Za-z_0-9]*)\s*:", expression))
            if any(set(re.findall(r"\{([A-Za-z0-9_]+)\}", value)) != params for value in values):
                continue
            shared = all(key.startswith(("errors.", "home.", "common.")) or key == "science.invalid" for key in keys)
            status = "Authorized shared infrastructure or adapter" if shared else "Canonically centralized"
            row.update(
                resolution_status=status,
                current_owner=path,
                correct_destination_owner=path,
                required_action="Preserve the verified owner",
                ownership_evidence={
                    "responsibility": "Finite translation keys use the central six-language runtime",
                    "resolved_keys": keys,
                    "locales": sorted(catalogs),
                    "placeholders": sorted(params),
                    "binding": binding,
                    "current_binding_graph_sha256": digest,
                },
            )


def review_climate_structure(rows, frontend):
    """Accept only structural ownership supported by inspected source evidence."""

    def accept(row, status, owner, proof):
        row.update(
            resolution_status=status,
            current_owner=owner,
            correct_destination_owner=owner,
            required_action="Preserve the verified owner",
            ownership_evidence=proof,
        )

    css_groups = defaultdict(list)
    for row in rows:
        if row["category"] == "frontend_style":
            css_groups[row["source_path"]].append(row)
    for file, group in css_groups.items():
        reviewed = CLIMATE_CSS_REVIEWS.get(file)
        digest = hashlib.sha256("\n".join(sorted(row["audit_id"] for row in group)).encode()).hexdigest()
        if not reviewed or (len(group), digest) != reviewed[:2]:
            continue
        for row in group:
            status = (
                "Canonically centralized"
                if file.startswith("frontend/app/climate/")
                else "Authorized shared infrastructure or adapter"
            )
            accept(
                row,
                status,
                file,
                {"declaration": row["evidence"], "reviewed_set_sha256": digest, "responsibility": reviewed[2]},
            )

    shared_imports = {
        "frontend/app/element_lookup.js": {"byId"},
        "frontend/app/formatting.js": {"numberFormatter", "parseAssayInput"},
        "frontend/app/civil_day.js": {"dateFormatter", "recordedLocalMinute"},
        "frontend/app/graphics.js": {"finiteStatistics", "svgNode"},
        "frontend/app/download.js": {"downloadBlob"},
        "frontend/app/notifications.js": {"copyText"},
        "frontend/app/farmer_report.js": {"printFarmerReport", "farmerReportText"},
        "frontend/app/report_export.js": {"textReportPdf"},
        "frontend/app/report_visuals.js": {
            "pairedValueBars",
            "reportVisuals",
            "reportDial",
            "referenceBars",
            "finiteStatistics",
            "observationPlot",
        },
        "frontend/app/crop_profile_filters.js": {"cultivationOrStageLabel", "allGrowingMediaChoices"},
        "frontend/app/dom.js": {"createElement", "createTextElement", "dispatchControlEvent"},
        "frontend/app/form_draft.js": {"bindFormDraft", "draftFields"},
        "frontend/app/storage.js": {"recordArchive", "storageGet", "storageSet"},
        "frontend/i18n/runtime.js": {"getLocale", "translate"},
        "frontend/app/typography.js": {"canvasLabelFont"},
    }
    # Read-only climate contracts are intentionally used by the dashboard and Atlas.
    climate_readers = {
        "frontend/app/atlas/land_dossier.js": {"readClimateDayV1"},
        "frontend/app/dashboard/dashboard.js": {"readLatestClimateReading", "climateVpdStatusV1"},
        "frontend/app/dashboard/home_v3.js": {"climateJournalPoints", "readClimateDayV1"},
    }
    resolved_bindings = not (frontend["errors"] or frontend["missingBindings"] or frontend["cycles"])
    bindings = {(entry["file"], entry["target"], entry["name"]) for entry in frontend["bindings"]}
    tokens = {
        entry["property"]
        for entry in frontend["cssDefinitions"]
        if entry["file"] == "frontend/styles/agrinest-palette.css"
    }
    shared_anchors = {
        "home-climate",
        "openClimate",
        "homeDashboard",
        "homeV3",
        "mobileModules",
        "mobileAtlas",
        "mobileReports",
        "mobileAppNavigation",
    }
    for row in rows:
        if row["audit_id"] in CLIMATE_EXTERNAL_UI_REVIEWS:
            accept(
                row,
                "Authorized shared infrastructure or adapter",
                row["source_path"],
                {"responsibility": CLIMATE_EXTERNAL_UI_REVIEWS[row["audit_id"]], "source_evidence": row["evidence"]},
            )
        path, target, symbol = row["source_path"], row["evidence"], row["symbol"]
        if resolved_bindings and row["category"] == "frontend_import":
            if target == "frontend/app/climate/index.js" and symbol in climate_readers.get(path, set()):
                accept(
                    row,
                    "Authorized shared infrastructure or adapter",
                    path,
                    {"resolved_binding": symbol, "target": target, "contract": "Read-only climate projection"},
                )
            elif (path, target, symbol) == (
                "frontend/i18n/science_messages.js",
                "frontend/app/climate/climate_messages.js",
                "default",
            ):
                accept(
                    row,
                    "Authorized shared infrastructure or adapter",
                    path,
                    {"resolved_binding": symbol, "target": target, "contract": "Catalogue composition only"},
                )
        if (
            resolved_bindings
            and row["category"] == "frontend_font"
            and path == "frontend/app/climate/climate_workspace.js"
            and target == 'ctx.font = canvasLabelFont(styles, "--ag-type-size-13px")'
            and "--ag-type-size-13px" in tokens
            and (path, "frontend/app/typography.js", "canvasLabelFont") in bindings
        ):
            accept(
                row,
                "Authorized shared infrastructure or adapter",
                path,
                {"shared_owner": "frontend/app/typography.js", "token": "--ag-type-size-13px"},
            )
        if row["category"] == "frontend_import" and row["source_path"].startswith("frontend/app/climate/"):
            target, symbol = row["evidence"], row["symbol"]
            if frontend["errors"] or frontend["missingBindings"] or frontend["cycles"]:
                continue
            if target.startswith("frontend/app/climate/"):
                accept(
                    row,
                    "Canonically centralized",
                    row["source_path"],
                    {"resolved_binding": symbol, "target": target, "graph": "acyclic"},
                )
            elif symbol in shared_imports.get(target, set()):
                accept(
                    row,
                    "Authorized shared infrastructure or adapter",
                    row["source_path"],
                    {"resolved_binding": symbol, "shared_owner": target, "graph": "acyclic"},
                )
        if row["category"] == "markup" and row["source_path"] == "frontend/index.html":
            anchors = row.get("ownership_anchors", [])
            ids = [attrs.get("id") for attrs in anchors if attrs.get("id")]
            if "climateModule" in ids:
                accept(
                    row,
                    "Canonically centralized",
                    "frontend/index.html#climateModule",
                    {
                        "ancestor_ids": ids,
                        "contract": "Single static application mount, climate controllers own behavior",
                    },
                )
            elif shared_anchors.intersection(ids):
                anchor = next(id_ for id_ in reversed(ids) if id_ in shared_anchors)
                accept(
                    row,
                    "Authorized shared infrastructure or adapter",
                    "frontend/index.html#" + anchor,
                    {"ancestor_ids": ids, "contract": "Shared shell, icon or read-only navigation/display surface"},
                )
            elif row["evidence"].get("attributes", {}).get("href", "").split("?")[0] == "app/climate/climate-v4.css":
                accept(
                    row,
                    "Authorized shared infrastructure or adapter",
                    "frontend/index.html",
                    {
                        "contract": "Single existing stylesheet entry point",
                        "href": row["evidence"]["attributes"]["href"],
                    },
                )


def climate_profile(root, report):
    """Structural review queue; no automatic acceptance of unreviewed ownership."""
    frontend = report["frontend_ast"]
    scope = re.compile(r"climate|psychrometric|dew.?point|vpd|ppfd|thermal.screen|light.planning", re.I)
    domain = ("src/horticalc/science_reference/climate_core/", "api/climate/", "frontend/app/climate/")
    rows = []
    occurrences = Counter()

    def add(category, file, line, symbol, evidence):
        owner = next((prefix for prefix in domain if file.startswith(prefix)), file)
        target = owner if owner in domain else "review domain versus shared ownership"
        key = json.dumps([category, file, symbol, evidence], sort_keys=True, ensure_ascii=False)
        occurrences[key] += 1
        identity = hashlib.sha256((key + str(occurrences[key])).encode()).hexdigest()[:20]
        dependencies = {"outgoing": frontend["forward"].get(file, []), "incoming": frontend["reverse"].get(file, [])}
        if file.endswith(".py"):
            module = module_name(root / file, root)
            graph = report["dependency_graphs"]["python_all"]
            dependencies = {
                "outgoing": graph.get(module, []),
                "incoming": sorted(name for name, edges in graph.items() if module in edges),
            }
        rows.append(
            {
                "audit_id": identity,
                "category": category,
                "source_path": file,
                "line": line,
                "symbol": symbol,
                "current_owner": owner,
                "correct_destination_owner": target,
                "dependency_relationships": dependencies,
                "evidence": evidence,
                "required_action": "Inspect implementation and consumers before classification",
                "resolution_status": "review_pending",
            }
        )

    for file in report["source_inventory"]["src/horticalc"] + report["source_inventory"]["api"]:
        if not file.endswith(".py"):
            continue
        tree = ast.parse((root / file).read_text(encoding="utf-8"))
        for node in tree.body:
            if isinstance(node, (*FUNCTIONS, ast.ClassDef)) and (
                file.startswith(domain) or scope.search(ast.unparse(node))
            ):
                add("python_symbol", file, node.lineno, node.name, ast.unparse(node).splitlines()[0])
    for site in frontend["candidates"]:
        if site["file"].startswith(domain) or scope.search(str(site["expression"])):
            add("frontend_" + site["kind"], site["file"], site["line"], site["owner"], site["expression"])
    for binding in frontend["bindings"]:
        if binding["file"].startswith(domain) or binding["target"].startswith(domain) or scope.search(binding["name"]):
            add("frontend_import", binding["file"], binding["line"], binding["name"], binding["target"])
    for file in report["source_inventory"]["frontend"]:
        if not file.endswith(".html"):
            continue
        parser = ClimateMarkup(scope.pattern)
        parser.feed((root / file).read_text(encoding="utf-8"))
        parser.close()
        for row, anchors in zip(parser.rows, parser.ownership_anchors, strict=True):
            add("markup", file, row["line"], row["tag"], {k: v for k, v in row.items() if k != "line"})
            rows[-1]["ownership_anchors"] = anchors
    review_climate_structure(rows, frontend)
    review_climate_python(root, rows, report)
    review_climate_frontend(root, rows, frontend)
    for row in rows:
        if row["resolution_status"] == "review_pending":
            continue
        category = row["category"]
        if category == "frontend_createElement" and row["evidence"].startswith("createElement("):
            row["disposition"] = "CENTRALIZE"
        elif category == "frontend_import" or "climateNavigationEvents." in str(row["evidence"]):
            row["disposition"] = "CONTRACT"
        else:
            row["disposition"] = "KEEP"
    references = repository_reference_candidates(root, signal=scope, path_scope=scope)
    return {
        "scope": "Climate structural review queue, not complete semantic acceptance",
        "repository_references": references,
        "inventory": rows,
        "category_counts": dict(Counter(row["category"] for row in rows)),
        "review_pending": sum(row["resolution_status"] == "review_pending" for row in rows),
        "review_classifications": dict(Counter(row["resolution_status"] for row in rows)),
        "review_coverage_percentage": round(
            100 * sum(row["resolution_status"] != "review_pending" for row in rows) / len(rows), 2
        )
        if rows
        else None,
        "consolidation_percentage": None,
        "limitations": [
            "Review queue includes valid independent/shared responsibilities.",
            "Lexical references require semantic review; no deletion authorization.",
            "No scientific, functional or browser acceptance.",
        ],
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=ROOT)
    parser.add_argument("--output", type=Path)
    parser.add_argument("--profile", choices=("nutrition", "climate"), default="nutrition")
    parser.add_argument("--compare-baseline", type=Path, help="Compare source inventory against an earlier audit JSON")
    parser.add_argument(
        "--write-stock-contract", action="store_true", help="Regenerate the offline scientific input contract"
    )
    backend = parser.add_mutually_exclusive_group()
    backend.add_argument(
        "--frontend-ast",
        action="store_true",
        help="Include Espree and PostCSS inventory using installed lint dependencies",
    )
    backend.add_argument(
        "--frontend-ast-offline",
        type=Path,
        metavar="NODE_MODULES",
        help="Alternate static inventory using existing TypeScript, ts-node/Acorn and PostCSS; not canonical lint",
    )
    args = parser.parse_args()
    if args.write_stock_contract:
        (args.root.resolve() / STOCK_CONTRACT_PATH).write_text(
            stock_contract_source(args.root.resolve()), encoding="utf-8"
        )
    report = collect(args.root.resolve())
    if args.frontend_ast or args.frontend_ast_offline is not None or args.profile == "climate":
        report["frontend_ast"] = frontend_ast_inventory(args.root.resolve(), args.frontend_ast_offline)
    if args.profile == "climate":
        report["climate_profile"] = climate_profile(args.root.resolve(), report)
    if args.compare_baseline:
        previous = json.loads(args.compare_baseline.read_text(encoding="utf-8"))
        report["source_inventory_delta"] = inventory_delta(previous, report)
    result = json.dumps(report, ensure_ascii=False, indent=2)
    if args.output:
        args.output.write_text(result + "\n", encoding="utf-8")
    else:
        print(result)

    if report.get("frontend_ast", {}).get("errors"):
        raise SystemExit("Incomplete frontend inventory: see frontend_ast.errors")


if __name__ == "__main__":
    main()
