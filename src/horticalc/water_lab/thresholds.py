"""Irrigation water screening. No automatic dosing or soil input."""

import json
import math
from pathlib import Path

BANK = json.loads(Path(__file__).with_name("water_threshold_bank.json").read_text(encoding="utf-8"))
LABEL = {
    "low": "کمتر از حد بحرانی/مرجع",
    "adequate": "در بازه کفایت",
    "high": "بالا / بیشبود نسبت به مرجع",
    "none": "بدون محدودیت در این راهنما",
    "moderate": "محدودیت خفیف تا متوسط",
    "severe": "محدودیت شدید",
    "restriction": "دارای محدودیت",
    "fresh": "شیرین",
    "slightly_saline": "کمی شور تا مرزی",
    "brackish": "لب‌شور",
    "saline": "شور",
    "very_saline": "بسیار شور",
    "hyper_saline": "فوق شور",
    "rsc_low": "پایین‌تر از حد هشدار RSC",
    "rsc_marginal": "مرزی؛ نیازمند بررسی",
    "rsc_high": "خطر بالای کربنات باقیمانده",
    "acidic": "اسیدی",
    "alkaline": "قلیایی",
    "non_saline": "غیرشور",
}


def classify(value, bands):
    for band in bands:
        limit = band["max"]
        if limit is None or value < limit or (band["inclusive"] and value == limit):
            return band["status"]
    raise ValueError("Invalid bands")


def band_text(bands):
    out = []
    lower = None
    prev_inclusive = False
    for band in bands:
        hi = band["max"]
        lower_label = "" if lower is None else ("بیشتر از " if prev_inclusive else "از ") + f"{lower:g}"
        h = "" if hi is None else ("تا و شامل " if band["inclusive"] else "کمتر از ") + f"{hi:g}"
        out.append(" ".join(x for x in (lower_label, h) if x) + " : " + LABEL[band["status"]])
        lower = hi
        prev_inclusive = band["inclusive"]
    return "؛ ".join(out)


def water_thresholds(report):
    if (
        not isinstance(report, dict)
        or set(report) - {"measurements", "irrigation"}
        or not isinstance(report.get("measurements"), dict)
    ):
        raise ValueError("Invalid independent irrigation water report")
    irrigation = report.get("irrigation")
    if irrigation not in (None, "surface", "sprinkler", "drip"):
        raise ValueError("Unknown irrigation type")
    units = {
        "ECw": "dS/m",
        "TDS": "mg/L",
        "pH": "pH",
        "B": "mg/L",
        "NO3_N": "mg/L",
        "Cl": "meq/L",
        "Na": "meq/L",
        "Ca": "meq/L",
        "Mg": "meq/L",
        "HCO3": "meq/L",
        "CO3": "meq/L",
        "SAR": "ratio",
    }
    vals = {}
    for k, row in report["measurements"].items():
        if (
            k not in units
            or not isinstance(row, dict)
            or row.get("unit") != units[k]
            or type(row.get("value")) not in (int, float)
            or not math.isfinite(row["value"])
            or row["value"] < 0
        ):
            raise ValueError("Invalid water measurement: " + k)
        if k == "pH" and row["value"] > 14:
            raise ValueError("Invalid pH")
        vals[k] = row["value"]
    if not vals:
        raise ValueError("No water measurements")
    metrics = {}
    if all(k in vals for k in ("Na", "Ca", "Mg")) and vals["Ca"] + vals["Mg"] > 0:
        sar = vals["Na"] / math.sqrt((vals["Ca"] + vals["Mg"]) / 2)
        metrics["SAR_calculated"] = sar
        if "SAR" in vals and not math.isclose(vals["SAR"], sar, rel_tol=0.03, abs_tol=0.1):
            metrics["SAR_conflict"] = True
            vals.pop("SAR")
        else:
            vals["SAR"] = sar
    if all(k in vals for k in ("CO3", "HCO3", "Ca", "Mg")):
        metrics["RSC_meq_L"] = vals["CO3"] + vals["HCO3"] - vals["Ca"] - vals["Mg"]
    results = []

    def add(k, value, unit, status, source, bands=None):
        results.append(
            {
                "key": k,
                "value": value,
                "unit": unit,
                "status": status,
                "status_fa": LABEL.get(status, status),
                "source": BANK["sources"][source]["url"],
                "ranges_fa": band_text(bands) if bands else None,
            }
        )

    for r in BANK["water_rules"]:
        k = r["key"]
        if k in vals and (not r.get("irrigation") or r["irrigation"] == irrigation):
            add(k, vals[k], r["unit"], classify(vals[k], r["bands"]), r["source"], r["bands"])
    if "RSC_meq_L" in metrics:
        r = BANK["water_rsc"]
        value = metrics["RSC_meq_L"]
        add("RSC", value, r["unit"], classify(value, r["bands"]), r["source"], r["bands"])
    if "ECw" in vals:
        add(
            "ECw_iran_historical",
            vals["ECw"],
            "dS/m",
            classify(vals["ECw"], BANK["water_iran_ec"]),
            "fao_water_iran",
            BANK["water_iran_ec"],
        )
    if "pH" in vals:
        add("pH", vals["pH"], "pH", "در بازه معمول" if 6.5 <= vals["pH"] <= 8.4 else "خارج از بازه معمول", "fao_water")
    if "SAR" in vals and "ECw" in vals and vals["SAR"] <= 40:
        for maxsar, good, bad in BANK["water_infiltration"]:
            if vals["SAR"] <= maxsar:
                ec = vals["ECw"]
                add(
                    "infiltration",
                    ec,
                    "dS/m",
                    "none" if ec > good else "severe" if ec < bad else "moderate",
                    "fao_water",
                )
                metrics["infiltration_ec_limits"] = [bad, good]
                break
    return {
        "results": results,
        "metrics": metrics,
        "manual_transfer_only": True,
        "scope": "irrigation_water_only",
        "iran_lab_comparison": [
            {"practice": x["practice"], "source": BANK["sources"][x["source"]]["url"]}
            for x in BANK["iran_lab_comparison"]
        ],
        "limitations_fa": [
            "حدود آب آبیاری بر عصاره خاک یا محلول غذایی اعمال نمی‌شود.",
            "طبقه‌بندی ایران تاریخی است، نه تأیید انطباق قانونی امروز.",
            "برای قطره‌ای و محصول حساس، حدود اختصاصی و خطر گرفتگی جداگانه بررسی شوند.",
        ],
    }
