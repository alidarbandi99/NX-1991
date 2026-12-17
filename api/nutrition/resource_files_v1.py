"""File persistence helpers for nutrition-owned YAML profiles and recipes."""

from __future__ import annotations

import logging
from pathlib import Path
from typing import Any, Callable, List

import yaml
from fastapi import HTTPException

from horticalc.nutrition.data_io import MAX_YAML_BYTES, safe_load_yaml

logger = logging.getLogger(__name__)


def safe_filename(name: str) -> str:
    return "".join(ch if ch.isalnum() or ch in ("-", "_") else "_" for ch in name).strip("_")


def yaml_filename(name: str) -> str:
    stem = name[:-4] if name.endswith(".yml") else name
    return f"{safe_filename(stem)}.yml"


def required_name(value: str, detail: str) -> str:
    name = value.strip()
    if not name:
        raise HTTPException(status_code=400, detail=detail)
    return name


def saved_yaml_path(directory: Path, name: str, empty_name_detail: str) -> Path:
    safe_name = safe_filename(name)
    if not safe_name:
        raise HTTPException(status_code=400, detail=empty_name_detail)
    directory.mkdir(parents=True, exist_ok=True)
    return directory / f"{safe_name}.yml"


def check_saved_name(path: Path, name: str) -> None:
    """Preserve existing records, including collisions on case-insensitive hosts."""
    for existing in path.parent.glob("*.yml"):
        if existing.name.casefold() != path.name.casefold():
            continue
        try:
            if existing.is_symlink() or existing.stat().st_size > MAX_YAML_BYTES:
                raise ValueError("Unsafe or oversized saved record")
            with existing.open(encoding="utf-8") as stream:
                data = safe_load_yaml(stream)
            if not isinstance(data, dict):
                raise ValueError("Expected a saved mapping")
            existing_name = data.get("name") or existing.stem
        except (OSError, ValueError, yaml.YAMLError) as exc:
            raise HTTPException(status_code=409, detail="Existing saved record cannot be verified") from exc
        if existing.name != path.name or existing_name != name:
            raise HTTPException(status_code=409, detail="A different saved name maps to the same filename")


def named_yaml_entries(
    directories: Path | tuple[Path, ...],
    loader: Callable[[Path], dict],
    skip: Callable[[Path], bool] | None = None,
    deletable_directory: Path | None = None,
) -> List[dict]:
    resource_dirs = (directories,) if isinstance(directories, Path) else directories
    deletable_root = deletable_directory.resolve() if deletable_directory is not None else None
    resources: dict[str, Path] = {}
    for directory in resource_dirs:
        if directory.exists():
            resources.update({path.name: path for path in directory.glob("*.yml")})
    entries = []
    for path in sorted(resources.values(), key=lambda resource: resource.name.casefold()):
        if skip and skip(path):
            continue
        try:
            data = loader(path)
        except (AttributeError, OSError, TypeError, ValueError, yaml.YAMLError) as exc:
            logger.warning("Skipping invalid YAML resource %s: %s", path, exc)
            continue
        entry: dict[str, Any] = {
            "name": data.get("name") or path.stem,
            "filename": path.name,
        }
        if deletable_root is not None:
            entry["deletable"] = path.parent.resolve() == deletable_root
        entries.append(entry)
    return entries


def delete_user_yaml_resource(directory: Path, name: str, not_found_detail: str) -> dict[str, str]:
    resource_path = directory / yaml_filename(name)
    try:
        resource_path.unlink()
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=not_found_detail) from exc
    except OSError as exc:
        logger.exception("Unable to delete user YAML resource %s", resource_path)
        raise HTTPException(status_code=500, detail="Unable to delete saved profile") from exc
    return {"status": "ok", "filename": resource_path.name}
