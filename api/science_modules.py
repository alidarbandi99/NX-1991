"""Register available HTTP entry points. Errors inside an installed owner propagate."""
from importlib.util import find_spec

from fastapi import APIRouter

router = APIRouter()
initializers = []
available_domains = []

if find_spec("api.plant_tissue") and find_spec("horticalc.tissue"):
    from api.plant_tissue import router as tissue_router

    router.include_router(tissue_router)
    available_domains.append("tissue")
if find_spec("api.soil_lab") and find_spec("horticalc.soil"):
    from api.soil_lab import router as soil_router

    router.include_router(soil_router)
    available_domains.append("soil")
if find_spec("api.water_lab") and find_spec("horticalc.water_lab"):
    from api.water_lab import router as water_router

    router.include_router(water_router)
    available_domains.append("water")
if find_spec("api.climate") and find_spec("horticalc.science_reference") and find_spec("horticalc.science_reference.climate_core"):
    from api.climate import feature_router as climate_router

    router.include_router(climate_router)
    available_domains.append("climate")
if find_spec("api.industrial") and find_spec("horticalc.industrial"):
    from api.industrial import router as industrial_router

    router.include_router(industrial_router)
    available_domains.append("industrial")
if find_spec("api.settings"):
    from api.settings import router as settings_router

    router.include_router(settings_router)
    available_domains.append("settings")
if find_spec("api.nutrition") and find_spec("horticalc.nutrition"):
    from api.nutrition.routes import initialize, router as nutrition_router

    router.include_router(nutrition_router)
    available_domains.append("nutrition")
    initializers.append(initialize)
