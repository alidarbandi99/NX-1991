from __future__ import annotations

import json
import os
import shutil
import socket
import subprocess
import time
from pathlib import Path
from urllib.request import urlopen

import pytest

ROOT = Path(__file__).resolve().parents[1]
SESSION_TOKEN = "t" * 43


def _free_port() -> int:
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


def _wait_for_server(url: str) -> None:
    deadline = time.monotonic() + 10
    while time.monotonic() < deadline:
        try:
            with urlopen(f"{url}/health", timeout=1) as response:
                if response.status == 200:
                    return
        except OSError:
            time.sleep(0.1)
    raise AssertionError("Timed out waiting for the frontend test server")


@pytest.mark.skipif(shutil.which("node") is None, reason="Node.js is required")
@pytest.mark.parametrize(
    "smoke_script,legacy",
    [
        ("frontend_smoke.cjs", True),
        ("module_surfaces_smoke.cjs", False),
        ("state_smoke.cjs", True),
        ("greenhouse_catalogue_smoke.cjs", False),
        ("science_workspace_smoke.cjs", False),
        ("climate_detail_smoke.cjs", False),
        ("nutrition_detail_smoke.cjs", False),
        ("nutrition_manual_e2e_smoke.cjs", False),
        ("nutrition_farmer_journeys.cjs", False),
        ("soil_detail_smoke.cjs", False),
        ("tissue_workspace_smoke.cjs", False),
        ("manual_acid_smoke.cjs", False),
        ("step07_lab_smoke.cjs", False),
        ("browser_catalogue_migration_smoke.cjs", False),
    ],
)
def test_frontend_workflows_execute_without_browser_errors(
    isolated_app_root: Path, smoke_script: str, legacy: bool, request: pytest.FixtureRequest
) -> None:
    if legacy:
        request.getfixturevalue("legacy_catalogue")
    assert (ROOT / "node_modules" / "playwright").exists() or os.environ.get("NODE_PATH"), (
        "Run npm ci to install the Playwright browser test dependency"
    )

    port = _free_port()
    shutil.copytree(ROOT / "frontend", isolated_app_root / "frontend", dirs_exist_ok=True)
    url = f"http://127.0.0.1:{port}"
    server_environment = {
        **os.environ,
        "HORTICALC_TEST_DISABLE_SOLVER_HISTORY": "0"
        if smoke_script in {"nutrition_detail_smoke.cjs", "nutrition_farmer_journeys.cjs"}
        else "1",
        "HORTICALC_SESSION_TOKEN": SESSION_TOKEN,
    }
    server_log_path = isolated_app_root.parent / f"{smoke_script}.server.log"
    server_log = server_log_path.open("w", encoding="utf-8")
    server = subprocess.Popen(
        [
            os.fspath(Path(os.sys.executable)),
            "-c",
            "import sys; from pathlib import Path; from horticalc import paths; "
            "paths.app_root = lambda: Path(sys.argv[1]); import uvicorn; "
            "uvicorn.run('api.app:app', host='127.0.0.1', port=int(sys.argv[2]))",
            str(isolated_app_root),
            str(port),
        ],
        cwd=ROOT,
        env=server_environment,
        stdout=server_log,
        stderr=subprocess.STDOUT,
    )
    wired_recipe = isolated_app_root.parent / "browser-wired-recipe.json"
    try:
        _wait_for_server(url)
        environment = {**os.environ, "HORTICALC_TEST_URL": f"{url}/?session={SESSION_TOKEN}"}
        if smoke_script == "step07_lab_smoke.cjs":
            from tests.test_agrinest_yara_soil import PROFILE, WATER

            environment["HORTICALC_TEST_WIRED_RECIPE"] = str(wired_recipe)
            environment["HORTICALC_TEST_LAB"] = json.dumps(
                {"water": {**WATER, "NH4": "Trace", "Mn": "<0.01"}, "profile": PROFILE}
            )
        if smoke_script == "nutrition_farmer_journeys.cjs":
            from tests.test_nutrition_journey_cases import farmer_journeys

            cases = farmer_journeys()
            shard = os.environ.get("HORTICALC_FARMER_JOURNEY_SHARD")
            if shard is None:
                cases = cases[:1]
            else:
                index = int(shard)
                assert 0 <= index < 20
                cases = cases[index::20]
                assert len(cases) == 10
            environment["HORTICALC_FARMER_JOURNEYS"] = json.dumps(cases, ensure_ascii=False)
        # The full UI smoke covers multiple workspaces and cold mobile sessions.
        # Keep a finite outer watchdog while allowing slower CI runners to finish.
        timeout = (
            240
            if smoke_script.endswith("_detail_smoke.cjs")
            or smoke_script in {"frontend_smoke.cjs", "nutrition_manual_e2e_smoke.cjs"}
            else 120
        )
        if smoke_script == "nutrition_farmer_journeys.cjs":
            timeout = 2100
        result = subprocess.run(
            ["node", os.fspath(ROOT / "scripts" / smoke_script)],
            cwd=ROOT,
            env=environment,
            check=False,
            timeout=timeout,
        )
        assert result.returncode == 0
    except BaseException:
        server_log.flush()
        print("Browser server process status:", server.poll())
        print(server_log_path.read_text(encoding="utf-8", errors="replace")[-20000:])
        raise
    finally:
        server.terminate()
        try:
            server.wait(timeout=5)
        finally:
            server_log.close()

    if smoke_script == "step07_lab_smoke.cjs":
        from tests.test_wired_plc_simulation import assert_browser_recipe_reaches_virtual_plc

        assert_browser_recipe_reaches_virtual_plc(
            request.getfixturevalue("api_client"),
            wired_recipe.parent,
            json.loads(wired_recipe.read_text(encoding="utf-8")),
        )
