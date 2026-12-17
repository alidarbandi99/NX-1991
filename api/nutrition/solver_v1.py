"""Nutrition HTTP solver and history snapshot orchestration, with explicit service inputs."""

from __future__ import annotations

import logging
import os
from dataclasses import asdict
from datetime import datetime, timezone
from typing import Any, Dict
from uuid import uuid4

from fastapi import APIRouter, HTTPException

from api.nutrition.payload_v1 import AcidCatalogueRequest
from api.nutrition.payload_v1 import RecommendationRequest, SolveRequest, SolveResponse
from horticalc import __version__
from horticalc.nutrition.chemistry import ALLOWED_TARGET_KEYS
from horticalc.nutrition.lab_nutrition import apply_lab_priorities, mark_lab_draft, restrict_lab_proposal
from horticalc.nutrition.lab_nutrition import mark_tissue_wue_draft as _mark_tissue_wue_draft
from horticalc.nutrition.lab_nutrition import restrict_tissue_wue_proposal as _restrict_tissue_wue_proposal
from horticalc.nutrition.recommendation import farmer_stock_only
from horticalc.nutrition.solver_history import SOLVER_HISTORY_SCHEMA_VERSION
from horticalc.paths import resolve_layered_yaml_path, shipped_water_profiles_dir
from horticalc.snapshot_identity import snapshot_fingerprint

logger = logging.getLogger(__name__)


def create_solver_router(
    *,
    ensure_initialized,
    portable_layout,
    materials,
    masses,
    stock_water,
    validated_water_mg_l,
    validated_osmosis_percent,
    validated_unique_names,
    validated_float_mapping,
    validated_solver_config,
    resolve_active_catalogue_references,
    nutrition_stock_settings,
    effective_solver_history_limit,
    solver_history_path,
    calculate_tissue,
    register_acid_products,
    compute_solution,
    load_water_profile_data,
    append_solver_history,
    screen_fertilizer_selection,
    solve_nutrition,
    recommend_fertilizers,
    reconcile_farmer_stock_acid,
    review_solved_delivery,
):
    router = APIRouter()

    def _solve_inputs(payload: SolveRequest) -> tuple[dict, dict | None]:
        if payload.tissue_wue is not None or (payload.lab_context is not None and (payload.lab_context.soil is not None or payload.lab_context.tissue is not None)):
            raise HTTPException(status_code=409, detail="Soil and tissue nutrition contributions are not enabled")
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
        if payload.tissue_wue is not None:
            try:
                derived = calculate_tissue(payload.tissue_wue)["targets_mg_per_l"]
            except ValueError as exc:
                raise HTTPException(status_code=400, detail=str(exc)) from exc
            derived = {key: value for key, value in derived.items() if value is not None}
            if targets and targets != derived:
                raise HTTPException(status_code=400, detail="WUE targets must match the measured composition and WUE")
            targets = derived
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

        if payload.lab_context is not None and (
            payload.lab_context.soil is not None or payload.lab_context.tissue is not None
        ):
            try:
                recipe["_lab_priority_review"] = apply_lab_priorities(recipe, payload.lab_context)
            except (ValueError, KeyError, TypeError, ArithmeticError) as exc:
                raise HTTPException(status_code=400, detail=str(exc)) from exc

        return resolve_active_catalogue_references(recipe), water_profile_data


    @router.post("/solve/fertilizer-screen")
    def fertilizer_screen(payload: SolveRequest) -> dict:
        recipe, water_profile_data = _solve_inputs(payload)
        try:
            screen = screen_fertilizer_selection(
                recipe, ferts=materials(), mm=masses(), water_profile_data=water_profile_data
            )
            if "_lab_priority_review" in recipe:
                screen["lab_priority_review"] = recipe["_lab_priority_review"]
            return screen
        except (KeyError, ValueError) as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc


    def _ordinary_nutrition_request(payload: SolveRequest, recipe: dict) -> bool:
        """Lab-context results are advisory, not ordinary executable recipes."""
        return payload.tissue_wue is None and "_lab_priority_review" not in recipe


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
                balance_farmer_draft=payload.balance_farmer_draft and _ordinary_nutrition_request(payload, recipe),
            )
            if payload.tissue_wue is not None:
                _restrict_tissue_wue_proposal(proposal, payload.tissue_wue)
            if "_lab_priority_review" in recipe:
                restrict_lab_proposal(proposal, recipe["_lab_priority_review"])
            return proposal
        except (KeyError, ValueError) as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc


    def _reconcile_farmer_stock_acid(recipe, settings, result_data, water_profile_data):
        # Catalogue registration may replace materials(). Read the current bank at
        # every iteration rather than capturing the dictionary before registration.
        return reconcile_farmer_stock_acid(
            recipe,
            settings,
            result_data,
            resolve_water_profile=lambda: _resolved_history_water_profile(water_profile_data),
            get_fertilizers=lambda: materials(),
            get_molar_masses=lambda: masses(),
            register_products=lambda products: register_acid_products(AcidCatalogueRequest(products=products))["names"],
        )


    @router.post("/solve", response_model=SolveResponse)
    def solve(payload: SolveRequest) -> SolveResponse:
        recipe, water_profile_data = _solve_inputs(payload)
        if payload.advisory_nutrient_bounds:
            recipe["advisory_nutrient_bounds"] = True
        stock_acid = payload.auto_stock_acid and _ordinary_nutrition_request(payload, recipe)
        settings = nutrition_stock_settings(payload.stock_settings) if payload.stock_settings is not None else None
        if stock_acid and settings is not None:
            recipe, settings = farmer_stock_only(recipe, settings)
        ordinary = _ordinary_nutrition_request(payload, recipe)
        balance = payload.balance_farmer_draft and ordinary
        try:
            delivery_settings = settings if ordinary else None
            # Resolve a referenced sample once. Later review and history must not reopen a changed file.
            if delivery_settings is not None:
                water_profile_data = _resolved_history_water_profile(water_profile_data)
            result_data = solve_nutrition(
                recipe,
                ferts=materials(),
                mm=masses(),
                water_profile_data=water_profile_data,
                stock_settings=delivery_settings,
                evaluate_remedies=payload.evaluate_remedies and ordinary,
                balance_farmer_draft=balance,
                reconcile_delivery=stock_acid,
            )
        except (KeyError, ValueError) as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc

        if payload.tissue_wue is not None:
            _mark_tissue_wue_draft(result_data, payload.tissue_wue)
        if "_lab_priority_review" in recipe:
            mark_lab_draft(result_data, recipe["_lab_priority_review"])
        if not _ordinary_nutrition_request(payload, recipe):
            # No delivery plan or ordinary restorable/acceptable solver history for a scientific draft.
            return SolveResponse(**result_data)

        if settings is not None:
            if stock_acid and settings.water_acid_advice:
                try:
                    recipe, settings, result_data = _reconcile_farmer_stock_acid(
                        recipe, settings, result_data, water_profile_data
                    )
                except (KeyError, ValueError) as exc:
                    raise HTTPException(status_code=400, detail=str(exc)) from exc
            else:
                source_water = stock_water(**_resolved_history_water_profile(water_profile_data))
                result_data.update(
                    review_solved_delivery(recipe, result_data, settings, source_water, materials(), masses())
                )
            recipe["stock_settings"] = settings.model_dump()
        try:
            history_result = dict(result_data)
            history_result["nutrient_diagnostics"] = {
                key: value for key, value in result_data["nutrient_diagnostics"].items() if key != "evaluated_remedies"
            }
            _record_solver_history(recipe, history_result, water_profile_data)
        except Exception:
            logger.exception("Unable to record successful solver run")
        return SolveResponse(**result_data)


    def _resolved_history_water_profile(water_profile_data: dict[str, Any] | None) -> dict[str, Any]:
        """Use one normalized water snapshot for delivery review and history."""
        profile = water_profile_data
        if profile is None:
            layout = portable_layout()
            default_path = resolve_layered_yaml_path(
                "default.yml",
                layout.water_profiles,
                shipped_water_profiles_dir(layout.root),
            )
            profile = load_water_profile_data(default_path)
        return {
            **({"ro_mg_per_l": profile["ro_mg_per_l"]} if profile.get("ro_mg_per_l") is not None else {}),
            "mg_per_l": dict(profile.get("mg_per_l") or {}),
            "osmosis_percent": float(profile.get("osmosis_percent", 0)),
        }


    def _history_calculation_snapshot(
        result_data: dict[str, Any],
        water_profile: dict[str, Any],
        *,
        urea_as_nh4: bool,
        ph_adjuster_names: list[str] | None = None,
    ) -> dict[str, Any]:
        calculation = compute_solution(
            {
                "liters": result_data["liters"],
                "fertilizers": result_data.get("fertilizers") or [],
                "ph_adjuster_names": ph_adjuster_names or [],
                "urea_as_nh4": urea_as_nh4,
            },
            materials(),
            masses(),
            water_mg_l=dict(water_profile.get("mg_per_l") or {}),
            osmosis_percent=float(water_profile.get("osmosis_percent", 0)),
            ro_water_mg_l=water_profile.get("ro_mg_per_l"),
        ).to_dict()
        return {
            "npk_metrics": calculation.get("npk_metrics") or {},
            "ec": calculation.get("ec") or {},
            "elements_mg_per_l": calculation.get("elements_mg_per_l") or {},
            "final_elements_verified_mg_per_l": calculation.get("final_elements_verified_mg_per_l") or {},
            "water_calculation_provisional": calculation.get("water_calculation_provisional", True),
        }


    def _record_solver_history(
        recipe: dict[str, Any],
        result_data: dict[str, Any],
        water_profile_data: dict[str, Any] | None,
    ) -> None:
        if os.environ.get("HORTICALC_TEST_DISABLE_SOLVER_HISTORY") == "1":
            return None
        limit = effective_solver_history_limit()
        if limit == 0:
            return None
        water_profile = _resolved_history_water_profile(water_profile_data)
        try:
            calculation = (result_data.get("delivery_plan") or {}).get("final_solution") or _history_calculation_snapshot(
                result_data,
                water_profile,
                urea_as_nh4=bool(recipe.get("urea_as_nh4")),
                ph_adjuster_names=recipe.get("ph_adjuster_names"),
            )
        except Exception:
            logger.exception("Unable to build printable calculation snapshot for solver history")
            calculation = {}

        fertilizer_kinds = {}
        for fertilizer in result_data.get("fertilizers") or []:
            name = str(fertilizer.get("name") or "")
            definition = materials().get(name)
            fertilizer_kinds[name] = "liquid" if definition is not None and definition.liquid else "solid"

        entry = {
            "schema_version": SOLVER_HISTORY_SCHEMA_VERSION,
            "id": str(uuid4()),
            "created_at": datetime.now(timezone.utc).isoformat(),
            "setup": {
                "liters": float(recipe.get("liters", result_data.get("liters", 10))),
                "targets": dict(recipe.get("targets") or {}),
                "water_profile": water_profile,
                "fertilizers_allowed": list(recipe.get("fertilizers_allowed") or []),
                "fixed_grams": dict(recipe.get("fixed_grams") or {}),
                "urea_as_nh4": bool(recipe.get("urea_as_nh4")),
                "solver_config": dict(recipe.get("solver_config") or {}),
            },
            "result": result_data,
            "fertilizer_kinds": fertilizer_kinds,
            "calculation": calculation,
        }
        if recipe.get("ph_adjuster_names"):
            entry["setup"]["ph_adjuster_names"] = list(recipe["ph_adjuster_names"])
        if recipe.get("stock_settings") is not None:
            entry["setup"]["stock_settings"] = recipe["stock_settings"]
        if recipe.get("solution_chemistry") is not None:
            entry["setup"]["solution_chemistry"] = recipe["solution_chemistry"]
        if recipe.get("inventory_uncertainty") is not None:
            entry["setup"]["inventory_uncertainty"] = recipe["inventory_uncertainty"]
        if recipe.get("fertilizer_prices_per_kg") is not None:
            entry["setup"]["fertilizer_prices_per_kg"] = recipe["fertilizer_prices_per_kg"]
        if recipe.get("fertilizer_stock_kg") is not None:
            entry["setup"]["fertilizer_stock_kg"] = recipe["fertilizer_stock_kg"]
        if recipe.get("nutrient_bounds_mg_per_l"):
            entry["setup"]["nutrient_bounds_mg_per_l"] = recipe["nutrient_bounds_mg_per_l"]
        if recipe.get("advisory_nutrient_bounds"):
            entry["setup"]["advisory_nutrient_bounds"] = True
        snapshot = {
            "engine_version": __version__,
            "setup": entry["setup"],
            "fertilizer_assays": {
                name: asdict(materials()[name]) for name in sorted(entry["setup"]["fertilizers_allowed"])
            },
            "molar_masses": masses(),
            "doses": result_data.get("fertilizers") or [],
            "application_status": result_data["nutrient_diagnostics"].get("feasibility", {}).get("application_status"),
        }
        entry["snapshot"] = snapshot
        fingerprint = snapshot_fingerprint(snapshot)
        entry["fingerprint"] = fingerprint
        append_solver_history(solver_history_path(), entry, limit)

    return (
        router,
        _solve_inputs,
        fertilizer_screen,
        _ordinary_nutrition_request,
        recommend,
        _reconcile_farmer_stock_acid,
        solve,
        _resolved_history_water_profile,
        _history_calculation_snapshot,
        _record_solver_history,
    )
