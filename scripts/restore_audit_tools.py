"""Restore pinned development-only audit tools; never imported by the product."""

from __future__ import annotations

import argparse
import hashlib
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
REVISION = "0584769d90754507452cb38f2529564f97ff78ab"
FILES = {
    "scripts/architecture-manager/README-FA.md": "c3275be3c68ebae921fd07f97b1e95c761bf7c3c",
    "scripts/architecture-manager/README.md": "9e644d05413c0148533c66aeab45f1217263892a",
    "scripts/architecture-manager/manager.py": "559b1f4bd2a544386478debea2a08b8437c1c073",
    "scripts/architecture-manager/ownership.json": "0129d4ab043db748633d2bd14627081da3b2296e",
    "scripts/architecture-manager/parse_frontend.cjs": "886a10bff9f890b56b0c0caeddb805e4424f5259",
    "scripts/architecture-manager/repair_tokens.cjs": "777b427861a5af9afd3f5e4161fe6d4761f9b01e",
    "scripts/architecture-manager/run_auto.py": "ff1bc0b6483817b3a79c5a2d7759d109219bcc3e",
    "scripts/architecture-manager/selftest.py": "b2969adf7557c7dc1fa87b0353535d41cd9759cc",
    "scripts/audit_nutrition_architecture.py": "d3afc813316af7463c4adca894895396e72c9aa7",
    "scripts/climate_translation_reviews.json": "d80c5b1ad67fcefbeadb8e6f7917c9036585cea7",
    "scripts/nutrition_source_reviews.json": "93d58c40aecb0c151c60f6e164d284eab9d17a6a",
    "scripts/ui-coverage-audit/README.md": "1e75a47e563ef6fe50896b5448f4102ac2b9a488",
    "scripts/ui-coverage-audit/audit.py": "a500859a686d69385cdbf6563128fa34c6b28147",
    "scripts/ui-coverage-audit/merge_browser_evidence.py": "e171cfc61aa89dd9a46002a641f2711deb542d15",
    "scripts/ui-coverage-audit/observe-browser.cjs": "95892b300e1d5afba71cdcf38e20ffbe30ff9ab3",
}


def blob_id(data: bytes) -> str:
    return hashlib.sha1(f"blob {len(data)}\0".encode() + data, usedforsecurity=False).hexdigest()


def git(*args: str) -> bytes:
    return subprocess.check_output(["git", "-C", str(ROOT), *args])


def restore(source: Path | None = None) -> None:
    missing = []
    for name, digest in FILES.items():
        path = ROOT / name
        if not path.exists():
            missing.append(name)
        elif blob_id(path.read_bytes()) != digest:
            raise RuntimeError(f"Local audit tool differs from pinned revision: {name}; back up or remove it first")
    if not missing:
        return

    if source is None:
        try:
            git("cat-file", "-e", REVISION + "^{commit}")
        except (OSError, subprocess.CalledProcessError):
            try:
                git("fetch", "--no-tags", "--depth=1", "origin", REVISION)
            except (OSError, subprocess.CalledProcessError) as exc:
                raise RuntimeError(
                    "Audit tools are development-only. Download the development-tools branch at the pinned "
                    "revision and run python scripts/restore_audit_tools.py --source <extracted-directory>."
                ) from exc
    payloads = {}
    for name in missing:
        data = (source / name).read_bytes() if source is not None else git("show", f"{REVISION}:{name}")
        if blob_id(data) != FILES[name]:
            raise RuntimeError(f"Audit tool checksum mismatch: {name}")
        payloads[name] = data
    for name, data in payloads.items():
        path = ROOT / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path)
    restore(parser.parse_args().source)


if __name__ == "__main__":
    main()
