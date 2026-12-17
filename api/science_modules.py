"""Register available HTTP entry points. Errors inside an installed owner propagate."""
from importlib.util import find_spec

from fastapi import APIRouter

router = APIRouter()
initializers = []

if find_spec("api.plant_tissue") and find_spec("horticalc.tissue"):
    from api.plant_tissue import router as tissue_router

    router.include_router(tissue_router)
if find_spec("api.soil_lab") and find_spec("horticalc.soil"):
    from api.soil_lab import router as soil_router

    router.include_router(soil_router)
if find_spec("api.water_lab") and find_spec("horticalc.water_lab"):
    from api.water_lab import router as water_router

    router.include_router(water_router)
if find_spec("api.climate") and find_spec("horticalc.science_reference") and find_spec("horticalc.science_reference.climate_core"):
    from api.climate import feature_router as climate_router

    router.include_router(climate_router)
if find_spec("api.industrial") and find_spec("horticalc.industrial"):
    from api.industrial import router as industrial_router

    router.include_router(industrial_router)
if find_spec("api.settings"):
    from api.settings import router as settings_router

    router.include_router(settings_router)
if find_spec("api.nutrition") and find_spec("horticalc.nutrition"):
    from api.nutrition.routes import initialize, router as nutrition_router

    router.include_router(nutrition_router)
    initializers.append(initialize)
