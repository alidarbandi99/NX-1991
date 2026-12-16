"""Read-only delivery projection of the single solver result. Never an execution permit."""

from __future__ import annotations

import json
from dataclasses import dataclass

from ..snapshot_identity import snapshot_fingerprint
from ..validation import non_negative_float, positive_float


@dataclass(frozen=True)
class NutritionRecipeV1:
    payload: str
    fingerprint: str

    def read(self, expected: str) -> dict:
        data = json.loads(self.payload)
        if not isinstance(data, dict) or data.get("schema") != "NutritionRecipeV1":
            raise ValueError("Unsupported nutrition recipe")
        if self.fingerprint != expected or snapshot_fingerprint(data) != expected:
            raise ValueError("Stale nutrition recipe")
        if data.get("units") != {"liters": "L", "grams": "g"} or data.get("execution") is not False:
            raise ValueError("Incompatible nutrition recipe")
        recipe = data.get("recipe")
        if not isinstance(recipe, dict) or not isinstance(recipe.get("fertilizers"), list):
            raise ValueError("Incomplete nutrition recipe")
        positive_float(recipe.get("liters"), "liters")
        for item in recipe["fertilizers"]:
            if not isinstance(item, dict) or not isinstance(item.get("name"), str) or not item["name"].strip():
                raise ValueError("Invalid fertilizer identity")
            non_negative_float(item.get("grams"), "grams")
        return recipe


def delivery_snapshot_v1(recipe, result):
    data = {
        "schema": "NutritionRecipeV1",
        "execution": False,
        "units": {"liters": "L", "grams": "g"},
        "recipe": {
            "liters": result["liters"],
            "fertilizers": result["fertilizers"],
            "ph_adjuster_names": recipe.get("ph_adjuster_names", []),
            "urea_as_nh4": recipe.get("urea_as_nh4", False),
            "inventory_uncertainty": recipe.get("inventory_uncertainty"),
        },
        "source": "solve_recipe_data",
        "solver_model": result.get("solver_model"),
        "targets_mg_per_l": result.get("targets_mg_per_l"),
        "achieved_elements_mg_per_l": result.get("achieved_elements_mg_per_l"),
    }
    return NutritionRecipeV1(json.dumps(data, allow_nan=False), snapshot_fingerprint(data))
