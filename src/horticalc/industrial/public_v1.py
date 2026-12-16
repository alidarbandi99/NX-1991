"""Preparation review only. The caller retains its original calculation."""

from ..nutrition.public_v1 import NutritionRecipeV1
from ..stock_acid import AcidProduct as AcidProduct
from ..stock_compatibility import CHELATES as CHELATES
from ..stock_compatibility import METAL_SALTS as METAL_SALTS
from ..stock_compatibility import metal_form as metal_form
from ..stock_delivery_balance import dilute_stock_water as dilute_stock_water
from ..stock_models import StockSettings as StockSettings
from ..stock_models import StockWater as StockWater
from ..stock_models import migrate_stock_settings as migrate_stock_settings
from ..stock_solutions import plan_stock_solutions


def review_recipe_v1(snapshot: NutritionRecipeV1, expected: str, water, settings, fertilizers, mm, **options):
    if not isinstance(snapshot, NutritionRecipeV1):
        raise ValueError("Expected NutritionRecipeV1")
    recipe = snapshot.read(expected)
    if any(entry["name"] not in fertilizers for entry in recipe["fertilizers"]):
        raise ValueError("Unknown preparation material")
    return plan_stock_solutions(recipe, water, settings, fertilizers, mm, **options)
