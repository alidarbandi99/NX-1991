"""Shared request envelope for independent scientific HTTP adapters."""

from typing import Any

from pydantic import BaseModel, ConfigDict


class SciencePayload(BaseModel):
    model_config = ConfigDict(extra="forbid")
    data: dict[str, Any]
