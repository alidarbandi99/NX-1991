"""Retired mixed preparation route. Historical imports resolve to nutrition only."""

from api.nutrition.preparation_v1 import (
    create_preparation_router as create_preparation_router,
    plan_preparation_v1 as plan_preparation_v1,
)
