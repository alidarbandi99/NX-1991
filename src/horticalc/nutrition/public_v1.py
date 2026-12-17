"""Read-only delivery projection of the single solver result. Never an execution permit."""

from __future__ import annotations

import json
from dataclasses import dataclass

from .. import __version__
from .chemistry import material_fingerprint
from ..snapshot_identity import snapshot_fingerprint
from ..units import CANONICAL_LIQUID_DOSE_UNIT, CANONICAL_SOLID_DOSE_UNIT
from ..validation import non_negative_float, positive_float


def calculation_identity_v1(recipe, water, materials, molar_masses):
    """Bind a manual calculation to the resolved input bank, without granting permission."""
    active = {
        "fertilizers": [{**row, "name": row["name"].strip()} for row in recipe["fertilizers"] if row["grams"] > 0]
    }
    for row in active["fertilizers"]:
        if row["name"] not in materials:
            raise KeyError(f"Unknown fertilizer in recipe: {row['name']}")
    evidence = {
        "engine": __version__,
        "recipe": recipe,
        "inputs": _inputs(active, water, materials),
        "molar_masses": snapshot_fingerprint(molar_masses),
    }
    return {"schema_version": 1, "input_fingerprint": snapshot_fingerprint(evidence)}


@dataclass(frozen=True)
class NutritionRecipeV1:
    payload: str
    fingerprint: str

    def read(self, expected: str, *, water=None, materials=None) -> dict:
        if not isinstance(self.payload, str):
            raise ValueError("Invalid nutrition payload")
        data = json.loads(self.payload)
        if not isinstance(data, dict) or data.get("schema") != "NutritionRecipeV1":
            raise ValueError("Unsupported nutrition recipe")
        if self.fingerprint != expected or snapshot_fingerprint(data) != expected:
            raise ValueError("Stale nutrition recipe")
        if data.get("units") != _units() or data.get("execution") is not False:
            raise ValueError("Incompatible nutrition recipe")
        recipe = data.get("recipe")
        if not isinstance(recipe, dict) or not isinstance(recipe.get("fertilizers"), list):
            raise ValueError("Incomplete nutrition recipe")
        if data.get("source") != "solve_recipe_data" or data.get("engine") != __version__:
            raise ValueError("Incompatible nutrition provenance")
        if set(recipe) != {"liters", "fertilizers", "ph_adjuster_names", "urea_as_nh4", "inventory_uncertainty"}:
            raise ValueError("Unexpected nutrition recipe fields")
        if not isinstance(recipe["urea_as_nh4"], bool):
            raise ValueError("Invalid urea basis")
        roles = recipe["ph_adjuster_names"]
        if not isinstance(roles, list) or not all(isinstance(name, str) and name.strip() for name in roles):
            raise ValueError("Invalid acid roles")
        if not isinstance(recipe.get("liters"), (int, float)):
            raise ValueError("Invalid volume")
        positive_float(recipe.get("liters"), "liters")
        for item in recipe["fertilizers"]:
            if not isinstance(item, dict) or not isinstance(item.get("name"), str) or not item["name"].strip():
                raise ValueError("Invalid fertilizer identity")
            if not isinstance(item.get("grams"), (int, float)):
                raise ValueError("Invalid dose")
            non_negative_float(item.get("grams"), "grams")
        if (water is not None or materials is not None) and (
            water is None or materials is None or data.get("inputs") != _inputs(recipe, water, materials)
        ):
            raise ValueError("Stale preparation inputs")
        return recipe


def _inputs(recipe, water, materials):
    assays = {}
    for entry in recipe["fertilizers"]:
        name = entry["name"]
        if name not in materials:
            raise ValueError("Unknown preparation material")
        material = materials[name]
        assays[name] = {
            "fingerprint": material_fingerprint(material),
            "dose_unit": CANONICAL_LIQUID_DOSE_UNIT if material.liquid else CANONICAL_SOLID_DOSE_UNIT,
        }
    return {"water": snapshot_fingerprint(water), "materials": assays}


def _units():
    return {
        "volume": "L",
        "concentration": "mg/L",
        "solid": CANONICAL_SOLID_DOSE_UNIT,
        "liquid": CANONICAL_LIQUID_DOSE_UNIT,
    }


def delivery_snapshot_v1(recipe, result, *, water=None, materials=None):
    diagnostics = result.get("nutrient_diagnostics") or {}
    data = {
        "schema": "NutritionRecipeV1",
        "execution": False,
        "units": _units(),
        "evidence": {
            "water": diagnostics.get("water_evidence"),
            "water_blend": diagnostics.get("water_blend"),
            "feasibility": diagnostics.get("feasibility"),
            "unknown_water_targets": diagnostics.get("unknown_water_targets"),
            "inventory_uncertainty": diagnostics.get("inventory_uncertainty"),
        },
        "recipe": {
            "liters": result["liters"],
            "fertilizers": result["fertilizers"],
            "ph_adjuster_names": recipe.get("ph_adjuster_names", []),
            "urea_as_nh4": recipe.get("urea_as_nh4", False),
            "inventory_uncertainty": recipe.get("inventory_uncertainty"),
        },
        "source": "solve_recipe_data",
        "engine": __version__,
        "solver_model": result.get("solver_model"),
        "targets_mg_per_l": result.get("targets_mg_per_l"),
        "achieved_elements_mg_per_l": result.get("achieved_elements_mg_per_l"),
    }
    if water is not None or materials is not None:
        if water is None or materials is None:
            raise ValueError("Incomplete preparation inputs")
        data["inputs"] = _inputs(data["recipe"], water, materials)
    return NutritionRecipeV1(json.dumps(data, allow_nan=False), snapshot_fingerprint(data))
