"""Nutrition HTTP contracts and read-only catalogue routes."""

from fastapi import APIRouter

from horticalc.nutrition.chemistry import COMP_COLS
from horticalc.nutrition.material_quality import material_families, reference_identities
from horticalc.nutrition.solver_config import SOLVER_CONFIG_DEFINITIONS
from horticalc.nutrition.solver_history import MAX_SOLVER_HISTORY_LIMIT as MAX_SOLVER_HISTORY_LIMIT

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
