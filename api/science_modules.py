"""Register available HTTP entry points. Errors inside an installed owner propagate."""
from importlib.util import find_spec

from fastapi import APIRouter

router = APIRouter()
initializers = []
available_domains = []
session_prefixes: set[str] = set()
automation_routes: set[str] = set()
native_only_routes: set[str] = set()


def _register(name, owner_router, protected):
    router.include_router(owner_router)
    available_domains.append(name)
    session_prefixes.update(protected)



if find_spec("api.plant_tissue") and find_spec("horticalc.tissue"):
    import api.plant_tissue as tissue

    _register("tissue", tissue.router, tissue.SESSION_PREFIXES)

if find_spec("api.soil_lab") and find_spec("horticalc.soil"):
    import api.soil_lab as soil

    _register("soil", soil.router, soil.SESSION_PREFIXES)

if find_spec("api.water_lab") and find_spec("horticalc.water_lab"):
    import api.water_lab as water

    _register("water", water.router, water.SESSION_PREFIXES)

if find_spec("api.climate") and find_spec("horticalc.science_reference") and find_spec("horticalc.science_reference.climate_core"):
    import api.climate as climate

    _register("climate", climate.feature_router, climate.SESSION_PREFIXES)

if find_spec("api.industrial") and find_spec("horticalc.industrial"):
    import api.industrial as industrial

    _register("industrial", industrial.router, industrial.SESSION_PREFIXES)
    native_only_routes.update(industrial.NATIVE_ONLY_ROUTES)

if find_spec("api.settings"):
    import api.settings as settings

    _register("settings", settings.router, settings.SESSION_PREFIXES)

if find_spec("api.nutrition") and find_spec("horticalc.nutrition"):
    import api.nutrition.routes as nutrition

    _register("nutrition", nutrition.router, nutrition.SESSION_PREFIXES)
    automation_routes.update(nutrition.AUTOMATION_ROUTES)
    initializers.append(nutrition.initialize)

if find_spec("api.atlas"):
    import api.atlas as atlas

    _register("atlas", atlas.router, atlas.SESSION_PREFIXES)

if find_spec("api.dashboard"):
    import api.dashboard as dashboard

    _register("dashboard", dashboard.router, dashboard.SESSION_PREFIXES)
