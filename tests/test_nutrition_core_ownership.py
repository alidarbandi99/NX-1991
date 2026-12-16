"""Single ownership of scientific conversion and water-profile helpers."""

from horticalc import core
from horticalc.nutrition import nutrient_conversion, nutrition_water


def test_conversion_ownership():
    for name in ("oxide_to_element_mg_l", "augment_water_profile_with_elements"):
        assert getattr(core, name) is getattr(nutrient_conversion, name)


def test_water_ownership():
    for name in ("normalize_water_profile", "apply_osmosis_mix", "mix_water_profiles"):
        assert getattr(core, name) is getattr(nutrition_water, name)
