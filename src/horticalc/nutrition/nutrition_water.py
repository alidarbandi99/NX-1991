"""Canonical source-water normalization and volume-weighted RO mixing."""

from __future__ import annotations

from math import isclose
from typing import Dict

from .chemistry import WATER_PROFILE_KEYS
from .nutrient_conversion import element_rule, element_to_form_mg_l, hco3_from_caco3, hco3_from_kh, p2o5_from_po4
from ..validation import non_negative_float, percentage_float
from ..water_evidence import WaterValue, quantified_water


def _normalize_mg_l(values: Dict[str, float]) -> Dict[str, float]:
    return {str(key): non_negative_float(value, f"water_mg_l.{key}") for key, value in values.items()}


def normalize_water_profile(mm: Dict[str, float], water_mg_l: Dict[str, WaterValue]) -> Dict[str, float]:
    raw = quantified_water(water_mg_l)
    normalized: Dict[str, float] = {}

    def add(key: str, value: float) -> None:
        if value == 0.0:
            return
        normalized[key] = normalized.get(key, 0.0) + value

    def add_equivalent_forms(canonical: str, candidates: Dict[str, float]) -> None:
        # Multiple reporting units of the same analyte are not separate nutrient sources.
        supplied = [(key, value) for key, value in candidates.items() if key in raw]
        if not supplied:
            return
        first_key, first_value = supplied[0]
        for key, value in supplied[1:]:
            if not isclose(first_value, value, rel_tol=0.001, abs_tol=1e-9):
                raise ValueError(f"Conflicting water measurements: {first_key} and {key}; enter one analytical basis")
        add(canonical, first_value)

    simple_forms = ("SO4", "K2O", "Na2O", "CaO", "MgO")
    equivalent_keys = {"P2O5", *simple_forms}
    for key in WATER_PROFILE_KEYS:
        if key not in equivalent_keys:
            add(key, raw.get(key, 0.0))

    # Carbonate and bicarbonate are distinct measured ions. A titrated
    # alkalinity proxy represents equivalent charge, not another ion source.
    proxies = [key for key in ("CaCO3", "KH") if key in raw]
    if len(proxies) > 1 or (proxies and any(key in raw for key in ("HCO3", "CO3"))):
        raise ValueError("Enter carbonate/bicarbonate or one alkalinity basis per source")
    if proxies:
        # Keep the bicarbonate-equivalent inventory for a titrated proxy;
        # the report distinguishes this from measured bicarbonate.
        normalized["HCO3"] = (
            hco3_from_caco3(mm, raw["CaCO3"]) if proxies[0] == "CaCO3" else hco3_from_kh(mm, raw["KH"])
        )
    else:
        add("CO3", raw.get("CO3", 0.0))

    add_equivalent_forms(
        "P2O5",
        {
            "P2O5": raw.get("P2O5", 0.0),
            "PO4": p2o5_from_po4(mm, raw.get("PO4", 0.0)),
            "P": element_to_form_mg_l(mm, "P2O5", raw.get("P", 0.0)),
        },
    )

    for oxide_key in simple_forms:
        element_key = element_rule(oxide_key)[0]
        add_equivalent_forms(
            oxide_key,
            {
                oxide_key: raw.get(oxide_key, 0.0),
                element_key: element_to_form_mg_l(mm, oxide_key, raw.get(element_key, 0.0)),
            },
        )

    return normalized


def apply_osmosis_mix(water_mg_l: Dict[str, float], osmosis_percent: float) -> Dict[str, float]:
    percent = percentage_float(osmosis_percent, "osmosis_percent")
    factor = 1.0 - percent / 100.0
    if factor == 1.0:
        return dict(water_mg_l)
    return {k: float(v) * factor for k, v in water_mg_l.items()}


def mix_water_profiles(
    mm: Dict[str, float],
    well_mg_l: Dict[str, WaterValue],
    osmosis_percent: float,
    ro_mg_l: Dict[str, WaterValue] | None,
) -> Dict[str, float]:
    """Volume-weight independently normalized analyses on the same chemical basis."""
    percent = percentage_float(osmosis_percent, "osmosis_percent")
    if ro_mg_l is None:
        return apply_osmosis_mix(normalize_water_profile(mm, well_mg_l), percent)

    well = normalize_water_profile(mm, well_mg_l)
    ro = normalize_water_profile(mm, ro_mg_l)
    fraction = percent / 100.0
    return {key: (1 - fraction) * well.get(key, 0.0) + fraction * ro.get(key, 0.0) for key in well.keys() | ro.keys()}
