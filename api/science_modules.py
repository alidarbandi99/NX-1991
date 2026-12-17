"""Composition root for the independent scientific HTTP/WASM adapters."""

from importlib.util import find_spec

from fastapi import APIRouter

router = APIRouter()
if find_spec("api.soil_lab") is not None and find_spec("horticalc.soil") is not None:
    from api.soil_lab import router as soil_router

    router.include_router(soil_router)
if find_spec("api.water_lab") is not None and find_spec("horticalc.water_lab") is not None:
    from api.water_lab import router as water_router

    router.include_router(water_router)
if find_spec("api.climate") is not None:
    from api.climate import feature_router as climate_router

    router.include_router(climate_router)
