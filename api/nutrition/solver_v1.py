"""Nutrition HTTP solver and history snapshot orchestration, with explicit service inputs."""

from __future__ import annotations

import logging
from typing import Any, Dict

from fastapi import APIRouter, HTTPException

from api.nutrition.payload_v1 import AcidCatalogueRequest, RecommendationRequest, SolveRequest, SolveResponse
from horticalc.nutrition.chemistry import ALLOWED_TARGET_KEYS
from horticalc.nutrition.data_io import empty_water_analysis
from horticalc.nutrition.recommendation import preview_ph_fits, reviewed_budget_preview, solve_recipe_delivery
from horticalc.nutrition.solver_history import record_solver_history
from horticalc.nutrition.stock_acid import AcidProduct

logger = logging.getLogger(__name__)


def create_solver_router(
    *,
    ensure_initialized,
    materials,
    masses,
    validated_water_mg_l,
    validated_osmosis_percent,
    validated_unique_names,
    validated_float_mapping,
    validated_solver_config,
    resolve_active_catalogue_references,
    nutrition_stock_settings,
    effective_solver_history_limit,
    solver_history_path,
    register_acid_products,
    compute_solution,
    screen_fertilizer_selection,
    recommend_fertilizers,
):
    router = APIRouter()

    def _solve_inputs(payload: SolveRequest) -> tuple[dict, dict | None]:
        ensure_initialized()
        water_profile_data: Dict[str, Any] | None = None
        if payload.water_profile:
            water_profile_data = dict(payload.water_profile)
            raw_mg_per_l = water_profile_data.get("mg_per_l")
            if raw_mg_per_l is None:
                mg_per_l = {}
            elif isinstance(raw_mg_per_l, dict):
                mg_per_l = raw_mg_per_l
            else:
                raise HTTPException(
                    status_code=400,
                    detail="water_profile.mg_per_l must be an object",
                )
            water_profile_data["mg_per_l"] = validated_water_mg_l(mg_per_l)
            if water_profile_data.get("ro_mg_per_l") is not None:
                if not isinstance(water_profile_data["ro_mg_per_l"], dict):
                    raise HTTPException(status_code=400, detail="water_profile.ro_mg_per_l must be an object")
                water_profile_data["ro_mg_per_l"] = validated_water_mg_l(water_profile_data["ro_mg_per_l"])
            water_profile_data["osmosis_percent"] = validated_osmosis_percent(water_profile_data.get("osmosis_percent"))

        fertilizers_allowed = validated_unique_names(
            payload.fertilizers_allowed,
            field_name="fertilizers_allowed",
        )
        targets = payload.targets
        recipe = {
            "liters": payload.liters,
            "targets": validated_float_mapping(targets, ALLOWED_TARGET_KEYS, "Invalid target key"),
            "fertilizers_allowed": fertilizers_allowed,
            "nutrient_bounds_mg_per_l": payload.nutrient_bounds_mg_per_l,
            "fertilizer_prices_per_kg": payload.fertilizer_prices_per_kg,
            "fertilizer_stock_kg": payload.fertilizer_stock_kg,
            "solution_chemistry": payload.solution_chemistry,
            "inventory_uncertainty": payload.inventory_uncertainty,
            "fixed_grams": payload.fixed_grams,
            "ph_adjuster_names": payload.ph_adjuster_names,
            "urea_as_nh4": payload.urea_as_nh4,
            "solver_config": validated_solver_config(payload.solver_config),
        }

        return resolve_active_catalogue_references(recipe), water_profile_data


    @router.post("/solve/budget-preview", response_model=SolveResponse)
    def budget_preview(payload: SolveRequest, evidence: dict) -> dict:
        if "water" in evidence:
            raise HTTPException(status_code=400, detail="Use the private nutrition water input; laboratory water assays are not accepted")
        if payload.stock_settings or payload.auto_stock_acid or payload.advisory_nutrient_bounds or payload.balance_farmer_draft or payload.evaluate_remedies:
            raise HTTPException(status_code=400, detail="Only direct diagnostic previews are supported")
        recipe, water = _solve_inputs(payload)
        try:
            return reviewed_budget_preview(recipe, evidence, ferts=materials(), mm=masses(), water_profile_data=water)
        except (ValueError, KeyError, OverflowError) as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc

    @router.post("/solve/ph-preview")
    def ph_preview(payload: SolveRequest, product: AcidProduct, volumes_ml: list[Any], ph_range: list[Any]) -> dict:
        if payload.stock_settings or payload.auto_stock_acid or payload.advisory_nutrient_bounds or payload.balance_farmer_draft or payload.evaluate_remedies:
            raise HTTPException(status_code=422, detail="Only direct nutrient fits are supported")
        recipe, water = _solve_inputs(payload)
        try:
            return preview_ph_fits(recipe, water, materials(), masses(), product, volumes_ml, ph_range)
        except (ValueError, KeyError, OverflowError) as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc

    @router.post("/solve/fertilizer-screen")
    def fertilizer_screen(payload: SolveRequest) -> dict:
        recipe, water_profile_data = _solve_inputs(payload)
        try:
            screen = screen_fertilizer_selection(
                recipe, ferts=materials(), mm=masses(), water_profile_data=water_profile_data
            )
            return screen
        except (KeyError, ValueError) as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc


    @router.post("/solve/recommend")
    def recommend(payload: RecommendationRequest) -> dict:
        recipe, water_profile_data = _solve_inputs(payload)
        try:
            settings = nutrition_stock_settings(payload.stock_settings) if payload.stock_settings is not None else None
            proposal = recommend_fertilizers(
                recipe,
                ferts=materials(),
                mm=masses(),
                water_profile_data=water_profile_data,
                stock_settings=settings,
                balance_farmer_draft=payload.balance_farmer_draft,
            )
            return proposal
        except (KeyError, ValueError) as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc


    @router.post("/solve", response_model=SolveResponse)
    def solve(payload: SolveRequest) -> SolveResponse:
        recipe, water_profile_data = _solve_inputs(payload)
        if payload.advisory_nutrient_bounds:
            recipe["advisory_nutrient_bounds"] = True
        sample_name = (water_profile_data or {}).get("sample_name")
        if sample_name is not None and not isinstance(sample_name, str):
            raise HTTPException(status_code=400, detail="Invalid water sample name")
        if water_profile_data is not None:
            water_profile_data.pop("sample_name", None)
        stock_acid = payload.auto_stock_acid
        settings = nutrition_stock_settings(payload.stock_settings) if payload.stock_settings is not None else None
        try:
            recipe, result_data, water_profile_data = solve_recipe_delivery(
                recipe, water_profile_data, settings, stock_acid=stock_acid,
                evaluate_remedies=payload.evaluate_remedies, balance_farmer_draft=payload.balance_farmer_draft,
                materials=materials, masses=masses, resolve_water=_resolved_history_water_profile,
                register_products=lambda products: register_acid_products(AcidCatalogueRequest(products=products))["names"],
            )
        except (KeyError, ValueError) as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        try:
            history_result = dict(result_data)
            history_result["nutrient_diagnostics"] = {
                key: value for key, value in result_data["nutrient_diagnostics"].items() if key != "evaluated_remedies"
            }
            record_solver_history(
                recipe=recipe, result_data=history_result, water_profile_data=water_profile_data,
                materials=materials, masses=masses, compute_solution=compute_solution,
                resolve_water=lambda profile: {**_resolved_history_water_profile(profile), **({"sample_name": sample_name.strip()} if sample_name and sample_name.strip() else {})}, effective_solver_history_limit=effective_solver_history_limit,
                solver_history_path=solver_history_path,
            )
        except Exception:
            logger.exception("Unable to record successful solver run")
        return SolveResponse(**result_data)


    def _resolved_history_water_profile(water_profile_data: dict[str, Any] | None) -> dict[str, Any]:
        """Use one normalized water snapshot for delivery review and history."""
        profile = water_profile_data or empty_water_analysis()
        return {
            **({"ro_mg_per_l": profile["ro_mg_per_l"]} if profile.get("ro_mg_per_l") is not None else {}),
            "mg_per_l": dict(profile.get("mg_per_l") or {}),
            "osmosis_percent": float(profile.get("osmosis_percent", 0)),
        }


    return router
