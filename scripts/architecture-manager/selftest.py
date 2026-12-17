import hashlib
import json
import subprocess
import sys
import tempfile
from pathlib import Path

HOME = Path(__file__).resolve().parent


def run(*args, expected=0):
    p = subprocess.run([sys.executable, str(HOME / "manager.py"), *map(str, args)], capture_output=True, text=True)
    assert p.returncode == expected, (p.returncode, p.stdout, p.stderr)


def put(root, p, s):
    f = root / p
    f.parent.mkdir(parents=True, exist_ok=True)
    f.write_text(s, encoding="utf-8")


with tempfile.TemporaryDirectory() as td:
    t = Path(td)
    src = t / "original"
    src.mkdir()
    put(
        src,
        "frontend/app/climate_probe.js",
        '// فارسی\nimport { fmt } from "./formatting.js";\nexport const demo=()=>fmt(2);\n',
    )
    put(src, "frontend/app/formatting.js", "export const fmt=x=>String(x);\n")
    put(
        src,
        "frontend/app/nutrition_demo.js",
        '// فارسی\nimport { demo } from "./climate_probe.js";\nexport const sample=()=>demo();\n',
    )
    put(src, "frontend/styles/agrinest-palette.css", ":root { --ag-type-size-12px: 12px; }\n")
    put(src, "frontend/styles/soil-mobile.css", ".soil { font-size:12px; }\n")
    put(
        src,
        "frontend/index.html",
        '<link rel="stylesheet" href="styles/agrinest-palette.css"><link rel="stylesheet" href="styles/soil-mobile.css">',
    )
    before = t / "before.json"
    run("audit", src, "--report", before)
    h = hashlib.sha256((src / "frontend/app/climate_probe.js").read_bytes()).hexdigest()
    m = t / "moves.json"
    m.write_text(
        json.dumps(
            [
                {
                    "source": "frontend/app/climate_probe.js",
                    "destination": "frontend/app/climate/climate_probe.js",
                    "sha256": h,
                }
            ]
        )
    )
    out = t / "repaired"
    after = t / "after.json"
    # A nutrition consumer must block relocation into a private climate path.
    denied = t / "denied.json"
    run("repair", src, "--output", t / "invalid", "--report", denied, "--moves", m, "--auto-tokens", expected=2)
    rollback = json.loads(denied.read_text())["repair"]
    assert rollback["status"] == "ROLLED_BACK"
    assert any(error[0] == "private-path-import" for error in rollback["new_errors"])
    assert not (t / "invalid").exists()
    # Exercise the successful rewrite with a real same-domain consumer.
    probe = src / "frontend/app/nutrition_demo.js"
    put(src, "frontend/app/climate/demo.js", probe.read_text().replace("./climate_probe.js", "../climate_probe.js"))
    probe.unlink()
    run("audit", src, "--report", before)
    run("repair", src, "--output", out, "--report", after, "--moves", m, "--auto-tokens")
    r = json.loads(after.read_text())
    assert r["repair"]["status"] == "COPIED_AND_STATICALLY_CHECKED"
    assert r["repair"]["moves"]
    assert r["repair"]["protected_unchanged"]
    assert '"../formatting.js"' in (out / "frontend/app/climate/climate_probe.js").read_text()
    assert '"./climate_probe.js"' in (out / "frontend/app/climate/demo.js").read_text()
    assert "var(--ag-type-size-12px, 12px)" in (out / "frontend/styles/soil-mobile.css").read_text()
    assert (src / "frontend/app/climate_probe.js").exists()
    assert not (src / "frontend/app/climate/climate_probe.js").exists()
    assert "font-size:12px" in (src / "frontend/styles/soil-mobile.css").read_text()
    run("verify", src, "--report", t / "verify.json", "--baseline", before)
    put(src, "frontend/index.html", '<script src="app/climate_probe.js"></script>')
    out2 = t / "blocked"
    run("repair", src, "--output", out2, "--report", t / "blocked.json", "--moves", m)
    assert not json.loads((t / "blocked.json").read_text())["repair"]["moves"]
    assert (out2 / "frontend/app/climate_probe.js").exists()
    run("guard", src, "--report", t / "guard.json", "--baseline", before, expected=2)
with tempfile.TemporaryDirectory() as td:
    t = Path(td)
    src = t / "original"
    src.mkdir()
    put(src, "frontend/styles/agrinest-palette.css", ":root { --ag-type-size-12px: 12px; --ag-type-size-13px: 13px; }")
    put(src, "frontend/styles/soil-mobile.css", ".soil { font-size:12px; } .other {font-size:13px;}")
    put(
        src,
        "frontend/index.html",
        '<link rel="stylesheet" href="styles/agrinest-palette.css"><link rel="stylesheet" href="styles/soil-mobile.css"><svg font-size="var(--ag-type-size-12px)"></svg><div style="--ag-type-size-13px:14px"></div>',
    )
    out = t / "auto"
    p = subprocess.run([sys.executable, str(HOME / "run_auto.py"), str(src), str(out)], capture_output=True, text=True)
    assert p.returncode == 0, (p.stdout, p.stderr)
    r = json.loads((t / "auto-report.json").read_text())
    assert len(r["automation"]["passes"]) == 2
    assert r["automation"]["stop"] == "fixed_point_with_review"
    css = (out / "frontend/styles/soil-mobile.css").read_text()
    assert "var(--ag-type-size-12px, 12px)" in css and "font-size:13px" in css
    assert "font-size:12px" in (src / "frontend/styles/soil-mobile.css").read_text()
with tempfile.TemporaryDirectory() as td:
    t = Path(td)
    src = t / "original"
    src.mkdir()
    put(
        src,
        "src/horticalc/core.py",
        "from typing import TYPE_CHECKING as TC\nif TC:\n    from .solver import X\nelse:\n    from .chemistry import Y\n",
    )
    put(src, "src/horticalc/solver.py", "from .core import M")
    put(src, "src/horticalc/chemistry.py", "from .core import M")
    run("audit", src, "--report", t / "report.json")
    report = json.loads((t / "report.json").read_text())
    assert len(report["metrics"]["type_only"]) == 1
    assert report["cycles"] == [["src/horticalc/chemistry.py", "src/horticalc/core.py"]]
    assert report["metrics"]["physical_locations"]["src/horticalc/core.py"] == "shared-parent"
with tempfile.TemporaryDirectory() as td:
    t = Path(td)
    src = t / "original"
    src.mkdir()
    put(src, "src/horticalc/nutrition/public_v1.py", "class NutritionRecipeV1: pass\n_secret = 1\n")
    put(src, "src/horticalc/industrial/consumer.py", "from ..nutrition.public_v1 import _secret\n")
    run("audit", src, "--report", t / "report.json")
    report = json.loads((t / "report.json").read_text())
    assert any(row["kind"] == "private-symbol-import" and row["evidence"] == ["_secret"] for row in report["issues"])
print(
    "PASS: relocation, Unicode import offsets, token repair, protected consumer rejection, input preservation, verify, guard, static markup reads, inline overrides and fixed point"
)
