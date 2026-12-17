"""Run the test suite with the repository virtual environment."""

from __future__ import annotations

import argparse
import ast
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[1]
VENV_PYTHON = REPO_ROOT / ".venv" / ("Scripts/python.exe" if os.name == "nt" else "bin/python")


def run(command: list[str]) -> None:
    subprocess.run(command, cwd=REPO_ROOT, check=True)


def parse_args(argv: list[str]) -> tuple[argparse.Namespace, list[str]]:
    parser = argparse.ArgumentParser(add_help=False)
    parser.add_argument("--pytest-only", action="store_true")
    html = parser.add_mutually_exclusive_group()
    html.add_argument("--compose-html", action="store_true")
    html.add_argument("--check-html", action="store_true")
    html.add_argument("--check-ownership", action="store_true")
    return parser.parse_known_args(argv)


def compose_index(*, write: bool = False) -> None:
    """Compose static HTML from the shared shell and owner source fragments."""
    frontend = REPO_ROOT / "frontend"
    include = re.compile(r"^<!-- agrinest:include (app/(?:graphics\.html|[a-z]+/[a-z0-9-]+\.html)) -->\n", re.MULTILINE)
    seen: set[str] = set()

    def expand(content: str) -> str:
        def fragment(match: re.Match[str]) -> str:
            relative = match.group(1)
            if relative in seen:
                raise ValueError(f"Duplicate or recursive HTML fragment: {relative}")
            seen.add(relative)
            return expand((frontend / relative).read_text(encoding="utf-8"))

        return include.sub(fragment, content)

    expected = expand((frontend / "app/shell.html").read_text(encoding="utf-8"))
    target = frontend / "index.html"
    if write:
        target.write_text(expected, encoding="utf-8", newline="\n")
    elif target.read_text(encoding="utf-8") != expected:
        raise RuntimeError("Generated index.html is stale; run python scripts/test.py --compose-html")


def source_hygiene_violations(tracked: list[str]) -> list[str]:
    """Classify tracked development debris without excluding functional reports or fixtures."""
    allowed_docs = {"README.md", "AGENTS.md", "SECURITY.md"}
    allowed_tools = {"scripts/test.py", "scripts/restore_audit_tools.py"}
    forbidden_roots = {"docs", "reports", "logs", ".reports-checkout", ".audit-tools-checkout"}
    forbidden_dirs = {
        "_docs_backup",
        "_repomix",
        "handoffs",
        "audit-output",
        "audit-exports",
        "evidence-exports",
        "progress-reports",
        "development-reports",
        "temporary-inventories",
        "debug-output",
    }
    forbidden_suffixes = {
        ".md",
        ".markdown",
        ".rst",
        ".adoc",
        ".log",
        ".tmp",
        ".bak",
        ".old",
        ".orig",
        ".rej",
        ".swp",
        ".swo",
        ".pyc",
        ".pyo",
    }
    artifact = re.compile(
        r"^(?:ai[-_]handoff|development[-_]handoff|audit[-_](?:report|output|export|inventory)|"
        r"progress[-_]report|development[-_]report|evidence[-_]export|temporary[-_]inventory|"
        r"debug[-_]output|source[-_]review|implementation[-_]plan|architecture[-_]evidence)(?:[-_.]|$)"
    )
    forbidden = []
    for name in tracked:
        if not name or name in allowed_docs:
            continue
        parts = name.casefold().split("/")
        if (
            parts[0] in forbidden_roots
            or Path(parts[-1]).suffix in forbidden_suffixes
            or any(part in forbidden_dirs or artifact.match(part) for part in parts)
            or (parts[0] == "scripts" and name not in allowed_tools)
        ):
            forbidden.append(name)
    return sorted(forbidden)


def check_source_hygiene() -> None:
    """Reject tracked development documentation, temporary artifacts and independent tools."""
    if not (REPO_ROOT / ".git").exists():
        return
    tracked = subprocess.check_output(["git", "ls-files", "-z"], cwd=REPO_ROOT).decode("utf-8").split("\0")
    forbidden = source_hygiene_violations(tracked)
    if forbidden:
        raise RuntimeError("Development material tracked in product source:\n" + "\n".join(forbidden))


def check_ownership_boundaries() -> None:
    """Reject reintroduction of known specialist selectors and central HTTP routes."""
    frontend = REPO_ROOT / "frontend"
    specialist = re.compile(
        r"#(?:solver|fertilizer|calculator|waterLab|waterValuesTable|roWaterValuesTable|"
        r"soilTestDialog|soilBankPage|plantTissueDialog|tissueBankPage|climate|nutrition|"
        r"stockSolutionPanel|industrialOverview|landAssessmentDialog|mobileAtlas|homeDashboard|"
        r"mobileModules|mobileSettings|settingsActionDialog|dashboardMenu|dashboardFieldLog)"
        r"|\.(?:solver-|nutrient-grid|rail-history|water-control|water-flow|nutrition-|"
        r"climate-|cl-preset|wl-hero|stock-form|land-panel)"
    )
    findings: list[str] = []
    for path in sorted((frontend / "styles").glob("*.css")):
        source = re.sub(r"/\*[\s\S]*?\*/", "", path.read_text(encoding="utf-8"))
        for match in re.finditer(r"([^{}]+)\{", source):
            selector = match.group(1).strip()
            if not selector.startswith("@") and specialist.search(selector):
                findings.append(f"{path.relative_to(REPO_ROOT)}: {selector}")

    general_routes = {
        ("get", "/health"),
        ("post", "/_launcher/activate"),
        ("get", "/schema/units"),
    }
    tree = ast.parse((REPO_ROOT / "api/app.py").read_text(encoding="utf-8"))
    for node in ast.walk(tree):
        if not isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
            continue
        for decorator in node.decorator_list:
            if not isinstance(decorator, ast.Call) or not isinstance(decorator.func, ast.Attribute):
                continue
            func = decorator.func
            if not isinstance(func.value, ast.Name) or func.value.id != "app":
                continue
            if func.attr not in {"get", "post", "put", "delete", "patch", "api_route", "websocket", "head", "options"}:
                continue
            arg = decorator.args[0] if decorator.args else None
            route = arg.value if isinstance(arg, ast.Constant) else None
            if (func.attr, route) not in general_routes:
                findings.append(f"api/app.py:{node.lineno}: specialist route {func.attr} {route}")
    if findings:
        raise RuntimeError("Architecture ownership violations:\n" + "\n".join(findings))


def ensure_python_dependencies(*, needs_ruff: bool) -> None:
    if not VENV_PYTHON.exists():
        print(f"[Horticalc] Creating virtual environment at {VENV_PYTHON.parent.parent}")
        run([sys.executable, "-m", "venv", str(VENV_PYTHON.parent.parent)])

    required_modules = ["httpx2", "pytest", "webview"]
    if sys.platform in {"win32", "linux"}:
        required_modules.append("serial")
    if needs_ruff:
        required_modules.append("ruff")
    dependency_check = subprocess.run(
        [str(VENV_PYTHON), "-c", "; ".join(f"import {module}" for module in required_modules)],
        cwd=REPO_ROOT,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
        check=False,
    )
    if dependency_check.returncode != 0:
        print("[Horticalc] Installing development dependencies into .venv")
        run([str(VENV_PYTHON), "-m", "pip", "install", "-e", ".[dev]"])


def ensure_frontend_dependencies() -> str:
    npm = shutil.which("npm")
    if not npm:
        print("[Horticalc] Node.js/npm is required for frontend tests and linting")
        raise RuntimeError("Node.js/npm is unavailable")
    required_node_packages = ("eslint", "playwright", "stylelint")
    if any(not (REPO_ROOT / "node_modules" / package / "package.json").exists() for package in required_node_packages):
        print("[Horticalc] Installing frontend test dependencies")
        run([npm, "ci", "--ignore-scripts", "--no-audit", "--no-fund"])
    return npm


def run_python_checks() -> None:
    run([str(VENV_PYTHON), "-m", "ruff", "format", "--check", "api", "scripts", "src", "tests"])
    run([str(VENV_PYTHON), "-m", "ruff", "check", "api", "scripts", "src", "tests"])


def run_frontend_checks(npm: str) -> None:
    run([npm, "run", "lint"])
    run([npm, "run", "test:unit"])


def main(argv: list[str] | None = None) -> int:
    runner_args, pytest_args = parse_args(sys.argv[1:] if argv is None else argv)
    compose_index(write=runner_args.compose_html)
    if runner_args.compose_html or runner_args.check_html:
        return 0
    check_source_hygiene()
    check_ownership_boundaries()
    if runner_args.check_ownership:
        return 0
    run_checks = not runner_args.pytest_only
    run_frontend = run_checks

    # All test entrypoints use the pinned, development-only tool inventory.
    run([sys.executable, "scripts/restore_audit_tools.py", "--documents"])

    ensure_python_dependencies(needs_ruff=run_checks)
    npm: str | None = None
    if run_frontend:
        try:
            npm = ensure_frontend_dependencies()
        except RuntimeError:
            return 1

    if run_checks:
        run_python_checks()
    if npm is not None:
        run_frontend_checks(npm)

    pytest_args = pytest_args or ["-q"]
    return subprocess.run(
        [str(VENV_PYTHON), "-m", "pytest", *pytest_args],
        cwd=REPO_ROOT,
        check=False,
    ).returncode


if __name__ == "__main__":
    raise SystemExit(main())
