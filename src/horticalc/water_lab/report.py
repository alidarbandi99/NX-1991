"""Input unit normalization and general laboratory interpretation of irrigation water."""

from horticalc.science_reference.lab_bands import BANK, classify
from horticalc.validation import parse_measured_value as parse_water_value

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
        value = parse_water_value(raw, key)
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


def laboratory_water_report(values, analytics, use):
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
    return {"rows": rows, "reference": "royan_water_report_examples", "balance": balance}
