# OWNER LAW — MODULE REMOVABILITY (AGENTS.md): every function must preserve other domains when this domain or its UI is physically removed. Cross-domain runtime coupling is forbidden; violations block acceptance.
"""Nutrition HTTP contracts and read-only catalogue routes."""

from fastapi import APIRouter, HTTPException

from api.nutrition.preparation_payload_v1 import StockSettingsMigrationRequest
from horticalc.nutrition.chemistry import COMP_COLS
from horticalc.nutrition.material_quality import material_families, reference_identities
from horticalc.nutrition.solver_config import SOLVER_CONFIG_DEFINITIONS
from horticalc.nutrition.solver_history import MAX_SOLVER_HISTORY_LIMIT as MAX_SOLVER_HISTORY_LIMIT
from horticalc.nutrition.stock_acid import IrrigationAcidAdvice, WaterAcidAdvice
from horticalc.nutrition.stock_models import StockSettings, migrate_stock_settings

router = APIRouter()


@router.get("/schema/fertilizer-comp-keys")
def fertilizer_comp_keys() -> dict:
    return {"keys": COMP_COLS}


@router.get("/schema/solver-config")
def solver_config_schema() -> dict:
    return {"definitions": list(SOLVER_CONFIG_DEFINITIONS)}


@router.get("/fertilizers/families")
def fertilizer_families() -> list[dict]:
    return material_families()


@router.get("/fertilizers/chemistry-identities")
def fertilizer_chemistry_identities() -> list[dict]:
    return reference_identities()


@router.get("/schema/acid-bank")
def acid_bank_schema() -> dict:
    """Expose the actual validated acid types for each use, not commercial assays."""
    return {
        "irrigation": IrrigationAcidAdvice.model_json_schema()["properties"]["chemical"]["enum"],
        "preparation": WaterAcidAdvice.model_json_schema()["properties"]["chemical"]["enum"],
    }


@router.post("/stock-solutions/migrate-settings", response_model=StockSettings)
def stock_settings_migration(payload: StockSettingsMigrationRequest) -> StockSettings:
    try:
        return migrate_stock_settings(payload.settings)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

DOMAIN_NAME = "nutrition"
# The local WASM transport loads these packages only before an owned request.
# Native HTTP environments retain their normal installed Python dependencies.
# All these routes import the numerical graph lazily. Catalogues, history,
# profile editing and preparation do not need the numerical solver wheels.
LOCAL_RUNTIME_PACKAGE_ROUTES = {
    ("POST", path): ("numpy", "scipy")
    for path in ("/solve", "/solve/budget-preview", "/solve/ph-preview", "/solve/fertilizer-screen", "/solve/recommend")
}
def domain_registration():
    from api.nutrition import routes
    # Every catalogue, calculation and saved-resource handler initializes its
    # owner on demand. Do not make health or other labs depend on bank I/O.
    return routes.router, routes.SESSION_PREFIXES, routes.AUTOMATION_ROUTES, None
