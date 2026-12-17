"""Nutrition input and catalogue resolution for the HTTP boundary."""

from __future__ import annotations

from typing import Dict

from fastapi import HTTPException

from api.nutrition.payload_v1 import RecipeRequest
from horticalc.nutrition.stock_models import StockSettings
from horticalc.nutrition.data_io import convert_catalogue_references, migrate_recipe_references, saved_recipe_water
from horticalc.nutrition.material_quality import active_catalogue_reference_map
from horticalc.nutrition.public_v1 import calculation_identity_v1
from horticalc.nutrition.paths import resolve_layered_yaml_path, shipped_water_profiles_dir
from horticalc.nutrition.water_evidence import WaterValue


def create_input_resolver(
    *,
    ensure_initialized,
    materials,
    masses,
    portable_layout,
    validated_water_mg_l,
    validated_osmosis_percent,
    yaml_filename,
    load_water_profile_data,
    stock_settings,
):
    def _resolve_active_catalogue_references(recipe: dict) -> dict:
        """Accept stable catalogue IDs and legacy names at the public API boundary."""
        ensure_initialized()
        try:
            if any(material.catalogue_id for material in materials().values()):
                return convert_catalogue_references(recipe, materials(), restore=True)
            mapping = active_catalogue_reference_map(materials())
            return migrate_recipe_references(recipe, mapping, {}, materials())
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc


    def _calculation_inputs(
        payload: RecipeRequest,
    ) -> tuple[dict, dict[str, WaterValue], float, dict[str, WaterValue] | None]:
        water_mg_l: Dict[str, WaterValue] = {}
        osmosis_percent = 0.0
        ro_mg_per_l = None
        if payload.water_profile and payload.water_profile_name and payload.water_profile != payload.water_profile_name:
            raise HTTPException(status_code=400, detail="Conflicting saved water profile references")
        water_reference = payload.water_profile_name or payload.water_profile
        if water_reference and (payload.water_mg_l is not None or payload.ro_mg_per_l is not None):
            raise HTTPException(status_code=400, detail="Choose a saved water profile or inline water analysis")
        frozen = saved_recipe_water(payload.model_dump())
        if frozen is not None:
            water_mg_l = validated_water_mg_l(frozen["mg_per_l"])
            ro = frozen.get("ro_mg_per_l")
            ro_mg_per_l = validated_water_mg_l(ro) if ro is not None else None
            osmosis_percent = validated_osmosis_percent(frozen.get("osmosis_percent"))
        elif water_reference:
            layout = portable_layout()
            profile_path = resolve_layered_yaml_path(
                yaml_filename(water_reference),
                layout.water_profiles,
                shipped_water_profiles_dir(layout.root),
            )
            if not profile_path.exists():
                raise HTTPException(status_code=404, detail="Water profile not found")
            try:
                profile = load_water_profile_data(profile_path)
            except ValueError as exc:
                raise HTTPException(status_code=400, detail=str(exc)) from exc
            mg_per_l = profile["mg_per_l"]
            ro_mg_per_l = profile.get("ro_mg_per_l")
            water_mg_l = validated_water_mg_l(mg_per_l)
            override = payload.osmosis_percent
            osmosis_percent = validated_osmosis_percent(profile.get("osmosis_percent") if override is None else override)

        recipe = {
            "liters": payload.liters,
            "solution_chemistry": payload.solution_chemistry,
            "inventory_uncertainty": payload.inventory_uncertainty,
            "fertilizers": [entry.model_dump() for entry in payload.fertilizers],
            "ph_adjuster_names": payload.ph_adjuster_names,
            "urea_as_nh4": payload.urea_as_nh4,
        }
        return _resolve_active_catalogue_references(recipe), water_mg_l, osmosis_percent, ro_mg_per_l


    def _nutrition_stock_settings(settings: StockSettings) -> StockSettings:
        """Resolve catalogue identities once at the nutrition/stock API boundary."""
        resolved = _resolve_active_catalogue_references({"stock_solution": settings.model_dump()})
        return stock_settings(**resolved["stock_solution"])


    def _resolved_identity(recipe, water_mg_l, osmosis_percent, ro_mg_per_l):
        return calculation_identity_v1(
            recipe,
            {"mg_per_l": water_mg_l, "osmosis_percent": osmosis_percent, "ro_mg_per_l": ro_mg_per_l},
            materials(),
            masses(),
        )

    return _resolve_active_catalogue_references, _calculation_inputs, _nutrition_stock_settings, _resolved_identity
