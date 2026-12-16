from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Dict

from ..water_species import ALLOWED_WATER_KEYS as ALLOWED_WATER_KEYS
from ..water_species import OXIDE_FERTILIZER_COLS as OXIDE_FERTILIZER_COLS
from ..water_species import TRACE_ELEMENT_KEYS as TRACE_ELEMENT_KEYS


@dataclass(frozen=True)
class Fertilizer:
    name: str
    liquid: bool
    weight_factor: float
    # composition fractions (mass fraction, e.g. 0.14 = 14%)
    comp: Dict[str, float]
    solver_max_dose_per_l: float | None = None
    chemistry_identity: dict[str, Any] | None = None
    family_id: str | None = None
    label_source: str | None = None
    catalogue_id: str | None = None
    catalogue_aliases: tuple[str, ...] = ()


N_FERTILIZER_FORM_COLS = ("NO3", "NH4", "UREA")
OTHER_FERTILIZER_FORM_COLS = ("SO4", "Cl", "CO3", "HCO3", "SiO2")

COMP_COLS: list[str] = [
    *N_FERTILIZER_FORM_COLS,
    *OXIDE_FERTILIZER_COLS,
    *OTHER_FERTILIZER_FORM_COLS,
    *TRACE_ELEMENT_KEYS,
]

OXIDE_FORM_COLS: list[str] = [
    *OXIDE_FERTILIZER_COLS,
    "SO4",
    *TRACE_ELEMENT_KEYS,
    "Cl",
    "CO3",
    "HCO3",
    "SiO2",
]

WATER_PROFILE_KEYS: list[str] = [
    "NH4",
    "NO3",
    *OXIDE_FERTILIZER_COLS,
    "SO4",
    "Cl",
    "SiO2",
    "HCO3",
    *TRACE_ELEMENT_KEYS,
]

OXIDE_TOTAL_KEYS = [
    "N_NH4",
    "N_NO3",
    "N_UREA",
    *OXIDE_FERTILIZER_COLS,
    "SO4",
    "Cl",
    *TRACE_ELEMENT_KEYS,
    "CO3",
    "SiO2",
]


ALLOWED_TARGET_KEYS = {
    "N_total",
    "N_NH4",
    "N_NO3",
    "N_UREA",
    "P",
    "K",
    "Ca",
    "Mg",
    "S",
    *TRACE_ELEMENT_KEYS,
    "Si",
    "Cl",
    "Na",
    "HCO3",
}

N_FORM_KEYS = {"N_NH4", "N_NO3", "N_UREA"}
FERTILIZER_N_FORM_OUTPUT_KEYS = {
    "NH4": "N_NH4",
    "NO3": "N_NO3",
    "UREA": "N_UREA",
}

OXIDE_ELEMENT_RULES: dict[str, tuple[str, float]] = {
    "P2O5": ("P", 2.0),
    "K2O": ("K", 2.0),
    "CaO": ("Ca", 1.0),
    "MgO": ("Mg", 1.0),
    "Na2O": ("Na", 2.0),
}

FORM_ELEMENT_RULES: dict[str, tuple[str, float]] = {
    "SO4": ("S", 1.0),
    "CO3": ("C", 1.0),
    "SiO2": ("Si", 1.0),
    "Cl": ("Cl", 1.0),
    "Fe": ("Fe", 1.0),
    "Mn": ("Mn", 1.0),
    "Cu": ("Cu", 1.0),
    "Zn": ("Zn", 1.0),
    "B": ("B", 1.0),
    "Mo": ("Mo", 1.0),
}

N_MOLECULE_FORMS: tuple[str, ...] = ("NH4", "NO3")
OXIDE_ELEMENT_FORMS: tuple[str, ...] = tuple(OXIDE_ELEMENT_RULES)
OTHER_ELEMENT_FORMS: tuple[str, ...] = tuple(FORM_ELEMENT_RULES)
DEFAULT_PORTFOLIO_MACRO_KEYS = ("P", "K", "Ca", "Mg", "Si")
DEFAULT_PORTFOLIO_MICRO_KEYS = TRACE_ELEMENT_KEYS
