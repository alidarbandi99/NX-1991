"""Shared omission semantics for optional HTTP response fields."""

from typing import Any

from pydantic import Field


def omit_absent_result() -> Any:
    return Field(default=None, exclude_if=lambda value: value is None)
