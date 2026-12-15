"""Verify the Android launcher resources against the approved pixel geometry."""

import hashlib
import re
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
NS = "{http://www.w3.org/2000/svg}"


def _pixel_digest(path, size):
    root = ET.parse(path).getroot()
    vector = root.find(f"{NS}svg")
    if vector is None:
        vector = root
    assert vector.get("viewBox") == f"0 0 {size} {size}"
    assert vector.get("shape-rendering") == "crispEdges"
    assert not list(root.iter(f"{NS}image"))
    pixels = bytearray(size * size * 3)
    coverage = bytearray(size * size)
    pattern = re.compile(r"M(\d+) (\d+)h(\d+)v1h-(\d+)z")
    for path in vector.findall(f"{NS}path"):
        rgb = bytes.fromhex(path.attrib["fill"][1:])
        geometry = path.attrib["d"]
        matches = list(pattern.finditer(geometry))
        assert "".join(match.group() for match in matches) == geometry
        for match in matches:
            x, y, width, reverse = map(int, match.groups())
            assert width == reverse and 0 <= y < size and 0 <= x < x + width <= size
            start = y * size + x
            end = start + width
            assert not any(coverage[start:end])
            coverage[start:end] = b"\x01" * width
            pixels[start * 3 : end * 3] = rgb * width
    assert all(coverage)
    return hashlib.sha256(pixels).hexdigest()


def test_approved_android_legacy_icon():
    digest = _pixel_digest(ROOT / "assets/nutrilab-launcher-legacy.svg", 192)
    assert digest == "074620bee3384ef27dda71c6ffda892f8a9e7e206b732192dbd42f93a314572b"


def test_approved_android_adaptive_icon():
    path = ROOT / "assets/nutrilab-launcher.svg"
    root = ET.parse(path).getroot()
    assert root.get("viewBox") == "0 0 108 108"
    vector = root.find(f"{NS}svg")
    assert vector is not None
    assert [vector.get(key) for key in ("x", "y", "width", "height")] == ["18", "18", "72", "72"]
    assert _pixel_digest(path, 288) == "69284293510eb5a2f66bb9722d2030e747deff7820ee3648a663a01a173dd124"


def test_android_launcher_name_in_both_locales():
    res = ROOT / "scripts/p0_mobile/android-res"
    for locale in ("values", "values-fa"):
        root = ET.parse(res / locale / "nutrilab_launcher.xml").getroot()
        assert root.findtext("string[@name='nutrilab_launcher_name']") == "Agrinest NutriLab"
