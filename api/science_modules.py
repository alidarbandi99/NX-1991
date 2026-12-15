"""Composition root for the independent scientific HTTP/WASM adapters."""

from fastapi import APIRouter

from api.climate import feature_router as climate_router
from api.soil_lab import router as soil_router
from api.water_lab import router as water_router

router = APIRouter()
router.include_router(soil_router)
router.include_router(water_router)
router.include_router(climate_router)
