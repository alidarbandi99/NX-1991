from __future__ import annotations
import threading
import yaml
from fastapi import HTTPException, Request
from pydantic import BaseModel, ValidationError
from api.nutrition.preparation_v1 import create_preparation_router, plan_preparation_v1
from api.nutrition import router as nutrition_router
from api.nutrition import runtime_v1 as nutrition_runtime
from api.nutrition.calculation_v1 import create_calculation_router
from api.nutrition.catalogue_v1 import create_catalogue_router
from api.nutrition.history_v1 import create_history_router, create_history_services
from api.nutrition.inputs_v1 import create_input_resolver
from api.nutrition.profiles_v1 import create_profiles_router
from api.nutrition.resource_files_v1 import yaml_filename as _yaml_filename
from api.nutrition.resource_files_v1 import required_name as _required_name
from api.nutrition.resource_files_v1 import saved_yaml_path as _saved_yaml_path
from api.nutrition.resource_files_v1 import check_saved_name as _check_saved_name
from api.nutrition.resource_files_v1 import named_yaml_entries as _named_yaml_entries
from api.nutrition.resource_files_v1 import delete_user_yaml_resource as _delete_user_yaml_resource
from api.nutrition.solver_v1 import create_solver_router
from api.nutrition.validation_v1 import validated_float_mapping as _validated_float_mapping
from api.nutrition.validation_v1 import validated_osmosis_percent as _validated_osmosis_percent
from api.nutrition.validation_v1 import validated_solver_config as _validated_solver_config
from api.nutrition.validation_v1 import validated_water_mg_l as _validated_water_mg_l
from api.nutrition.validation_v1 import validated_unique_names as _validated_unique_names
from api.nutrition.validation_v1 import validated_yaml_filenames as _validated_yaml_filenames
from horticalc.nutrition.stock_models import StockSettings, StockWater
from horticalc.nutrition.stock_solubility import stock_material_solubility_evidence
from horticalc.nutrition.data_io import load_fertilizers, load_molar_masses, load_nutrient_solution_data, load_recipe, load_user_preferences, load_water_profile_data, safe_load_yaml, save_fertilizers, save_nutrient_solution, save_recipe, save_user_preferences, save_water_profile, validate_catalogue_namespace
from horticalc.nutrition.nutrition_calculation import compute_solution
from horticalc.nutrition.recommendation import recommend_fertilizers, reconcile_farmer_stock_acid, review_solved_delivery, solve_nutrition
from horticalc.nutrition.solver_history import DEFAULT_SOLVER_HISTORY_LIMIT, append_solver_history, trim_solver_history
from horticalc.nutrition.solver_selection import screen_fertilizer_selection
from horticalc.nutrition.paths import PortableLayout, ensure_portable_layout
from api.science_payload import _validation_details
from fastapi import APIRouter
from api.nutrition.preferences_v1 import NutritionPreferencesV1, nutrition_updates


router = APIRouter()
router.include_router(nutrition_router)


async def _parse_request_payload(request: Request) -> dict:
    content_type = (request.headers.get("content-type") or "").partition(";")[0].strip().lower()
    if content_type not in {"application/json", "application/yaml", "application/x-yaml", "text/yaml"}:
        raise HTTPException(status_code=415, detail="Content-Type must be JSON or YAML")
    try:
        if content_type != "application/json":
            raw_body = await request.body()
            payload = safe_load_yaml(raw_body.decode("utf-8"))
            if payload is None:
                payload = {}
        else:
            payload = await request.json()
    except (UnicodeDecodeError, ValueError, yaml.YAMLError) as exc:
        raise HTTPException(status_code=400, detail="Invalid request payload") from exc
    if not isinstance(payload, dict):
        raise HTTPException(status_code=400, detail="Request payload must be an object")
    return payload


def _validated_request_model(model_type: type[BaseModel], payload: dict) -> BaseModel:
    try:
        return model_type.model_validate(payload)
    except ValidationError as exc:
        raise HTTPException(status_code=422, detail=_validation_details(exc.errors(include_url=False))) from exc


def _portable_layout() -> PortableLayout:
    return nutrition_runtime.portable_layout(_ensure_initialized)


def _ensure_initialized() -> None:
    nutrition_runtime.ensure_initialized(initialize)


def initialize() -> None:
    nutrition_runtime.initialize(
        load_fertilizers=load_fertilizers,
        load_molar_masses=load_molar_masses,
        ensure_portable_layout=ensure_portable_layout,
    )


(
    _solver_history_path,
    _effective_solver_history_limit,
    _trim_history_for_preferences,
) = create_history_services(
    portable_layout=lambda: _portable_layout(),
    load_preferences=lambda: load_user_preferences(),
    trim_history=lambda *args: trim_solver_history(*args),
    history_path=lambda: _solver_history_path(),
)


_preference_lock = threading.RLock()


@router.get("/nutrition/preferences")
def nutrition_preferences() -> dict:
    with _preference_lock:
        return load_user_preferences()


@router.put("/nutrition/preferences")
def update_nutrition_preferences(payload: NutritionPreferencesV1) -> dict:
    updates = nutrition_updates(payload, validate_solver=_validated_solver_config,
                                validate_files=_validated_yaml_filenames,
                                default_history_limit=DEFAULT_SOLVER_HISTORY_LIMIT)
    with _preference_lock:
        values = load_user_preferences()
        values.update(updates)
        save_user_preferences(values)
        if "solver_history_limit" in updates:
            _trim_history_for_preferences(values)
        return values


def _history_fertilizers():
    _ensure_initialized()
    return nutrition_runtime.FERTILIZERS


(
    history_router,
    solver_history,
    solver_history_detail,
    put_solver_history_entry,
    accept_solver_history,
    compare_solver_history,
    delete_solver_history,
    _solver_history_restore_evidence,
) = create_history_router(
    history_path=lambda: _solver_history_path(),
    history_limit=lambda: _effective_solver_history_limit(),
    current_fertilizers=_history_fertilizers,
)
router.include_router(history_router)


_replace_material_state = nutrition_runtime.replace_materials


(
    catalogue_router,
    fertilizers,
    browser_fertilizer_references,
    register_acid_products,
    put_fertilizers,
    _replace_fertilizers,
) = create_catalogue_router(
    ensure_initialized=lambda: _ensure_initialized(),
    materials=lambda: nutrition_runtime.FERTILIZERS,
    molar_masses=lambda: nutrition_runtime.MOLAR_MASSES,
    persist_materials=lambda value: save_fertilizers(value),
    replace_materials=_replace_material_state,
    solubility_evidence=lambda *args: stock_material_solubility_evidence(*args),
    validate_catalogue_namespace=lambda value: validate_catalogue_namespace(value),
)
router.include_router(catalogue_router)


(
    profiles_router,
    water_profiles,
    water_profile,
    nutrient_solutions,
    nutrient_solution,
    delete_nutrient_solution_profile,
    save_profile,
    save_nutrient_solution_profile,
    molar_masses,
    default_recipe,
    recipes,
    recipe,
    delete_recipe_profile,
    save_recipe_profile,
) = create_profiles_router(
    portable_layout=lambda: _portable_layout(),
    ensure_initialized=lambda: _ensure_initialized(),
    masses=lambda: nutrition_runtime.MOLAR_MASSES,
    saved_resource_lock=nutrition_runtime.saved_resource_lock,
    stock_water=StockWater,
    named_yaml_entries=lambda *args, **kwargs: _named_yaml_entries(*args, **kwargs),
    yaml_filename=lambda *args, **kwargs: _yaml_filename(*args, **kwargs),
    delete_user_yaml_resource=lambda *args, **kwargs: _delete_user_yaml_resource(*args, **kwargs),
    parse_request_payload=_parse_request_payload,
    validated_request_model=lambda *args, **kwargs: _validated_request_model(*args, **kwargs),
    required_name=lambda *args, **kwargs: _required_name(*args, **kwargs),
    validated_water_mg_l=lambda *args, **kwargs: _validated_water_mg_l(*args, **kwargs),
    validated_osmosis_percent=lambda *args, **kwargs: _validated_osmosis_percent(*args, **kwargs),
    saved_yaml_path=lambda *args, **kwargs: _saved_yaml_path(*args, **kwargs),
    check_saved_name=lambda *args, **kwargs: _check_saved_name(*args, **kwargs),
    resolve_active_catalogue_references=lambda *args, **kwargs: _resolve_active_catalogue_references(*args, **kwargs),
    validated_solver_config=lambda *args, **kwargs: _validated_solver_config(*args, **kwargs),
    validated_unique_names=lambda *args, **kwargs: _validated_unique_names(*args, **kwargs),
    load_water_profile_data=lambda *args, **kwargs: load_water_profile_data(*args, **kwargs),
    load_nutrient_solution_data=lambda *args, **kwargs: load_nutrient_solution_data(*args, **kwargs),
    load_recipe=lambda *args, **kwargs: load_recipe(*args, **kwargs),
    save_water_profile=lambda *args, **kwargs: save_water_profile(*args, **kwargs),
    save_nutrient_solution=lambda *args, **kwargs: save_nutrient_solution(*args, **kwargs),
    save_recipe=lambda *args, **kwargs: save_recipe(*args, **kwargs),
)
router.include_router(profiles_router)


(
    _resolve_active_catalogue_references,
    _calculation_inputs,
    _nutrition_stock_settings,
    _resolved_identity,
) = create_input_resolver(
    ensure_initialized=lambda: _ensure_initialized(),
    materials=lambda: nutrition_runtime.FERTILIZERS,
    masses=lambda: nutrition_runtime.MOLAR_MASSES,
    portable_layout=lambda: _portable_layout(),
    validated_water_mg_l=lambda value: _validated_water_mg_l(value),
    validated_osmosis_percent=lambda value: _validated_osmosis_percent(value),
    yaml_filename=lambda value: _yaml_filename(value),
    load_water_profile_data=lambda path: load_water_profile_data(path),
    stock_settings=StockSettings,
)


preparation_router, build_stock_plan, stock_plan = create_preparation_router(
    ensure_initialized=lambda: _ensure_initialized(),
    calculation_inputs=lambda payload: _calculation_inputs(payload),
    resolved_identity=lambda *args: _resolved_identity(*args),
    resolve_settings=lambda settings: _nutrition_stock_settings(settings),
    materials=lambda: nutrition_runtime.FERTILIZERS,
    molar_masses=lambda: nutrition_runtime.MOLAR_MASSES,
    plan_preparation=lambda *args, **kwargs: plan_preparation_v1(*args, **kwargs),
)
router.include_router(preparation_router)

calculation_router, calculate = create_calculation_router(
    ensure_initialized=lambda: _ensure_initialized(),
    calculation_inputs=lambda payload: _calculation_inputs(payload),
    resolved_identity=lambda *args: _resolved_identity(*args),
    materials=lambda: nutrition_runtime.FERTILIZERS,
    molar_masses=lambda: nutrition_runtime.MOLAR_MASSES,
    calculate_solution=lambda *args, **kwargs: compute_solution(*args, **kwargs),
)
router.include_router(calculation_router)


(
    solver_router,
    _solve_inputs,
    fertilizer_screen,
    recommend,
    _reconcile_farmer_stock_acid,
    solve,
    _resolved_history_water_profile,
    _history_calculation_snapshot,
    _record_solver_history,
) = create_solver_router(
    ensure_initialized=lambda: _ensure_initialized(),
    portable_layout=lambda: _portable_layout(),
    materials=lambda: nutrition_runtime.FERTILIZERS,
    masses=lambda: nutrition_runtime.MOLAR_MASSES,
    stock_water=StockWater,
    validated_water_mg_l=lambda *args, **kwargs: _validated_water_mg_l(*args, **kwargs),
    validated_osmosis_percent=lambda *args, **kwargs: _validated_osmosis_percent(*args, **kwargs),
    validated_unique_names=lambda *args, **kwargs: _validated_unique_names(*args, **kwargs),
    validated_float_mapping=lambda *args, **kwargs: _validated_float_mapping(*args, **kwargs),
    validated_solver_config=lambda *args, **kwargs: _validated_solver_config(*args, **kwargs),
    resolve_active_catalogue_references=lambda *args, **kwargs: _resolve_active_catalogue_references(*args, **kwargs),
    nutrition_stock_settings=lambda *args, **kwargs: _nutrition_stock_settings(*args, **kwargs),
    effective_solver_history_limit=lambda *args, **kwargs: _effective_solver_history_limit(*args, **kwargs),
    solver_history_path=lambda *args, **kwargs: _solver_history_path(*args, **kwargs),
    register_acid_products=lambda *args, **kwargs: register_acid_products(*args, **kwargs),
    compute_solution=lambda *args, **kwargs: compute_solution(*args, **kwargs),
    load_water_profile_data=lambda *args, **kwargs: load_water_profile_data(*args, **kwargs),
    append_solver_history=lambda *args, **kwargs: append_solver_history(*args, **kwargs),
    screen_fertilizer_selection=lambda *args, **kwargs: screen_fertilizer_selection(*args, **kwargs),
    solve_nutrition=lambda *args, **kwargs: solve_nutrition(*args, **kwargs),
    recommend_fertilizers=lambda *args, **kwargs: recommend_fertilizers(*args, **kwargs),
    reconcile_farmer_stock_acid=lambda *args, **kwargs: reconcile_farmer_stock_acid(*args, **kwargs),
    review_solved_delivery=lambda *args, **kwargs: review_solved_delivery(*args, **kwargs),
)
router.include_router(solver_router)
