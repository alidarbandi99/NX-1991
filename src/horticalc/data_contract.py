"""Structural validation of versioned numeric documents; no domain vocabulary."""
from __future__ import annotations

import math
import re


def read_numeric_document(document: object, *, schema: str, field: str) -> dict[str, int | float]:
    if not isinstance(document, dict) or set(document) != {"schema", field} or document["schema"] != schema:
        raise ValueError("Invalid data contract")
    values = document[field]
    if not isinstance(values, dict) or not values:
        raise ValueError("Invalid numeric document")
    for key, value in values.items():
        if not isinstance(key, str) or not re.fullmatch(r"[A-Za-z][A-Za-z0-9_]*", key):
            raise ValueError("Invalid numeric key")
        if type(value) not in (int, float) or not math.isfinite(value):
            raise ValueError("Invalid numeric value")
    return dict(values)
