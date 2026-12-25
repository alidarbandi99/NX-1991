"""Input unit normalization and general laboratory interpretation of irrigation water."""

from __future__ import annotations

import math
from typing import Any

from horticalc.water_lab.narrative import describe_water
from horticalc.water_lab.thresholds import BANK, classify

# Only chemically specified species with unambiguous ionic charges.
EQUIVALENT_CHARGES = {
    "Ca": 2,
    "Mg": 2,
    "Na": 1,
    "K": 1,
    "Cl": 1,
    "HCO3": 1,
    "CO3": 2,
    "SO4": 2,
    "NO3": 1,
    "NH4": 1,
    "NO3_N": 1,
    "NH4_N": 1,
}


def normalize_water_measurements(measurements, units, canonical, mm):
    units = units or {}
    if set(units) - set(measurements):
        raise ValueError("Unit without measurement")
    normalized, original = {}, {}
    for key, raw in measurements.items():
        unit = units.get(key, canonical[key])
        value = parse_measured_value(raw, key)
        original[key] = {"value": value, "unit": unit}
        if unit == canonical[key]:
            normalized[key] = value
            continue
        if unit != "meq/L" or key not in EQUIVALENT_CHARGES:
            raise ValueError("Unsupported unit for " + key)
        factor = mm["N" if key.endswith("_N") else key] / EQUIVALENT_CHARGES[key]
        if isinstance(value, float):
            normalized[key] = value * factor
        elif isinstance(value, str) and value.startswith("<"):
            normalized[key] = "<" + repr(float(value[1:]) * factor)
        else:
            normalized[key] = value
    return normalized, original


def laboratory_water_report(values, analytics, use, screening=(), *, metrics=None, mm=None):
    """Report convention only; does not replace FAO, crop or hydroponic criteria."""
    if use == "hydroponic":
        return {"rows": [], "reference": None, "balance": None}
    ions = analytics["ions_meq_L"]
    inputs = {**ions, **{k: values[k] for k in ("ECw", "pH") if k in values}}
    if "Ca" in ions and "Mg" in ions:
        inputs["Ca_Mg"] = ions["Ca"] + ions["Mg"]
    if analytics["sar"] is not None:
        inputs["SAR"] = analytics["sar"]
    rows = []
    for rule in BANK["water_royan_rules"]:
        key = rule["key"]
        if key not in inputs:
            continue
        value = inputs[key]
        rows.append(
            {
                "key": key,
                "value": value,
                "unit": rule["unit"],
                "status": classify(value, rule["bands"]),
                "bands": rule["bands"],
                "reference": rule["source"],
            }
        )
    # Explicit measured-ion subtotal; absent K/CO3 are not treated as measured zero.
    cations = [k for k in ("Ca", "Mg", "Na", "K", "NH4") if k in ions]
    anions = [k for k in ("HCO3", "CO3", "Cl", "SO4", "NO3") if k in ions]
    balance = None
    if cations and anions:
        ct, at = sum(ions[k] for k in cations), sum(ions[k] for k in anions)
        if ct + at > 0:
            percent = 100 * (ct - at) / (ct + at)
            balance = {
                "cations": ct,
                "anions": at,
                "percent": percent,
                "included": cations + anions,
                "complete": not analytics["missing_major_ions"],
                "status": "review" if abs(percent) > 10 else "within_screen",
            }
    return {"rows": rows, "reference": "royan_water_report_examples", "balance": balance,
            "narrative_fa": describe_water(rows, analytics, balance, screening, values=values, metrics=metrics, mm=mm)}


def finite_float(value: Any, location: str) -> float:
    if isinstance(value, bool):
        raise ValueError(f"{location} must be numeric")
    try:
        numeric_value = float(value)
    except (TypeError, ValueError, OverflowError) as exc:
        raise ValueError(f"{location} must be numeric") from exc
    if not math.isfinite(numeric_value):
        raise ValueError(f"{location} must be finite")
    return numeric_value


def positive_float(value: Any, location: str) -> float:
    numeric_value = finite_float(value, location)
    if numeric_value <= 0.0:
        raise ValueError(f"{location} must be > 0 (greater than zero)")
    return numeric_value


def non_negative_float(value: Any, location: str) -> float:
    numeric_value = finite_float(value, location)
    if numeric_value < 0.0:
        raise ValueError(f"{location} must be >= 0")
    return numeric_value


def parse_measured_value(value: object, key: str) -> float | str | None:
    if value is None:
        return None
    if isinstance(value, bool):
        raise ValueError(f"Invalid value for {key}")
    if isinstance(value, str):
        token = value.strip()
        if token.casefold() in {"unknown", "not measured", "nd"}:
            return "unknown"
        if token.casefold() == "trace":
            return "Trace"
        if token.startswith("<"):
            limit = positive_float(token[1:].strip(), key)
            # Keep the existing canonical form only when it round-trips exactly.
            # The default :g format otherwise silently rounds to six digits.
            compact = f"{limit:g}"
            return "<" + (compact if float(compact) == limit else repr(limit))
    return non_negative_float(value, key)


def measurement_status(value: float | str | None) -> str:
    if value is None or value == "unknown":
        return "unknown"
    if isinstance(value, str):
        return "below_detection_limit" if value.startswith("<") else "trace"
    return "explicit_zero" if value == 0 else "reported_value"
