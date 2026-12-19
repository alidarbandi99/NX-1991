"""Build the existing UI, exact product source and local API into an offline web bundle."""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import shutil
import subprocess
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parents[1]
BUILTIN_PACKAGES = ("numpy", "scipy", "pyyaml", "micropip", "cryptography")


def copy_runtime(distribution, target):
    lock = json.loads((distribution / "pyodide-lock.json").read_text(encoding="utf-8"))
    packages = lock["packages"]
    needed = set()

    def add(name):
        key = name.lower().replace("_", "-")
        if key in needed:
            return
        needed.add(key)
        for dependency in packages[key].get("depends", []):
            add(dependency)

    for name in BUILTIN_PACKAGES:
        add(name)
    target.mkdir()
    for path in distribution.iterdir():
        if path.is_file() and path.suffix not in {".whl", ".gz", ".bz2", ".map", ".tar"}:
            shutil.copy2(path, target / path.name)
    for name in sorted(needed):
        filename = packages[name]["file_name"]
        shutil.copy2(distribution / filename, target / filename)


def archive_product(output):
    # Stable ZIP bytes for unchanged product files enable versioned cache reuse.
    def add_file(archive, path):
        info = ZipInfo(path.relative_to(ROOT).as_posix(), date_time=(1980, 1, 1, 0, 0, 0))
        info.create_system = 3
        info.external_attr = (path.stat().st_mode & 0xFFFF) << 16
        info.compress_type = ZIP_DEFLATED
        archive.writestr(info, path.read_bytes())

    with ZipFile(output, "w", ZIP_DEFLATED) as archive:
        for directory in ("src/horticalc", "api", "data", "recipes"):
            for path in sorted((ROOT / directory).rglob("*")):
                if path.is_file() and path.suffix in {".py", ".json", ".yml", ".csv"}:
                    add_file(archive, path)
        for name in ("frontend/index.html", "frontend/preferences.json", "LICENSE"):
            add_file(archive, ROOT / name)
        for path in sorted((ROOT / "licenses").glob("*")):
            if path.is_file():
                add_file(archive, path)


def build(distribution, wheelhouse, output):
    if output.exists():
        raise ValueError(f"Output directory already exists: {output}")
    shutil.copytree(ROOT / "frontend", output)
    copy_runtime(distribution, output / "pyodide")
    wheels = output / "wheels"
    wheels.mkdir()
    for path in sorted(wheelhouse.glob("*.whl")):
        shutil.copy2(path, wheels / path.name)
    wheel_names = sorted(path.name for path in wheels.iterdir())
    if not any(name.startswith("pydantic_core-") and "wasm32" in name for name in wheel_names):
        raise ValueError("Missing WebAssembly Pydantic core wheel")
    (output / "runtime-wheels.json").write_text(json.dumps(wheel_names), encoding="utf-8")
    archive_product(output / "product.zip")
    shutil.copy2(ROOT / "assets/horticalc.ico", output / "favicon.ico")
    shutil.copy2(ROOT / "assets/horticalc.svg", output / "horticalc.svg")
    for size in (192, 512):
        subprocess.run(
            [
                "rsvg-convert",
                "-w",
                str(size),
                "-h",
                str(size),
                "-o",
                str(output / f"icon-{size}.png"),
                str(output / "horticalc.svg"),
            ],
            check=True,
        )
    # Generate Android launcher resources from the approved pixel-geometry vectors.
    # Adaptive layers have a 108 dp canvas; legacy icons show the central 72 dp.
    launcher = ROOT / "assets/nutrilab-launcher.svg"
    subprocess.run(
        [
            "rsvg-convert",
            "-w",
            "432",
            "-h",
            "432",
            "-o",
            str(output / "android-launcher-foreground.png"),
            str(launcher),
        ],
        check=True,
    )
    # Render the separately sampled legacy vector at its native pixel size.
    # This preserves the approved pixel colors without a second resampling.
    legacy = ROOT / "assets/nutrilab-launcher-legacy.svg"
    subprocess.run(
        ["rsvg-convert", "-w", "192", "-h", "192", "-o", str(output / "android-launcher-legacy.png"), str(legacy)],
        check=True,
    )
    shutil.copy2(ROOT / "LICENSE", output / "LICENSE")
    html = output / "index.html"
    markup = html.read_text(encoding="utf-8")
    palette = (output / "styles/agrinest-palette.css").read_text(encoding="utf-8")
    background = re.search(r"--ag-background:\s*(#[0-9A-Fa-f]{6});", palette)
    if background is None:
        raise ValueError("Missing canonical Agrinest background token")
    theme_color = background.group(1)
    markup, count = re.subn(r'(<meta name="theme-color" content=")[^"]+(")', rf"\g<1>{theme_color}\g<2>", markup)
    if count != 1:
        raise ValueError("Expected one canonical theme-color meta tag")
    csp = (
        "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; "
        "img-src 'self' data: https://tile.openstreetmap.org https://mapproxy.terrascope.be https://titiler.terrascope.be; connect-src 'self' https://earth-search.aws.element84.com https://e84-earth-search-sentinel-data.s3.us-west-2.amazonaws.com https://planetarycomputer.microsoft.com https://sentinel2l2a01.blob.core.windows.net https://maps.isric.org https://titiler.terrascope.be https://api.explorer.eopf.copernicus.eu; worker-src 'self' blob:; object-src 'none'; base-uri 'none'"
    )
    markup = markup.replace(
        "<head>",
        '<head>\n    <meta name="horticalc-runtime" content="local" />\n'
        f'    <meta http-equiv="Content-Security-Policy" content="{csp}" />\n'
        '    <link rel="manifest" href="manifest.webmanifest" />\n'
        '    <link rel="apple-touch-icon" href="icon-192.png" />\n',
        1,
    )
    html.write_text(markup, encoding="utf-8")
    manifest = {
        "id": "./",
        "name": "Agrinest NutriLab",
        "short_name": "NutriLab",
        "start_url": "./",
        "scope": "./",
        "display": "standalone",
        "background_color": theme_color,
        "theme_color": theme_color,
        "icons": [{"src": f"icon-{size}.png", "sizes": f"{size}x{size}", "type": "image/png"} for size in (192, 512)],
    }
    (output / "manifest.webmanifest").write_text(json.dumps(manifest), encoding="utf-8")
    hashes = {
        path.relative_to(output).as_posix(): hashlib.sha256(path.read_bytes()).hexdigest()
        for path in sorted(output.rglob("*"))
        if path.is_file()
    }
    (output / "bundle-integrity.json").write_text(json.dumps(hashes, sort_keys=True), encoding="utf-8")
    names = [*hashes, "bundle-integrity.json"]
    sw = (ROOT / "src/horticalc/offline_service_worker.js").read_text(encoding="utf-8")
    version = {"assets": hashes, "worker": hashlib.sha256(sw.encode()).hexdigest()}
    cache = "horticalc-" + hashlib.sha256(json.dumps(version, sort_keys=True).encode()).hexdigest()[:20]
    (output / "offline-sw.js").write_text(
        f"const CACHE = {json.dumps(cache)};\nconst ASSETS = {json.dumps(names)};\n"
        f"const ASSET_HASHES = {json.dumps(hashes, sort_keys=True)};\n" + sw, encoding="utf-8"
    )
    size = sum(path.stat().st_size for path in output.rglob("*") if path.is_file())
    print("P0_WEB_BUNDLE", json.dumps({"cache": cache, "files": len(names), "bytes": size}))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--distribution", type=Path, required=True)
    parser.add_argument("--wheelhouse", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    build(args.distribution.resolve(), args.wheelhouse.resolve(), args.output.resolve())
