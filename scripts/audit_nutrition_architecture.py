"""Read-only architecture inventory; candidates require review, not automatic deletion."""

from __future__ import annotations

import argparse
import ast
import builtins
import hashlib
import importlib.util
import json
import re
import symtable
from collections import Counter, defaultdict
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
    r"crop_suggestions\.js|science_context_view\.js|download\.js|notifications\.js|workspace_help\.js|"
    r"locale_columns\.js|dom_bindings\.js|paths\.py)"
)
JS_IMPORT = re.compile(r"""(?:\bfrom\s*|\bimport\s*(?:\(\s*)?)[\"'](\.[^\"']+)[\"']""")
JS_FUNCTION = re.compile(r"\b(?:async\s+)?function\s+([A-Za-z_$][\w$]*)\s*\(")
IDENTIFIER = re.compile(r"\b[A-Za-z_]\w*\b")
FUNCTIONS = (ast.FunctionDef, ast.AsyncFunctionDef)
IMPLICIT_GLOBALS = {"__name__", "__file__", "__package__", "__path__", "__spec__", "__loader__", "__builtins__", "__cached__", "__annotations__", "__doc__"}


DOMAIN_SEEDS = {
    "calculation": (
        "src/horticalc/nutrition_calculation.py",
        "src/horticalc/solution_inventory.py",
    ),
    "chemistry": (
        "src/horticalc/chemistry.py",
        "src/horticalc/nutrient_conversion.py",
        "src/horticalc/solution_equilibrium.py",
        "src/horticalc/solution_chemistry.py",
        "src/horticalc/ec.py",
    ),
    "solver": (
        "src/horticalc/solver.py",
        "src/horticalc/solver_strategies.py",
        "src/horticalc/solver_problem.py",
        "src/horticalc/solver_result.py",
        "src/horticalc/solver_variants.py",
        "src/horticalc/priority_solver.py",
        "src/horticalc/recommendation.py",
    ),
    "water_ro": (
        "src/horticalc/nutrition_water.py",
        "src/horticalc/water_evidence.py",
        "frontend/app/water.js",
        "frontend/app/nutrition_water_payload.js",
    ),
    "formula_bank": (
        "data/nutrient_solutions",
        "src/horticalc/nutrient_profiles.py",
        "src/horticalc/paths.py",
        "src/horticalc/data_io.py",
        "frontend/app/profiles.js",
        "frontend/app/crop_profile_metadata.js",
    ),
    "fertilizer_bank": (
        "data/fertilizers.csv",
        "src/horticalc/data_io.py",
        "src/horticalc/material_quality.py",
        "frontend/app/fertilizer_picker.js",
        "frontend/app/fertilizer_identity.js",
    ),
    "traditional": (
        "src/horticalc/nutrition_calculation.py",
        "frontend/app/calculator.js",
    ),
    "direct_preparation": (
        "src/horticalc/stock_solutions.py",
        "frontend/app/nutrition_preparation_view.js",
        "frontend/app/farmer_stock_settings.js",
    ),
    "multi_tank": (
        "src/horticalc/stock_models.py",
        "src/horticalc/stock_allocation.py",
        "src/horticalc/stock_delivery_balance.py",
        "frontend/app/stocks.js",
    ),
    "acid_compatibility": (
        "src/horticalc/stock_acid.py",
        "src/horticalc/stock_compatibility.py",
        "src/horticalc/stock_solubility.py",
        "frontend/app/stock_acid_model.js",
    ),
    "industrial_injection": (
        "src/horticalc/stock_injection.py",
        "src/horticalc/injection_control.py",
        "src/horticalc/injection_session.py",
        "frontend/app/nutrition_industrial.js",
    ),
    "plc_safety": (
        "src/horticalc/industrial_control.py",
        "src/horticalc/industrial_monitor.py",
        "src/horticalc/injection_gateway.py",
        "src/horticalc/injection_equipment.py",
        "api/industrial.py",
    ),
    "persistence": (
        "src/horticalc/data_io.py",
        "src/horticalc/solver_history.py",
        "src/horticalc/snapshot_identity.py",
        "frontend/app/storage.js",
        "frontend/app/history.js",
    ),
    "six_locales": (
        "frontend/i18n/nutrition_workspace_messages.js",
        "frontend/i18n/catalogs.js",
        "frontend/i18n/runtime.js",
    ),
    "palette_typography": (
        "frontend/styles/agrinest-palette.css",
        "frontend/app/typography.js",
    ),
    "report_formatting": (
        "frontend/app/formatting.js",
        "frontend/app/solver_printable.js",
        "frontend/app/farmer_report_format.js",
        "frontend/app/report_export.js",
    ),
    "navigation_settings": (
        "frontend/app/nutrition_routes.js",
        "frontend/app/settings_routes.js",
        "frontend/app/industrial_routes.js",
        "frontend/app/settings.js",
        "frontend/app/shell.js",
    ),
    "controllers_ui": (
        "frontend/app/nutrition_overview.js",
        "frontend/app/solver.js",
        "frontend/app/stocks.js",
        "frontend/app/dom.js",
        "api/app.py",
        "api/nutrition_payload.py",
    ),
}


def domain_import_inventory(root, py_sources, js_graph, import_sites):
    """Report source-backed entrypoint candidates and direct import consumers by domain."""
    python_paths = {path.relative_to(root).as_posix(): name for name, path in py_sources.items()}
    inventory = {}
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
            "non_import_entrypoints": [
                path for path in present if path not in python_paths and path not in js_graph
            ],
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
        isinstance(value, ast.Name) and value.id == "TYPE_CHECKING"
        or isinstance(value, ast.Attribute) and value.attr == "TYPE_CHECKING"
        and isinstance(value.value, ast.Name) and value.value.id == "typing"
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
            if (checking is True and child in parent.body) or (
                checking is False and child in parent.orelse
            ):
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
            {"source": module, "target": target, "line": node.lineno,
             "context": context, "conditional": conditional}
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
            importlib_names.update(
                alias.asname or alias.name for alias in node.names if alias.name == "importlib"
            )
    candidates = []
    for node in ast.walk(tree):
        if not isinstance(node, ast.Call):
            continue
        name = node.func
        builtin_import = isinstance(name, ast.Name) and name.id == "__import__"
        module_import = (
            isinstance(name, ast.Name) and name.id in import_module_names
            or isinstance(name, ast.Attribute) and name.attr == "import_module"
            and isinstance(name.value, ast.Name) and name.value.id in importlib_names
        )
        if not (builtin_import or module_import):
            continue

        def argument(position, keyword):
            return node.args[position] if len(node.args) > position else next(
                (item.value for item in node.keywords if item.arg == keyword), None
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
        candidates.append({
            "module": module, "line": node.lineno, "literal_target": literal,
            "context": context, "conditional": conditional, "resolved_targets": sorted(targets),
        })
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


def nutrition_catalogue_coverage(root):
    """Verify parity of the existing JSON-shaped central nutrition message bank."""
    path = root / "frontend/i18n/nutrition_workspace_messages.js"
    source = path.read_text(encoding="utf-8")
    # This catalogue is a JSON object exported by an ES module, not arbitrary JS.
    catalogue = json.loads(source[source.index("{"):source.rindex("}") + 1])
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
            "blank": sorted(key for key, value in messages.items()
                            if not isinstance(value, str) or not value.strip()),
            "placeholder_mismatches": [
                {"key": key, "missing": sorted(placeholders(reference_messages[key]) - placeholders(messages[key])),
                 "extra": sorted(placeholders(messages[key]) - placeholders(reference_messages[key]))}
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
    if body and isinstance(body[0], ast.Expr) and isinstance(body[0].value, ast.Constant):
        if isinstance(body[0].value.value, str):
            body.pop(0)
    if sum(1 for statement in body for _ in ast.walk(statement)) < 25:
        return None
    shape = ast.dump(node.args, include_attributes=False) + "|" + "|".join(
        ast.dump(statement, include_attributes=False) for statement in body
    )
    return hashlib.sha256(shape.encode()).hexdigest()


def nutrition_typography_inventory(root, style_paths):
    """Measure direct central references separately from inherited/local/literal values."""
    owners = (
        "frontend/styles/agrinest-palette.css", "frontend/styles/base.css",
        "frontend/styles/themes.css", "frontend/styles/agrinest-global-skin.css",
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
                candidates.append({"property": prop, "value": value,
                                   "noncentral_tokens": sorted(refs - central_tokens)})
        inventory[path.relative_to(root).as_posix()] = {
            "declarations": sum(counts.values()), "classification": dict(counts),
            "candidates": candidates,
        }
    return inventory


def javascript_dynamic_import_candidates(source, relative):
    """Flag literal and computed import() sites without evaluating JavaScript."""
    result = []
    for match in re.finditer(r"\bimport\s*\(\s*", source):
        literal = re.match(r"""(["'])([^"'\n]+)\1\s*(?=[,)])""", source[match.end():])
        result.append({
            "file": relative, "line": source.count("\n", 0, match.start()) + 1,
            "literal_target": literal[2] if literal else None,
        })
    return result


def collect(root):
    required = ("src/horticalc", "api", "frontend/app", "frontend/i18n", "frontend/styles", "tests", "scripts")
    absent = [folder for folder in required if not (root / folder).is_dir()]
    if absent:
        raise ValueError("Incomplete architecture source tree: " + ", ".join(absent))
    python_paths = sorted(
        path for folder in ("src", "api") for path in (root / folder).rglob("*.py")
    )
    js_paths = sorted((root / "frontend").rglob("*.js"))
    py_sources = {module_name(path, root): path for path in python_paths}
    js_sources = {path.resolve(): path.relative_to(root).as_posix() for path in js_paths}
    eager, all_edges, runtime_edges, js_graph = {}, {}, {}, {}
    import_sites, dynamic_imports = [], []
    duplicate_bodies, same_names = defaultdict(list), defaultdict(list)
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
            sites = python_import_sites(tree, module, path.name == "__init__.py", py_sources)
            calls = python_dynamic_import_candidates(tree, module, py_sources, path.name == "__init__.py")
            dynamic_imports.extend(calls)
            sites.extend(
                {"source": module, "target": target, "line": call["line"],
                 "context": call["context"], "conditional": call["conditional"], "kind": "dynamic_literal"}
                for call in calls for target in call["resolved_targets"]
            )
            import_sites.extend(sites)
            eager[module] = {site["target"] for site in sites if site["context"] == "eager"}
            all_edges[module] = {site["target"] for site in sites}
            runtime_edges[module] = {site["target"] for site in sites if site["context"] != "type_checking"}
            if not SCOPE.search(relative):
                continue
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
    style_paths = sorted(path for path in (root / "frontend/styles").glob("*.css")
                         if path.name.startswith(("nutrition-", "industrial-", "stock")))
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
                literal_styles.append({"file": path.relative_to(root).as_posix(),
                                       "declaration": match[0].lstrip(";{ \n").strip()})
    # File inventory includes bank data and markup without claiming semantic acceptance.
    source_inventory = {}
    for folder in ("src/horticalc", "api", "frontend", "data", "recipes"):
        source_inventory[folder] = sorted(
            path.relative_to(root).as_posix() for path in (root / folder).rglob("*")
            if path.is_file() and path.suffix in {".py", ".js", ".html", ".css", ".svg", ".json", ".csv", ".yml", ".yaml"}
            and not any(part in {"node_modules", "__pycache__", ".venv", "dist", "vendor"} for part in path.parts)
        )

    def scoped_cycles(graph):
        return [
            group for group in components(graph)
            if any(SCOPE.search(node) or SCOPE.search(node.replace(".", "/")) for node in group)
        ]
    return {
        "scope": "Nutrition, stock preparation, industrial injection and related core/API/frontend",
        "inventory": {"python_modules": len(py_sources), "javascript_files": len(js_paths),
                      "scoped_python_modules": sum(bool(SCOPE.search(path.relative_to(root).as_posix())) for path in python_paths),
                      "scoped_javascript_files": sum(bool(SCOPE.search(path.relative_to(root).as_posix())) for path in js_paths),
                      "nutrition_industrial_stylesheets": len(style_paths)},
        "source_inventory": source_inventory,
        "domain_import_inventory": domain_import_inventory(root, py_sources, js_graph, import_sites),
        "central_nutrition_catalogue_coverage": nutrition_catalogue_coverage(root),
        "formula_bank_inventory": formula_bank_inventory(root),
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
            name: entries for name, entries in sorted(same_names.items())
            if len({item["file"] for item in entries}) > 1
        },
        "parallel_javascript_name_candidates": {
            name: entries for name, entries in sorted(js_names.items())
            if len({item["file"] for item in entries}) > 1
        },
        "unreferenced_private_python_candidates": private,
        "large_python_responsibility_candidates": large,
        "limitations": [
            "Static inventory only; no numerical, runtime, dynamic import, UI or equipment acceptance.",
            "Name overlap and identical bodies are review candidates, not proof of duplicate responsibility.",
            "Token counts include tests, comments and strings; reflection may hide real callers.",
            "JavaScript regex is approximate; confirm in source and with established lint/test entrypoints.",
            "CSS candidates and direct token counts cover dedicated nutrition/industrial/stock stylesheets only; inherited styles, local aliases, markup, SVG and computed styles require separate inspection.",
            "Bank data and markup inventory is path coverage only; it does not validate data schemas or rendered HTML/SVG.",
            "Catalogue key and placeholder parity do not prove translation correctness or coverage of dynamic UI keys.",
            "Relative Python module checks do not resolve imported member attributes; literal dynamic calls are candidates, computed calls remain unresolved.",
            "Import contexts are syntactic: deferred or conditional edges are not proof that a cycle executes; TYPE_CHECKING recognizes conventional guards, not arbitrary aliases.",
            "Domain seeds are overlapping entrypoint candidates, not an exhaustive responsibility inventory; direct imports do not capture data access, HTML events, reflection or runtime dispatch.",
            "No percentage or automatic deletion is derived from these counts.",
        ],
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=ROOT)
    parser.add_argument("--output", type=Path)
    args = parser.parse_args()
    result = json.dumps(collect(args.root.resolve()), ensure_ascii=False, indent=2)
    if args.output:
        args.output.write_text(result + "\n", encoding="utf-8")
    else:
        print(result)


if __name__ == "__main__":
    main()
