
"""Numerical interpretation of climate expert results."""

from math import isfinite
from .report_synthesis import synthesize, fmt
from .expert_report import METRICS

def numeric(value):
    return (
        isinstance(value, (int, float))
        and not isinstance(value, bool)
        and isfinite(value)
    )

def interpret_metric(row):
    metric = row.get("metric")
    value = row.get("value")
    lower = row.get("min")
    upper = row.get("max")

    if not numeric(value):
        return None

    name, unit = METRICS.get(
        metric, (metric, row.get("unit", ""))
    )

    item = {
        "metric": metric,
        "name_fa": name,
        "value": value,
        "unit": unit,
        "minimum": lower,
        "maximum": upper,
        "reference": row.get("reference"),
        "deviation": None,
        "target": None,
        "adjustment": None
    }

    if not (
        numeric(lower) and numeric(upper)
        and lower <= upper
    ):
        item["status"] = "measurement_only"
        item["interpretation_fa"] = (
            f"{name}: {fmt(value)} {unit}."
        )
        return item

    if value < lower:
        status = "below"
        target = lower
        direction = "افزایش"
        label = "پایین‌تر از محدوده مطلوب"

    elif value > upper:
        status = "above"
        target = upper
        direction = "کاهش"
        label = "بالاتر از محدوده مطلوب"

    else:
        status = "within"
        target = value
        direction = "حفظ"
        label = "در محدوده مطلوب"

    adjustment = target - value

    item.update({
        "status": status,
        "target": target,
        "adjustment": adjustment,
        "deviation": abs(adjustment),
        "direction_fa": direction
    })

    text = (
        f"{name} برابر {fmt(value)} {unit} است "
        f"و {label} قرار دارد. "
        f"محدوده مرجع: {fmt(lower)} تا "
        f"{fmt(upper)} {unit}."
    )

    if adjustment:
        text += (
            f" فاصله تا نزدیک‌ترین حد مطلوب "
            f"{fmt(abs(adjustment))} {unit} است."
        )

    item["interpretation_fa"] = text

    return item

def locate_rows(expert):
    for key in (
        "rows", "diagnoses", "metrics",
        "assessments", "diagnostics"
    ):
        rows = expert.get(key)

        if isinstance(rows, list) and any(
            isinstance(r, dict) and "metric" in r
            for r in rows
        ):
            return rows

    for rows in expert.values():
        if isinstance(rows, list) and any(
            isinstance(r, dict)
            and "metric" in r
            and "value" in r
            and ("min" in r or "max" in r)
            for r in rows
        ):
            return rows

    return []

def build_numeric_report(result, crop=None, period=None):
    report = synthesize(result, crop, period)

    expert = result.get("expert") or {}
    rows = locate_rows(expert)

    interpretations = []
    seen = set()

    for row in rows:
        if not isinstance(row, dict):
            continue

        item = interpret_metric(row)

        if item and item["metric"] not in seen:
            interpretations.append(item)
            seen.add(item["metric"])

    for row in report["observations"]:
        if row["metric"] in seen:
            continue

        item = interpret_metric(row)

        if item:
            interpretations.append(item)
            seen.add(item["metric"])

    report["numeric_interpretation"] = interpretations

    report["outside_reference"] = [
        r for r in interpretations
        if r["status"] in ("above", "below")
    ]

    report["within_reference"] = [
        r for r in interpretations
        if r["status"] == "within"
    ]

    report["measurement_only"] = [
        r for r in interpretations
        if r["status"] == "measurement_only"
    ]

    report["reference_scope_fa"] = (
        "محدوده‌های جدول از مراجع موجود سیستم "
        "استخراج شده‌اند. فاصله تا محدوده مرجع "
        "هدف اولیه بررسی مدیریتی است، نه فرمان "
        "مستقیم به تجهیزات."
    )

    return report
