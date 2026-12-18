from __future__ import annotations

import math
import re
from dataclasses import dataclass
from typing import Dict, Iterable

from .validation import finite_float, non_negative_float, positive_float


@dataclass(frozen=True)
class McCleskeyParams:
    k0: tuple[float, float, float]
    A: tuple[float, float, float]
    B: float
    z: int


MCCLESKEY_PARAMS: dict[str, McCleskeyParams] = {
    "K+": McCleskeyParams(k0=(0.003046, 1.261, 40.70), A=(0.00535, 0.9316, 22.59), B=1.5, z=+1),
    "Na+": McCleskeyParams(k0=(0.003763, 0.8770, 26.23), A=(0.00027, 1.141, 32.07), B=1.7, z=+1),
    "NH4+": McCleskeyParams(k0=(0.003341, 1.285, 39.04), A=(0.00132, 0.6070, 11.19), B=0.3, z=+1),
    "Ca2+": McCleskeyParams(k0=(0.009645, 1.984, 62.28), A=(0.03174, 2.334, 132.3), B=2.8, z=+2),
    "Mg2+": McCleskeyParams(k0=(0.01068, 1.695, 57.16), A=(0.02453, 1.915, 80.50), B=2.1, z=+2),
    "Cl-": McCleskeyParams(k0=(0.003817, 1.337, 40.99), A=(0.00613, 0.9469, 22.01), B=1.5, z=-1),
    "SO4^2-": McCleskeyParams(k0=(0.01037, 2.838, 82.37), A=(0.03324, 5.889, 193.5), B=2.6, z=-2),
    "NO3-": McCleskeyParams(k0=(0.001925, 1.214, 39.90), A=(0.00118, 0.5045, 23.31), B=0.1, z=-1),
    "HCO3-": McCleskeyParams(k0=(0.000614, 0.9048, 21.14), A=(-0.00503, 0.8957, 10.97), B=0.1, z=-1),
    "CO3^2-": McCleskeyParams(k0=(-0.000326, 2.998, 64.03), A=(-0.00181, 5.542, 120.2), B=2.3, z=-2),
}

FALLBACK_LAMBDA_25: dict[str, float] = {
    "H2PO4-": 36.0,
}

ION_CARET_RE = re.compile(r"^(?P<formula>[A-Za-z0-9]+)\^(?P<charge>\d+)(?P<sign>[+-])$")
ION_SIMPLE_RE = re.compile(r"^(?P<formula>[A-Za-z0-9]+)(?P<sign>[+-])(?P<charge>\d*)$")


def parse_ion_key(label: str) -> tuple[str, int]:
    # Known canonical forms are unambiguous. Do not interpret the 2 in
    # Ca2+ or Mg2+ as a molecular subscript (or the 4 in NH4+ as charge).
    if label in MCCLESKEY_PARAMS:
        return label, MCCLESKEY_PARAMS[label].z
    match = ION_CARET_RE.match(label)
    if match:
        formula = match.group("formula")
        charge = int(match.group("charge"))
        sign = match.group("sign")
    else:
        match = ION_SIMPLE_RE.match(label)
        if not match:
            raise ValueError(f"Unknown ion format: {label}")
        formula = match.group("formula")
        charge = int(match.group("charge") or "1")
        sign = match.group("sign")

    if charge <= 0:
        raise ValueError(f"Unknown ion format: {label}")
    signed_charge = charge if sign == "+" else -charge

    if charge == 1:
        canonical = f"{formula}{sign}"
    else:
        canonical = f"{formula}{charge}{sign}" if sign == "+" else f"{formula}^{charge}{sign}"

    return canonical, signed_charge


def _poly_value(coeffs: Iterable[float], temp_c: float) -> float:
    a2, a1, a0 = coeffs
    return a2 * temp_c * temp_c + a1 * temp_c + a0


def _mccleskey_k(params: McCleskeyParams, temp_c: float, ionic_strength: float) -> float:
    k0 = _poly_value(params.k0, temp_c)
    if ionic_strength == 0:
        return k0
    sqrt_i = math.sqrt(ionic_strength)
    A = _poly_value(params.A, temp_c)
    return k0 - (A * sqrt_i) / (1 + params.B * sqrt_i)


def _ionic_strength(molalities: Dict[str, float], charges: Dict[str, int]) -> float:
    strength = 0.0
    for ion, molality in molalities.items():
        charge = charges[ion]
        strength += 0.5 * molality * (charge * charge)
    return strength


def _temp_key(temp_c: float) -> str:
    return f"{temp_c:.1f}"


def compute_ec(
    ions_mmol_per_l: dict[str, float],
    temps_c: tuple[float, ...] = (18.0, 25.0),
    density_kg_per_l: float = 1.0,
    fallback_temp_beta_per_c: float = 0.022,
    include_breakdown: bool = True,
    include_transport_numbers: bool = True,
    include_atc_to_25: bool = True,
    atc_alpha_per_c: float = 0.019,
) -> dict:
    density_kg_per_l = positive_float(density_kg_per_l, "density_kg_per_l")
    normalized_temps = tuple(finite_float(temp_c, "temperature") for temp_c in temps_c)
    # The result schema uses one decimal place for temperature keys. Refuse
    # ambiguous requests instead of silently overwriting a different result.
    if len({_temp_key(t) for t in normalized_temps}) != len(set(normalized_temps)):
        raise ValueError("Distinct EC temperatures share the same output key")
    fallback_temp_beta_per_c = finite_float(fallback_temp_beta_per_c, "fallback_temp_beta_per_c")
    atc_alpha_per_c = finite_float(atc_alpha_per_c, "atc_alpha_per_c")

    molalities: Dict[str, float] = {}
    charges: Dict[str, int] = {}
    warnings: list[str] = []
    mccleskey_ions: set[str] = set()
    fallback_ions: set[str] = set()
    ignored_ions: set[str] = set()

    for raw_ion, mmol_per_l in ions_mmol_per_l.items():
        mmol_per_l = non_negative_float(mmol_per_l, f"ions_mmol_per_l.{raw_ion}")
        if mmol_per_l == 0:
            continue
        try:
            canonical, charge = parse_ion_key(raw_ion)
        except ValueError:
            ignored_ions.add(raw_ion)
            warnings.append(f"Ion '{raw_ion}' could not be parsed and was ignored.")
            continue
        mol_per_l = mmol_per_l / 1000.0
        molality = mol_per_l / density_kg_per_l
        molalities[canonical] = molalities.get(canonical, 0.0) + molality
        if not math.isfinite(molalities[canonical]):
            raise ValueError("EC molality must be finite")
        charges[canonical] = charge

    for ion in molalities:
        if ion in MCCLESKEY_PARAMS:
            mccleskey_ions.add(ion)
            expected_charge = MCCLESKEY_PARAMS[ion].z
            if charges[ion] != expected_charge:
                warnings.append(
                    f"Ion '{ion}' has charge {charges[ion]}, expected {expected_charge}; using tabulated charge."
                )
                charges[ion] = expected_charge
        elif ion in FALLBACK_LAMBDA_25:
            fallback_ions.add(ion)
        else:
            ignored_ions.add(ion)
            warnings.append(f"Ion '{ion}' has no McCleskey or fallback parameters and was ignored.")

    ionic_strength = _ionic_strength(molalities, charges) if molalities else 0.0
    if not math.isfinite(ionic_strength):
        raise ValueError("EC ionic strength must be finite")

    contrib_mS_per_cm: Dict[str, Dict[str, float]] = {}
    transport_numbers: Dict[str, Dict[str, float]] = {}
    ec_mS_per_cm: Dict[str, float] = {}
    ec_uS_per_cm: Dict[str, float] = {}

    for temp_c in normalized_temps:
        temp_key = _temp_key(temp_c)
        total = 0.0
        contributions: Dict[str, float] = {}

        for ion, molality in molalities.items():
            if ion in mccleskey_ions:
                params = MCCLESKEY_PARAMS[ion]
                k_val = _mccleskey_k(params, temp_c, ionic_strength)
                contrib = k_val * molality
            elif ion in fallback_ions:
                lambda_25 = FALLBACK_LAMBDA_25[ion]
                if fallback_temp_beta_per_c == 0.0:
                    lambda_t = lambda_25
                else:
                    lambda_t = lambda_25 * (1 + fallback_temp_beta_per_c * (temp_c - 25.0))
                mol_per_l = molality * density_kg_per_l
                contrib = lambda_t * mol_per_l
            else:
                continue
            if not math.isfinite(contrib):
                raise ValueError("EC ion contribution must be finite")
            if contrib < 0:
                warnings.append(f"Negative EC contribution for '{ion}' at {temp_key}°C ({contrib:.6g} mS/cm).")
            contributions[ion] = contrib
            total += contrib

        if not math.isfinite(total * 1000.0):
            raise ValueError("EC result must be finite")
        ec_mS_per_cm[temp_key] = total
        ec_uS_per_cm[temp_key] = total * 1000.0
        if include_breakdown:
            contrib_mS_per_cm[temp_key] = contributions

        if include_transport_numbers:
            if total == 0.0:
                warnings.append(f"Total EC at {temp_key}°C is 0; transport numbers = 0.")
                transport_numbers[temp_key] = dict.fromkeys(contributions, 0.0)
            else:
                transport_numbers[temp_key] = {ion: value / total for ion, value in contributions.items()}

    atc: Dict[str, float] = {}
    if include_atc_to_25:
        temp_key_18 = _temp_key(18.0)
        if 18.0 in normalized_temps:
            ec18 = ec_mS_per_cm[temp_key_18]
            denom = 1 + atc_alpha_per_c * (18.0 - 25.0)
            if denom <= 0 or not math.isfinite(denom):
                warnings.append("ATC correction for 18°C requires a positive finite denominator.")
            else:
                ec25 = ec18 / denom
                if not math.isfinite(ec25 * 1000.0):
                    raise ValueError("EC temperature correction must be finite")
                atc["ec25_from_18_mS_per_cm"] = ec25
                atc["ec25_from_18_uS_per_cm"] = ec25 * 1000.0

    coverage = {
        "mccleskey_ions_used": sorted(mccleskey_ions),
        "fallback_ions_used": sorted(fallback_ions),
        "ignored_ions": sorted(ignored_ions),
    }

    return {
        "method": "McCleskey2012(Eq7-9,Table1) + VanysekCRC93(fallback)",
        "inputs": {
            "temps_c": list(normalized_temps),
            "density_kg_per_l": density_kg_per_l,
            "fallback_temp_beta_per_c": fallback_temp_beta_per_c,
            "atc_alpha_per_c": atc_alpha_per_c,
        },
        "ionic_strength_mol_per_kg": ionic_strength,
        "ec_mS_per_cm": ec_mS_per_cm,
        "ec_uS_per_cm": ec_uS_per_cm,
        "contrib_mS_per_cm": contrib_mS_per_cm if include_breakdown else {},
        "transport_numbers": transport_numbers if include_transport_numbers else {},
        "warnings": warnings,
        "coverage": coverage,
        "atc": atc,
    }


# Experimental dissolved EC25 adapted from FlahaX irrigation_ec.py (Apache-2.0).
# Copyright 2026 Flaha, Rafat A. Al Khashan. McCleskey 2012, doi:10.1016/j.gca.2011.10.031.
# Additional species only. Keep the existing analytical ion calculation unchanged.
_SPECIES_NAMES = {"Ca+2":"Ca2+","Mg+2":"Mg2+","SO4-2":"SO4^2-","CO3-2":"CO3^2-"}
_EXTRA_SPECIES = {
    "H+": McCleskeyParams((-0.01414, 5.355, 224.2), (-0.00918, 1.842, 39.23), 0.3, 1),
    "OH-": McCleskeyParams((0.003396, 2.925, 121.3), (0.00933, 0.1086, 35.9), 0.01, -1),
    "Cu+2": McCleskeyParams((0.00818, 1.939, 53.26), (0.0292, 6.745, 151.5), 8, 2),
    "Fe+2": McCleskeyParams((0.009939, 1.878, 54.8), (0.03997, 3.217, 164.5), 4, 2),
    "Fe+3": McCleskeyParams((0.02077, 4.39, 82.42), (-0.09676, 20.76, -22.18), 4, 3),
    "Mn+2": McCleskeyParams((0.01275, 2.109, 46.19), (0.1071, 9.023, 135.4), 7.6, 2),
    "Zn+2": McCleskeyParams((0.01249, 1.912, 48.2), (0.08284, 5.188, 75.73), 7, 2),
    "KSO4-": McCleskeyParams((-0.002439, 4.253, 129.7), (-0.01576, 6.21, 146.8), 1.3, -1),
    "NaSO4-": McCleskeyParams((0.002309, 5.459, 219.2), (0.01454, 5.193, 253.6), 0.5, -1),
    "HSO4-": McCleskeyParams((0.000927, 0.8337, 29.56), (0.02887, 0.873, 36.25), 7, -1),
    "NaCO3-": McCleskeyParams((0.00336, 3.845, 89.51), (0.00061, 6.387, 141.7), 2, -1),
}
# Pethybridge et al., doi:10.1007/s10953-005-9003-z, Table III.
# FlahaX conductivity_mccleskey2012.json fit, commit 329c1f2f6a3be0111a9470dced082f799d1f300d.
_PHOSPHATE_25 = {
    "H2PO4-": (31.73003871836935, 35.926250844829724, 1.5),
    "HPO4-2": (109.66888196632331, 238.88806889506296, 1.5),
}


def dissolved_ec25(state, charges):
    """Use the existing equilibrium solution before solids allocation, without another solve."""
    strength = state.ionic_strength
    root = math.sqrt(strength)
    contributions, missing = {}, {}
    for name, amount in state.species.items():
        charge = charges[name]
        if not charge or amount <= 1e-12:
            continue
        row = MCCLESKEY_PARAMS.get(_SPECIES_NAMES.get(name, name)) or _EXTRA_SPECIES.get(name)
        if row:
            coefficient = _mccleskey_k(row, 25.0, strength)
        elif name in _PHOSPHATE_25 and strength <= 0.013955009630132749:
            base, slope, factor = _PHOSPHATE_25[name]
            coefficient = base - slope * root / (1 + factor * root)
        else:
            missing[name] = abs(charge) * amount
            continue
        if not math.isfinite(coefficient) or coefficient < 0:
            return {"status": "unsupported_coefficient", "species": name}
        contributions[name] = coefficient * amount
    subtotal = math.fsum(contributions.values())
    # Assumed conductivity per unit charge, not a physical guarantee.
    allowance = math.fsum({"H2PO4-": 36.0, "HPO4-2": 57.0}.get(k, 80.0) * v for k, v in missing.items())
    if not math.isfinite(subtotal + allowance):
        return {"status": "unsupported_range"}
    return {
        "status": "experimental_range" if missing else "experimental_estimate",
        "basis": "dissolved_before_phase_allocation_25C",
        "ec25_ms_cm": None if missing else subtotal,
        "assumption_range_ms_cm": [subtotal, subtotal + allowance],
        "missing_charge_eq_per_kg": missing,
        "contributions_ms_cm": contributions,
    }
