"""Canonical nutrient species, oxide and elemental mass conversions."""

from __future__ import annotations

from typing import Dict, Tuple

from .chemistry import FORM_ELEMENT_RULES, N_MOLECULE_FORMS, OXIDE_ELEMENT_FORMS, OXIDE_ELEMENT_RULES


def _mm(mm: Dict[str, float], key: str) -> float:
    if key not in mm:
        raise KeyError(f"Molar mass missing for '{key}' (data/nutrition/molar_masses.yml)")
    return float(mm[key])


CACO3_MG_L_PER_DKH = 17.848


def element_rule(form: str) -> Tuple[str, float]:
    return OXIDE_ELEMENT_RULES[form] if form in OXIDE_ELEMENT_RULES else FORM_ELEMENT_RULES[form]


def element_to_form_mg_l(mm: Dict[str, float], form: str, element_mg_l: float) -> float:
    """Inverse of the shared elemental conversion, with the same mass basis."""
    if element_mg_l == 0.0:
        return 0.0
    element_key, multiplier = element_rule(form)
    return element_mg_l * _mm(mm, form) / (multiplier * _mm(mm, element_key))


def p2o5_from_po4(mm: Dict[str, float], mg_l_po4: float) -> float:
    if mg_l_po4 == 0.0:
        return 0.0
    mg_l_p = mg_l_po4 * _mm(mm, "P") / _mm(mm, "PO4")
    return element_to_form_mg_l(mm, "P2O5", mg_l_p)


def hco3_from_caco3(mm: Dict[str, float], mg_l_caco3: float) -> float:
    if mg_l_caco3 == 0.0:
        return 0.0
    equiv_weight_caco3 = _mm(mm, "CaCO3") / 2.0
    return mg_l_caco3 * _mm(mm, "HCO3") / equiv_weight_caco3


def hco3_from_kh(mm: Dict[str, float], dkh: float) -> float:
    if dkh == 0.0:
        return 0.0
    mg_l_caco3 = dkh * CACO3_MG_L_PER_DKH
    return hco3_from_caco3(mm, mg_l_caco3)


def _oxide_to_element(mg_l_oxide: float, mm: Dict[str, float], oxide: str) -> Tuple[str, float]:
    try:
        element, multiplier = OXIDE_ELEMENT_RULES[oxide]
    except KeyError as exc:
        raise ValueError(f"Unsupported oxide: {oxide}") from exc
    return element, mg_l_oxide * (multiplier * _mm(mm, element)) / _mm(mm, oxide)


def oxide_to_element_mg_l(mm: Dict[str, float], oxide_key: str, mg_l: float) -> Tuple[str, float]:
    mg_l_oxide = float(mg_l)
    if oxide_key in OXIDE_ELEMENT_FORMS:
        return _oxide_to_element(mg_l_oxide, mm, oxide_key)
    return _form_to_element(mg_l_oxide, mm, oxide_key)


def augment_water_profile_with_elements(mm: Dict[str, float], water_profile: Dict[str, float]) -> Dict[str, float]:
    augmented = dict(water_profile)
    for oxide_key in OXIDE_ELEMENT_FORMS + ("SO4",):
        mg_l_oxide = float(water_profile.get(oxide_key, 0.0))
        if mg_l_oxide == 0.0:
            continue
        element_key, mg_l_element = oxide_to_element_mg_l(mm, oxide_key, mg_l_oxide)
        augmented[element_key] = mg_l_element
        if oxide_key == "P2O5":
            augmented["PO4"] = mg_l_oxide * (2 * _mm(mm, "PO4")) / _mm(mm, "P2O5")
    return augmented


def _form_to_element(mg_l: float, mm: Dict[str, float], form: str) -> Tuple[str, float]:
    try:
        element, multiplier = FORM_ELEMENT_RULES[form]
    except KeyError as exc:
        raise ValueError(f"Unsupported form: {form}") from exc
    return element, mg_l * (multiplier * _mm(mm, element)) / _mm(mm, form)


def _validate_n_form(molecule: str) -> None:
    if molecule not in N_MOLECULE_FORMS:
        raise ValueError(molecule)


def _n_molecule_to_n_element(mg_l_molecule: float, mm: Dict[str, float], molecule: str) -> float:
    _validate_n_form(molecule)
    return mg_l_molecule * _mm(mm, "N") / _mm(mm, molecule)


def _n_element_to_molecule(mg_l_n: float, mm: Dict[str, float], molecule: str) -> float:
    _validate_n_form(molecule)
    return mg_l_n * _mm(mm, molecule) / _mm(mm, "N")


def _urea_element_to_molecule(mg_l_n: float, mm: Dict[str, float]) -> float:
    return mg_l_n * _mm(mm, "UREA") / (2 * _mm(mm, "N"))


def _urea_molecule_to_element(mg_l_urea: float, mm: Dict[str, float]) -> float:
    return mg_l_urea * (2 * _mm(mm, "N")) / _mm(mm, "UREA")
