"""Analytical nutrient and ion inventory; no independent equilibrium model."""

from __future__ import annotations

from typing import Dict

from .chemistry import OTHER_ELEMENT_FORMS, OXIDE_ELEMENT_FORMS, OXIDE_FORM_COLS
from .nutrient_conversion import (
    _form_to_element,
    _mm,
    _n_element_to_molecule,
    _n_molecule_to_n_element,
    _oxide_to_element,
    _urea_element_to_molecule,
    _urea_molecule_to_element,
)


def _compute_nitrogen(
    mm: Dict[str, float],
    forms_mg_l: Dict[str, float],
    water_forms: Dict[str, float],
    urea_as_nh4: bool,
) -> tuple[Dict[str, float], float, float]:
    elements: Dict[str, float] = {}

    n_fert_from_nh4 = forms_mg_l.get("NH4", 0.0)
    n_fert_from_no3 = forms_mg_l.get("NO3", 0.0)
    n_fert_from_urea = forms_mg_l.get("UREA", 0.0)

    water_nh4_mg_l = water_forms.get("NH4", 0.0)
    water_no3_mg_l = water_forms.get("NO3", 0.0)

    fert_nh4_mg_l_as_nh4 = _n_element_to_molecule(n_fert_from_nh4, mm, "NH4") if n_fert_from_nh4 else 0.0
    fert_no3_mg_l_as_no3 = _n_element_to_molecule(n_fert_from_no3, mm, "NO3") if n_fert_from_no3 else 0.0
    urea_mg_l = _urea_element_to_molecule(n_fert_from_urea, mm) if n_fert_from_urea else 0.0
    urea_as_nh4_mg_l = (
        _n_element_to_molecule(n_fert_from_urea, mm, "NH4") if (urea_as_nh4 and n_fert_from_urea) else 0.0
    )
    if urea_as_nh4:
        urea_mg_l = 0.0

    nh4_mg_l_raw = water_nh4_mg_l + fert_nh4_mg_l_as_nh4 + urea_as_nh4_mg_l
    no3_mg_l_raw = water_no3_mg_l + fert_no3_mg_l_as_no3

    n_from_nh4 = _n_molecule_to_n_element(nh4_mg_l_raw, mm, "NH4") if nh4_mg_l_raw else 0.0
    n_from_no3 = _n_molecule_to_n_element(no3_mg_l_raw, mm, "NO3") if no3_mg_l_raw else 0.0
    n_from_urea = _urea_molecule_to_element(urea_mg_l, mm) if urea_mg_l else 0.0

    n_total = n_from_nh4 + n_from_no3 + n_from_urea
    elements["N_total"] = n_total
    elements["N_NH4"] = n_from_nh4
    elements["N_NO3"] = n_from_no3
    elements["N_UREA"] = n_from_urea

    return elements, nh4_mg_l_raw, no3_mg_l_raw


def _compute_oxides_and_elements(
    mm: Dict[str, float],
    forms_mg_l: Dict[str, float],
    water_forms: Dict[str, float],
    elements: Dict[str, float],
) -> Dict[str, float]:
    oxides = dict.fromkeys(OXIDE_FORM_COLS, 0.0)
    oxides["N_total"] = elements.get("N_total", 0.0)

    for form in OXIDE_FORM_COLS:
        oxides[form] = forms_mg_l.get(form, 0.0) + water_forms.get(form, 0.0)

    # Oxides from fertilizers
    for ox in OXIDE_ELEMENT_FORMS:
        mg_l = forms_mg_l.get(ox, 0.0) + water_forms.get(ox, 0.0)
        if mg_l:
            el, val = _oxide_to_element(mg_l, mm, ox)
            elements[el] = elements.get(el, 0.0) + val

    # Other forms (SO4, CO3, SiO2, Cl + traces)
    for form in OTHER_ELEMENT_FORMS:
        mg_l = forms_mg_l.get(form, 0.0) + water_forms.get(form, 0.0)
        if mg_l:
            el, val = _form_to_element(mg_l, mm, form)
            elements[el] = elements.get(el, 0.0) + val

    hco3_mg_l = forms_mg_l.get("HCO3", 0.0) + water_forms.get("HCO3", 0.0)
    if hco3_mg_l:
        elements["HCO3"] = elements.get("HCO3", 0.0) + hco3_mg_l

    return oxides


def _compute_solution_state(
    mm: Dict[str, float],
    forms_mg_l: Dict[str, float],
    water_forms: Dict[str, float],
    urea_as_nh4: bool,
) -> tuple[Dict[str, float], Dict[str, float], Dict[str, float], Dict[str, float], Dict[str, float | str]]:
    elements, nh4_mg_l_raw, no3_mg_l_raw = _compute_nitrogen(mm, forms_mg_l, water_forms, urea_as_nh4)
    oxides = _compute_oxides_and_elements(mm, forms_mg_l, water_forms, elements)
    ions_mmol, ions_meq, ion_balance = _compute_ions(
        mm,
        forms_mg_l,
        water_forms,
        elements,
        nh4_mg_l_raw,
        no3_mg_l_raw,
    )
    return elements, oxides, ions_mmol, ions_meq, ion_balance


def _compute_ion_balance(cations_sum: float, anions_sum: float) -> Dict[str, float | str]:
    denom = cations_sum + anions_sum
    raw_cbe_signed = 0.0 if denom == 0 else (cations_sum - anions_sum) / denom * 100.0
    din_signed = 0.0 if denom == 0 else (cations_sum - anions_sum) / (0.5 * denom) * 100.0

    return {
        "cations_meq_per_l": cations_sum,
        "anions_meq_per_l": anions_sum,
        "error_percent_signed": raw_cbe_signed,
        "error_percent_abs": abs(raw_cbe_signed),
        "raw_cbe_percent_signed": raw_cbe_signed,
        "raw_cbe_percent_abs": abs(raw_cbe_signed),
        "din_38402_62_percent_signed": din_signed,
        "din_38402_62_percent_abs": abs(din_signed),
        "balance_method": "non_speciated_major_ion_balance",
    }


def _compute_ions(
    mm: Dict[str, float],
    forms_mg_l: Dict[str, float],
    water_forms: Dict[str, float],
    elements: Dict[str, float],
    nh4_mg_l_raw: float,
    no3_mg_l_raw: float,
) -> tuple[Dict[str, float], Dict[str, float], Dict[str, float | str]]:
    ions_mmol: Dict[str, float] = {}
    ions_meq: Dict[str, float] = {}

    def add_ion(label: str, mg_l_val: float, mm_key: str, charge: int) -> None:
        mmol = 0.0 if mg_l_val == 0 else mg_l_val / _mm(mm, mm_key)
        ions_mmol[label] = mmol
        ions_meq[label] = mmol * charge

    # Cations
    add_ion("NH4+", nh4_mg_l_raw, "NH4", charge=+1)

    for el, charge in (("K", +1), ("Ca", +2), ("Mg", +2), ("Na", +1)):
        mg_l_el = elements.get(el, 0.0)
        if mg_l_el:
            label = f"{el}{'+' if charge > 0 else ''}{charge if charge not in (1, -1) else ''}".replace("+1", "+")
            add_ion(label, mg_l_el, el, charge)

    # Anions
    add_ion("NO3-", no3_mg_l_raw, "NO3", charge=-1)

    p_mg_l = elements.get("P", 0.0)
    if p_mg_l:
        po4_mg_l = p_mg_l * _mm(mm, "PO4") / _mm(mm, "P")
        add_ion("H2PO4-", po4_mg_l, "PO4", charge=-1)

    so4_mg_l = forms_mg_l.get("SO4", 0.0) + water_forms.get("SO4", 0.0)
    if so4_mg_l:
        add_ion("SO4^2-", so4_mg_l, "SO4", charge=-2)

    cl_mg_l = elements.get("Cl", 0.0)
    if cl_mg_l:
        add_ion("Cl-", cl_mg_l, "Cl", charge=-1)

    hco3_mg_l = forms_mg_l.get("HCO3", 0.0) + water_forms.get("HCO3", 0.0)
    if hco3_mg_l:
        add_ion("HCO3-", hco3_mg_l, "HCO3", charge=-1)
    co3_mg_l = forms_mg_l.get("CO3", 0.0) + water_forms.get("CO3", 0.0)
    if co3_mg_l:
        add_ion("CO3^2-", co3_mg_l, "CO3", charge=-2)

    cations_sum = sum(v for v in ions_meq.values() if v > 0)
    anions_sum = -sum(v for v in ions_meq.values() if v < 0)
    ion_balance = _compute_ion_balance(cations_sum, anions_sum)

    return ions_mmol, ions_meq, ion_balance
