"""Local, versioned crop data, packaged with the offline runtime."""
import json
from copy import deepcopy
from importlib.resources import files

_BANK = json.loads(files("horticalc.science_reference.climate_core").joinpath("climate_reference_bank.json").read_text(encoding="utf-8"))

_CATALOG = frozenset(_BANK.get("crop_catalog", _BANK["greenhouse_climate_profiles"]))


def supports_crop(crop: str) -> bool:
    return crop in _CATALOG


def reference_bank():
    return deepcopy(_BANK)

def classify(value, limits):
    if value is None:
        return None
    return "below" if value < limits["min"] else "above" if value > limits["max"] else "within"

def profile(crop):
    if crop not in _BANK["greenhouse_climate_profiles"]:
        raise ValueError("Select a supported crop")
    return deepcopy(_BANK["greenhouse_climate_profiles"][crop])
