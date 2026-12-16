"""Version 1: analysis interface. Preserve provider validation, units and errors."""

from ..ec import compute_ec
from ..measured_water import shrink_bracket
from ..nutrient_diagnostics import normalize_nutrient_bounds
from ..nutrition_calculation import compute_solution
from ..nutrition_water import normalize_water_profile

__all__ = ["compute_ec", "compute_solution", "normalize_nutrient_bounds", "normalize_water_profile", "shrink_bracket"]
