"""Compatibility entry points for the original recipe calculation API."""

from __future__ import annotations

from pathlib import Path

from .nutrition.chemistry import Fertilizer as Fertilizer
from .nutrition.data_io import load_fertilizers as load_fertilizers
from .nutrition.data_io import load_molar_masses as load_molar_masses
from .nutrition.data_io import load_recipe as load_recipe
from .nutrition.data_io import load_water_profile_data as load_water_profile_data
from .nutrition.data_io import resolve_recipe_water as resolve_recipe_water
from .nutrition.data_io import saved_recipe_water as saved_recipe_water
from .nutrition.nutrition_calculation import ALLOWED_TARGET_KEYS as ALLOWED_TARGET_KEYS
from .nutrition.nutrition_calculation import COMP_COLS as COMP_COLS
from .nutrition.nutrition_calculation import CalcResult as CalcResult
from .nutrition.nutrition_calculation import Dict as Dict
from .nutrition.nutrition_calculation import WaterValue as WaterValue
from .nutrition.nutrition_calculation import _compute_ion_balance as _compute_ion_balance
from .nutrition.nutrition_calculation import _compute_ions as _compute_ions
from .nutrition.nutrition_calculation import _compute_nitrogen as _compute_nitrogen
from .nutrition.nutrition_calculation import _compute_oxides_and_elements as _compute_oxides_and_elements
from .nutrition.nutrition_calculation import _compute_solution_state as _compute_solution_state
from .nutrition.nutrition_calculation import _form_to_element as _form_to_element
from .nutrition.nutrition_calculation import _mm as _mm
from .nutrition.nutrition_calculation import _n_element_to_molecule as _n_element_to_molecule
from .nutrition.nutrition_calculation import _n_molecule_to_n_element as _n_molecule_to_n_element
from .nutrition.nutrition_calculation import _normalize_mg_l as _normalize_mg_l
from .nutrition.nutrition_calculation import _oxide_to_element as _oxide_to_element
from .nutrition.nutrition_calculation import _urea_element_to_molecule as _urea_element_to_molecule
from .nutrition.nutrition_calculation import _urea_molecule_to_element as _urea_molecule_to_element
from .nutrition.nutrition_calculation import apply_osmosis_mix as apply_osmosis_mix
from .nutrition.nutrition_calculation import augment_water_profile_with_elements as augment_water_profile_with_elements
from .nutrition.nutrition_calculation import compute_sluijsmann as compute_sluijsmann
from .nutrition.nutrition_calculation import compute_solution as compute_solution
from .nutrition.nutrition_calculation import dataclass as dataclass
from .nutrition.nutrition_calculation import evidence_status as evidence_status
from .nutrition.nutrition_calculation import field as field
from .nutrition.nutrition_calculation import isclose as isclose
from .nutrition.nutrition_calculation import isfinite as isfinite
from .nutrition.nutrition_calculation import mix_water_profiles as mix_water_profiles
from .nutrition.nutrition_calculation import non_negative_float as non_negative_float
from .nutrition.nutrition_calculation import normalize_water_profile as normalize_water_profile
from .nutrition.nutrition_calculation import oxide_to_element_mg_l as oxide_to_element_mg_l
from .nutrition.nutrition_calculation import positive_float as positive_float
from .nutrition.nutrition_calculation import unique_strings as unique_strings
from .nutrition.nutrition_calculation import validate_assay_mass as validate_assay_mass
from .nutrition.nutrition_calculation import validate_water_values as validate_water_values
from .nutrition.nutrition_calculation import water_data_state as water_data_state
from .paths import resolve_water_profile_name as resolve_water_profile_name
from .paths import resolve_water_profile_path as resolve_water_profile_path


def run_recipe(recipe_path: Path, water_profile_path: Path | None = None) -> dict:
    recipe = load_recipe(recipe_path)
    ferts = load_fertilizers()
    mm = load_molar_masses()

    water_profile, frozen = resolve_recipe_water(recipe, water_profile_path=water_profile_path, allow_recipe_path=True)
    override = None if frozen else recipe.get("osmosis_percent")
    osmosis_percent = float(water_profile.get("osmosis_percent", 0.0) if override is None else override)
    water = water_profile.get("mg_per_l") or {}

    res = compute_solution(
        recipe, ferts, mm, water, osmosis_percent=osmosis_percent, ro_water_mg_l=water_profile.get("ro_mg_per_l")
    )
    return res.to_dict()


def solve_recipe(
    recipe_path: Path,
    water_profile_path: Path | None = None,
    solver_config_overrides: dict | None = None,
) -> dict:
    from .nutrition.solver import solve_recipe as run_solver

    result = run_solver(
        recipe_path,
        water_profile_path=water_profile_path,
        solver_config_overrides=solver_config_overrides,
    )
    return result.to_dict()
