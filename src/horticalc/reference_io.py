"""Bounded reference reader shared by laboratory and formulation consumers."""

from __future__ import annotations

import math
from pathlib import Path
from typing import Any, Callable, Dict

import yaml

from . import paths
from .validation import finite_float as _finite_float
from .validation import positive_float as _positive_float

MAX_YAML_BYTES = 1_048_576


MAX_YAML_DEPTH = 64


MAX_YAML_NODES = 10_000


class BoundedSafeLoader(yaml.SafeLoader):
    def __init__(self, stream: Any) -> None:
        super().__init__(stream)
        self._depth = 0
        self._nodes = 0

    def compose_node(self, parent: Any, index: Any) -> yaml.Node:
        if self.check_event(yaml.AliasEvent):
            raise yaml.YAMLError("YAML aliases are not supported")
        self._depth += 1
        self._nodes += 1
        try:
            if self._depth > MAX_YAML_DEPTH:
                raise yaml.YAMLError("YAML nesting is too deep")
            if self._nodes > MAX_YAML_NODES:
                raise yaml.YAMLError("YAML document is too large")
            return super().compose_node(parent, index)
        finally:
            self._depth -= 1


def safe_load_yaml(stream: Any) -> Any:
    loader = BoundedSafeLoader(stream)
    try:
        return loader.get_single_data()
    finally:
        loader.dispose()


def _require_finite_numbers(value: Any, location: str, *, _depth: int = 0, _nodes: list[int] | None = None) -> None:
    if _depth > MAX_YAML_DEPTH:
        raise ValueError(f"{location} is nested too deeply")
    if _nodes is None:
        _nodes = [0]
    _nodes[0] += 1
    if _nodes[0] > MAX_YAML_NODES:
        raise ValueError(f"{location} contains too many values")
    if isinstance(value, float) and not math.isfinite(value):
        raise ValueError(f"{location} must contain only finite numbers")
    if isinstance(value, dict):
        for key, item in value.items():
            _require_finite_numbers(item, f"{location}.{key}", _depth=_depth + 1, _nodes=_nodes)
    elif isinstance(value, (list, tuple)):
        for index, item in enumerate(value):
            _require_finite_numbers(item, f"{location}[{index}]", _depth=_depth + 1, _nodes=_nodes)


def _load_yaml(path: Path) -> dict:
    if path.stat().st_size > MAX_YAML_BYTES:
        raise ValueError(f"{path} exceeds the {MAX_YAML_BYTES}-byte YAML limit")
    with path.open("r", encoding="utf-8") as f:
        payload = safe_load_yaml(f)
    if payload is None:
        return {}
    if not isinstance(payload, dict):
        raise ValueError(f"{path} must contain a YAML mapping")
    _require_finite_numbers(payload, str(path))
    return payload


def _float_mapping(
    data: dict,
    location: str,
    validate_value: Callable[[Any, str], float] = _finite_float,
) -> Dict[str, float]:
    if not isinstance(data, dict):
        raise ValueError(f"{location} must be a mapping")
    return {str(key): validate_value(value, f"{location}.{key}") for key, value in data.items()}


def load_molar_masses(path: Path | None = None) -> Dict[str, float]:
    if path is None:
        path = paths.app_root() / "data" / "molar_masses.yml"
    data = _load_yaml(path)
    return _float_mapping(data, f"{path}: molar masses", _positive_float)
