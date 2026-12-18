"""Source-water analytics. All ionic equivalents use the Water Laboratory molar-mass bank."""

import json
import math
from pathlib import Path

IWQI_SOURCE = "https://periodicos.ufc.br/revistacienciaagronomica/article/view/84024"
IWQI_TABLE = "https://www.mdpi.com/2073-4441/15/13/2488"
USSL_SOURCE = "https://doi.org/10.1007/s13201-018-0890-8"
FAO_SOURCE = "https://www.fao.org/4/t0234e/t0234e06.htm"
ION_SOURCE = "https://pubs.usgs.gov/wri/wri024045/htms/report2.htm"
INDEX_SOURCE = "https://www.mdpi.com/2073-4441/15/13/2488"
BALANCE_SOURCE = "https://pubs.usgs.gov/publication/sir20235139/full"
# Meireles et al. (2010), reproduced in Table 2 of IWQI_TABLE.
IWQI_BANDS = {
    "EC": ((200, 750, 1500, 3000), 0.211),
    "SAR": ((2, 3, 6, 12), 0.189),
    "Na": ((2, 3, 6, 9), 0.204),
    "Cl": ((1, 4, 7, 10), 0.194),
    "HCO3": ((1, 1.5, 4.5, 8.5), 0.202),
}
MAJOR = {"Ca": 2, "Mg": 2, "Na": 1, "K": 1, "Cl": 1, "SO4": 2, "HCO3": 1, "CO3": 2}
CLOGGING = {
    "suspended_solids": (50, 100),
    "pH": (7, 8),
    "TDS": (500, 2000),
    "Mn": (0.1, 1.5),
    "Fe": (0.1, 1.5),
    "H2S": (0.5, 2),
    "bacteria": (10000, 50000),
}


def iwqi(values):
    """A bounded result where the original open-ended class needs local calibration.

    No extrapolation or arbitrary maximum: the published tail contributes [0,35].
    """
    missing = [k for k in IWQI_BANDS if k not in values]
    result = {"source": IWQI_SOURCE, "table": IWQI_TABLE, "missing": missing}
    if missing:
        return {**result, "status": "insufficient"}
    contributions = {}
    for key, (limits, weight) in IWQI_BANDS.items():
        x = values[key]
        if x < limits[0] or x >= limits[-1]:
            lo, hi = 0.0, 35.0
        else:
            for i, (a, b) in enumerate(zip(limits, limits[1:], strict=False)):
                if a <= x < b:
                    qmin, qmax = [(85, 100), (60, 85), (35, 60)][i]
                    lo = hi = qmax - (x - a) * (qmax - qmin) / (b - a)
                    break
        contributions[key] = {"input": x, "weight": weight, "lower": lo, "upper": hi}
    low = math.fsum(r["weight"] * r["lower"] for r in contributions.values())
    high = math.fsum(r["weight"] * r["upper"] for r in contributions.values())

    def rating(x):
        return next((name for limit, name in [(85, "NR"), (70, "LR"), (55, "MR"), (40, "HR")] if x >= limit), "SR")

    return {
        **result,
        "status": "exact" if low == high else "bounded",
        "lower": low,
        "upper": high,
        "value": low if low == high else None,
        "class_lower": rating(low),
        "class_upper": rating(high),
        "contributions": contributions,
    }


def ussl(ec, sar):
    # Handbook 60 diagram, classic plotted range 100–5000 µS/cm, SAR 0–30.
    e = ec * 1000
    c = 1 + sum(e >= x for x in (250, 750, 2250))
    result = {"source": USSL_SOURCE, "EC": ec, "SAR": sar, "salinity_class": f"C{c}"}
    if not 100 <= e <= 5000 or not 0 <= sar <= 30:
        return {**result, "status": "outside_domain"}
    log = math.log10(e)
    limits = [a - b * log for a, b in ((18.87, 4.44), (31.31, 6.66), (43.75, 8.87))]
    s = 1 + sum(sar >= x for x in limits)
    return {**result, "status": "exact", "sodium_class": f"S{s}", "classification": f"C{c}–S{s}"}


def analyze_water_chemistry(values, metrics, conflicts, use, mm):
    ions = {k: values[k] * z / mm[k] for k, z in MAJOR.items() if k in values}
    for ion in ("NO3", "NH4"):
        if ion in conflicts:
            continue
        if ion in values:
            ions[ion] = values[ion] / mm[ion]
        elif ion + "_N" in values:
            ions[ion] = values[ion + "_N"] / mm["N"]
    # Sulfur reported as S is not necessarily sulfate-S; do not assume the species.
    sar = None if "SAR" in conflicts else metrics.get("SAR_calculated", values.get("SAR"))
    indices = {}
    if "Ca" in ions and "Mg" in ions and (total := ions["Ca"] + ions["Mg"]) > 0:
        indices["magnesium_hazard_percent"] = 100 * ions["Mg"] / total
        if "Na" in ions:
            indices["kelly_ratio"] = ions["Na"] / total
            if "K" in ions:
                sodium = ions["Na"] + ions["K"]
                indices["sodium_percent_including_K"] = 100 * sodium / (sodium + total)
    if "HCO3" in ions and "CO3" in ions:
        alkalinity = (ions["HCO3"] + ions["CO3"]) * mm["CaCO3"] / 2
        indices["carbonate_alkalinity_as_CaCO3"] = alkalinity
    if "CaCO3" in values:
        indices["reported_alkalinity_as_CaCO3"] = values["CaCO3"]
    if "KH" in values:
        indices["KH_as_CaCO3"] = values["KH"] * 17.848
    groups = None
    missing = [k for k in MAJOR if k not in ions]
    if not missing:
        cats = [ions["Ca"], ions["Mg"], ions["Na"] + ions["K"]]
        ans = [ions["HCO3"] + ions["CO3"], ions["SO4"], ions["Cl"]]
        ct, at = sum(cats), sum(ans)
        if ct > 0 and at > 0:
            # Piper/Stiff use conventional major groups; QA also includes quantified nitrate/ammonium.
            cbe_ct, cbe_at = ct + ions.get("NH4", 0), at + ions.get("NO3", 0)
            cbe = 100 * (cbe_ct - cbe_at) / (cbe_ct + cbe_at)
            groups = {
                "cations": cats,
                "anions": ans,
                "cation_percent": [100 * x / ct for x in cats],
                "anion_percent": [100 * x / at for x in ans],
                "major_ion_balance_percent": 100 * (ct - at) / (ct + at),
                "source": ION_SOURCE,
                "charge_balance": {
                    "percent": cbe,
                    "included": [*MAJOR, *[k for k in ("NO3", "NH4") if k in ions]],
                    "status": "review" if abs(cbe) > 10 else "within_screen",
                    "source": BALANCE_SOURCE,
                },
            }
    inputs = {k: ions[k] for k in ("Na", "Cl", "HCO3") if k in ions}
    if "ECw" in values:
        inputs["EC"] = values["ECw"] * 1000
    if sar is not None:
        inputs["SAR"] = sar
    clogging = []
    if use in ("drip", "unspecified"):
        for k, (low, high) in CLOGGING.items():
            if k in values:
                x = values[k]
                clogging.append(
                    {
                        "key": k,
                        "value": x,
                        "status": "none" if x < low else "moderate" if x <= high else "severe",
                        "limits": [low, high],
                    }
                )
    irrigation = use != "hydroponic"
    index_screening = []
    if irrigation:
        for key, threshold in (
            ("magnesium_hazard_percent", 50),
            ("kelly_ratio", 1),
            ("sodium_percent_including_K", 60),
        ):
            if key in indices:
                value = indices[key]
                index_screening.append(
                    {
                        "key": key,
                        "value": value,
                        "threshold": threshold,
                        "status": "above" if value > threshold else "boundary" if value == threshold else "below",
                    }
                )
    bases = {k: indices[k] for k in ("reported_alkalinity_as_CaCO3", "carbonate_alkalinity_as_CaCO3", "KH_as_CaCO3") if k in indices}
    alkalinity_as_caco3 = bases.get("reported_alkalinity_as_CaCO3", bases.get("carbonate_alkalinity_as_CaCO3"))
    return {
        "alkalinity_bases_mg_L_as_CaCO3": bases,
        "alkalinity_spread_mg_L_as_CaCO3": max(bases.values()) - min(bases.values()) if len(bases) > 1 else None,
        "alkalinity_meq_L": None if alkalinity_as_caco3 is None else 2 * alkalinity_as_caco3 / mm["CaCO3"],
        "scope": "independent_water_lab_report_only",
        "ions_meq_L": ions,
        "major_ion_groups": groups,
        "missing_major_ions": missing,
        "indices": indices,
        "index_screening": index_screening,
        "index_source": INDEX_SOURCE,
        "iwqi": iwqi(inputs) if irrigation else {"status": "not_applicable"},
        "ussl": ussl(values["ECw"], sar)
        if irrigation and "ECw" in values and sar is not None
        else {"status": "insufficient" if irrigation else "not_applicable"},
        "clogging": clogging,
        "clogging_missing": [k for k in CLOGGING if k not in values] if use in ("drip", "unspecified") else [],
        "clogging_source": FAO_SOURCE,
        "sar": sar,
    }


def load_molar_masses():
    return json.loads(Path(__file__).with_name("molar_masses.json").read_text(encoding="utf-8"))
