"""Nutrition-owned water, formula and recipe persistence HTTP routes."""

from __future__ import annotations

import logging
from typing import Dict, List

import yaml
from fastapi import APIRouter, HTTPException, Request

from api.nutrition.payload_v1 import NutrientSolutionPayload, RecipePayload, WaterProfilePayload
from horticalc.nutrition.data_io import resource_listing_loader
from horticalc.nutrition.inventory_uncertainty import validate_inventory_options
from horticalc.nutrition.nutrient_conversion import augment_water_profile_with_elements
from horticalc.nutrition.nutrient_profiles import design_sonneveld_targets, normalize_nutrient_solution_data, nutrient_solution_has_setup
from horticalc.nutrition.nutrition_water import normalize_water_profile
from horticalc.nutrition.solution_chemistry import validate_solution_chemistry_schema
from horticalc.nutrition.paths import (
    default_recipe_path,
    resolve_layered_yaml_path,
    shipped_nutrient_solutions_dir,
    shipped_recipes_dir,
    shipped_water_profiles_dir,
)

logger = logging.getLogger(__name__)


def create_profiles_router(
    *,
    portable_layout,
    ensure_initialized,
    masses,
    saved_resource_lock,
    stock_water,
    named_yaml_entries,
    yaml_filename,
    delete_user_yaml_resource,
    parse_request_payload,
    validated_request_model,
    required_name,
    validated_water_mg_l,
    validated_osmosis_percent,
    saved_yaml_path,
    check_saved_name,
    resolve_active_catalogue_references,
    validated_solver_config,
    validated_unique_names,
    load_water_profile_data,
    load_nutrient_solution_data,
    load_recipe,
    save_water_profile,
    save_nutrient_solution,
    save_recipe,
):
    router = APIRouter()

    @router.get("/water-profiles")
    def water_profiles() -> List[dict]:
        layout = portable_layout()
        return named_yaml_entries(
            (shipped_water_profiles_dir(layout.root), layout.water_profiles),
            load_water_profile_data,
            deletable_directory=layout.water_profiles,
        )


    @router.get("/water-profiles/{profile_name}")
    def water_profile(profile_name: str) -> dict:
        layout = portable_layout()
        profile_path = resolve_layered_yaml_path(
            yaml_filename(profile_name),
            layout.water_profiles,
            shipped_water_profiles_dir(layout.root),
        )
        if not profile_path.exists():
            raise HTTPException(status_code=404, detail="Water profile not found")
        try:
            data = load_water_profile_data(profile_path)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        mg_per_l = validated_water_mg_l(data["mg_per_l"])
        data["mg_per_l"] = mg_per_l
        try:
            normalized = normalize_water_profile(masses(), mg_per_l)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        data["normalized_mg_per_l"] = augment_water_profile_with_elements(masses(), normalized)
        return data


    @router.post("/nutrient-solutions/sonneveld/preview")
    def preview_sonneveld(design: dict) -> dict:
        """Preview only. Never persist or replace a target or authorize a dose."""
        ensure_initialized()
        try:
            return design_sonneveld_targets(design, masses())
        except (ValueError, OverflowError) as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc

    @router.get("/nutrient-solutions")
    def nutrient_solutions() -> List[dict]:
        layout = portable_layout()
        return named_yaml_entries(
            (shipped_nutrient_solutions_dir(layout.root), layout.nutrient_solutions),
            resource_listing_loader(load_nutrient_solution_data),
            deletable_directory=layout.nutrient_solutions,
        )


    @router.get("/nutrient-solutions/{solution_name}")
    def nutrient_solution(solution_name: str) -> dict:
        layout = portable_layout()
        solution_path = resolve_layered_yaml_path(
            yaml_filename(solution_name),
            layout.nutrient_solutions,
            shipped_nutrient_solutions_dir(layout.root),
        )
        if not solution_path.exists():
            raise HTTPException(status_code=404, detail="Nutrient Solution not found")
        return load_nutrient_solution_data(solution_path)


    @router.delete("/nutrient-solutions/{solution_name}")
    def delete_nutrient_solution_profile(solution_name: str) -> dict[str, str]:
        return delete_user_yaml_resource(
            portable_layout().nutrient_solutions,
            solution_name,
            "Saved nutrient solution not found",
        )


    @router.post("/water-profiles")
    @router.put("/water-profiles")
    async def save_profile(request: Request) -> dict:
        payload = await parse_request_payload(request)

        profile = validated_request_model(WaterProfilePayload, payload)
        name = required_name(profile.name, "Profile name is required")

        mg_per_l = validated_water_mg_l(profile.mg_per_l)
        ro_mg_per_l = validated_water_mg_l(profile.ro_mg_per_l) if profile.ro_mg_per_l is not None else None
        try:
            normalize_water_profile(masses(), mg_per_l)
            if ro_mg_per_l is not None:
                normalize_water_profile(masses(), ro_mg_per_l)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc

        osmosis_percent = validated_osmosis_percent(profile.osmosis_percent)
        water_profiles_dir = portable_layout().water_profiles
        profile_path = saved_yaml_path(water_profiles_dir, name, "Profile name results in empty filename")
        with saved_resource_lock:
            check_saved_name(profile_path, name)
            save_water_profile(
                profile_path,
                name=name,
                source=profile.source or "",
                mg_per_l=mg_per_l,
                osmosis_percent=osmosis_percent,
                ro_mg_per_l=ro_mg_per_l,
            )
        return {"status": "ok", "filename": profile_path.name}


    @router.post("/nutrient-solutions")
    @router.put("/nutrient-solutions")
    async def save_nutrient_solution_profile(request: Request) -> dict:
        payload = await parse_request_payload(request)

        solution = validated_request_model(NutrientSolutionPayload, payload)
        name = required_name(solution.name, "Nutrient Solution name is required")

        solution_data = solution.model_dump(exclude_unset=True)
        solution_data.pop("overwrite", None)
        solution_data["name"] = name
        try:
            normalized = normalize_nutrient_solution_data(solution_data)
            for field in ("water_mg_l", "ro_mg_per_l"):
                if field in normalized:
                    normalize_water_profile(masses(), normalized[field])
            normalized = resolve_active_catalogue_references(normalized)
        except ValueError as exc:
            detail = str(exc)
            target_value_prefix = "targets_mg_per_l."
            if detail.startswith(target_value_prefix):
                target_key = detail.removeprefix(target_value_prefix).split(" ", 1)[0]
                detail = f"Invalid value for {target_key}"
            raise HTTPException(status_code=400, detail=detail) from exc

        layout = portable_layout()
        nutrient_solutions_dir = layout.nutrient_solutions
        solution_path = saved_yaml_path(
            nutrient_solutions_dir,
            name,
            "Nutrient Solution name results in empty filename",
        )
        existing_path = resolve_layered_yaml_path(
            solution_path.name,
            layout.nutrient_solutions,
            shipped_nutrient_solutions_dir(layout.root),
        )
        if existing_path.exists() and not solution.overwrite:
            existing_name = existing_path.stem
            existing_has_setup = False
            try:
                existing = load_nutrient_solution_data(existing_path)
                existing_name = existing["name"]
                existing_has_setup = nutrient_solution_has_setup(existing)
            except (AttributeError, OSError, TypeError, ValueError, yaml.YAMLError) as exc:
                logger.warning("Unable to inspect existing nutrient solution %s: %s", existing_path, exc)
            raise HTTPException(
                status_code=409,
                detail={
                    "code": "nutrient_solution_exists",
                    "name": existing_name,
                    "filename": solution_path.name,
                    "has_solver_setup": existing_has_setup,
                },
            )

        save_nutrient_solution(solution_path, **normalized)
        return {"status": "ok", "filename": solution_path.name}


    @router.get("/molar-masses")
    def molar_masses() -> Dict[str, float]:
        ensure_initialized()
        return masses()


    @router.get("/recipes/default")
    def default_recipe() -> dict:
        recipe_path = default_recipe_path(portable_layout().root)
        if not recipe_path.exists():
            raise HTTPException(status_code=404, detail="Default recipe not found")
        return load_recipe(recipe_path)


    @router.get("/recipes")
    def recipes() -> List[dict]:
        layout = portable_layout()
        return named_yaml_entries(
            (shipped_recipes_dir(layout.root), layout.recipes),
            resource_listing_loader(load_recipe),
            skip=lambda path: path.name == "default.yml",
            deletable_directory=layout.recipes,
        )


    @router.get("/recipes/{recipe_name}")
    def recipe(recipe_name: str) -> dict:
        layout = portable_layout()
        recipe_path = resolve_layered_yaml_path(
            yaml_filename(recipe_name),
            layout.recipes,
            shipped_recipes_dir(layout.root),
        )
        if not recipe_path.exists():
            raise HTTPException(status_code=404, detail="Recipe not found")
        try:
            return load_recipe(recipe_path)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc


    @router.delete("/recipes/{recipe_name}")
    def delete_recipe_profile(recipe_name: str) -> dict[str, str]:
        return delete_user_yaml_resource(
            portable_layout().recipes,
            recipe_name,
            "Saved recipe not found",
        )


    @router.post("/recipes")
    @router.put("/recipes")
    async def save_recipe_profile(request: Request) -> dict:
        payload = await parse_request_payload(request)

        recipe = validated_request_model(RecipePayload, payload)
        name = required_name(recipe.name, "Recipe name is required")
        solver_config = validated_solver_config(recipe.solver_config)
        fertilizers_allowed = validated_unique_names(
            [str(entry) for entry in recipe.fertilizers_allowed if str(entry).strip()],
            field_name="fertilizers_allowed",
        )

        payload_out = {
            "name": name,
            "liters": recipe.liters,
            "fertilizers": [entry.model_dump() for entry in recipe.fertilizers],
            "fertilizers_allowed": fertilizers_allowed,
            "urea_as_nh4": recipe.urea_as_nh4,
        }
        if recipe.ph_adjuster_names:
            payload_out["ph_adjuster_names"] = validated_unique_names(
                recipe.ph_adjuster_names, field_name="ph_adjuster_names"
            )
        if solver_config:
            payload_out["solver_config"] = solver_config
        if recipe.water_profile:
            if recipe.water_mg_l is not None or recipe.ro_mg_per_l is not None:
                raise HTTPException(status_code=400, detail="Choose a saved water profile or inline water analysis")
            payload_out["water_profile"] = recipe.water_profile
        if recipe.water_mg_l is not None:
            payload_out["water_mg_l"] = validated_water_mg_l(recipe.water_mg_l)
        if recipe.ro_mg_per_l is not None:
            payload_out["ro_mg_per_l"] = validated_water_mg_l(recipe.ro_mg_per_l)
        if recipe.osmosis_percent is not None:
            payload_out["osmosis_percent"] = recipe.osmosis_percent
        if recipe.stock_solution is not None:
            attachment = recipe.stock_solution
            if recipe.water_mg_l is not None or recipe.ro_mg_per_l is not None:
                source = stock_water(
                    mg_per_l=payload_out.get("water_mg_l", {}),
                    ro_mg_per_l=payload_out.get("ro_mg_per_l"),
                    osmosis_percent=recipe.osmosis_percent or 0,
                )
                attachment = attachment.model_copy(update={"source_water": source})
            payload_out["stock_solution"] = attachment.model_dump()
        if recipe.inventory_uncertainty is not None:
            try:
                payload_out["inventory_uncertainty"] = validate_inventory_options(
                    recipe.inventory_uncertainty, recipe.liters
                )
            except ValueError as exc:
                raise HTTPException(status_code=400, detail=str(exc)) from exc

        if recipe.solution_chemistry is not None:
            try:
                payload_out["solution_chemistry"] = validate_solution_chemistry_schema(recipe.solution_chemistry)
            except ValueError as exc:
                raise HTTPException(status_code=400, detail=str(exc)) from exc

        recipes_dir = portable_layout().recipes
        recipe_path = saved_yaml_path(recipes_dir, name, "Recipe name results in empty filename")
        with saved_resource_lock:
            check_saved_name(recipe_path, name)
            save_recipe(recipe_path, resolve_active_catalogue_references(payload_out))
        return {"status": "ok", "filename": recipe_path.name}

    return (
        router,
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
    )
