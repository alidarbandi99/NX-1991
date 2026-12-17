from __future__ import annotations

import os
import sys
import tempfile
from pathlib import Path

PORTABLE_WRITE_ERROR = "Extract to a writable folder (e.g. Desktop/Downloads). Do not run from Program Files."

def repo_root() -> Path:
    # this file lives in .../src/horticalc/paths.py
    return Path(__file__).resolve().parents[2]


REQUIRED_APP_ASSETS = (
    Path("frontend/index.html"),
    Path("frontend/preferences.json"),
)


def _has_app_assets(root: Path) -> bool:
    return all((root / asset).exists() for asset in REQUIRED_APP_ASSETS)


def _first_app_root_with_assets(candidates: tuple[Path, ...]) -> Path | None:
    for candidate in candidates:
        root = candidate.resolve()
        if _has_app_assets(root):
            return root
    return None


def app_root() -> Path:
    if getattr(sys, "frozen", False):
        return Path(sys.executable).resolve().parent
    return _first_app_root_with_assets((repo_root(), Path(sys.prefix), Path(sys.exec_prefix))) or repo_root()


def user_dir(root: Path | None = None) -> Path:
    base = root or app_root()
    return base / "user"


def logs_dir(root: Path | None = None) -> Path:
    base = root or app_root()
    return base / "logs"


def shipped_data_dir(root: Path | None = None) -> Path:
    base = root or app_root()
    return base / "data"


def user_preferences_path(root: Path | None = None) -> Path:
    return user_dir(root) / "preferences.json"


def _ensure_writable_dir(path: Path) -> None:
    path.mkdir(parents=True, exist_ok=True)
    descriptor, name = tempfile.mkstemp(prefix=".write_test_", dir=path)
    try:
        os.write(descriptor, b"ok")
    finally:
        os.close(descriptor)
        Path(name).unlink(missing_ok=True)


def ensure_runtime_dirs(root: Path | None = None) -> None:
    base = root or app_root()
    logs = logs_dir(base)
    user = user_dir(base)
    try:
        _ensure_writable_dir(logs)
        _ensure_writable_dir(user)
    except OSError as exc:
        raise RuntimeError(PORTABLE_WRITE_ERROR) from exc
