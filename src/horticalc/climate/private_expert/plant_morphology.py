
"""Private climate and plant physiology input model."""

import math

REFERENCES = {
    "leaf_area": "Watson, 1947; leaf area index concept",
    "radiation": "Monsi and Saeki, 1953; canopy light attenuation",
    "carbon": "SI molar mass and dimensional mass balance"
}

def number(data, key, missing, invalid):
    value = data.get(key)

    if value is None:
        missing.append(key)
        return None

    if isinstance(value, bool):
        invalid.append(key)
        return None

    try:
        value = float(value)
    except (ValueError, TypeError, OverflowError):
        invalid.append(key)
        return None

    if not math.isfinite(value) or value < 0:
        invalid.append(key)
        return None

    return value


def analyze(data):
    data = data if isinstance(data, dict) else {}
    missing = []
    invalid = []

    fields = (
        "plants_per_m2",
        "plant_height_cm",
        "stems_per_plant",
        "leaves_per_plant",
        "mean_leaf_area_cm2",
        "measured_leaf_area_m2_per_plant",
        "fruits_per_plant",
        "mean_fruit_fresh_mass_g",
        "fruit_dry_matter_fraction",
        "fruit_carbon_fraction_dm",
        "canopy_extinction_coefficient",
        "incident_ppfd"
    )

    v = {
        key: number(data,key,missing,invalid)
        for key in fields
    }

    for key in (
        "fruit_dry_matter_fraction",
        "fruit_carbon_fraction_dm"
    ):
        if v[key] is not None and v[key] > 1:
            invalid.append(key)
            v[key] = None

    for key in (
        "plants_per_m2",
        "plant_height_cm",
        "stems_per_plant"
    ):
        if v[key] == 0:
            invalid.append(key)
            v[key] = None

    density = v["plants_per_m2"]
    leaves = v["leaves_per_plant"]
    area = v["mean_leaf_area_cm2"]
    fruit = v["fruits_per_plant"]
    mass = v["mean_fruit_fresh_mass_g"]

    leaf_area = v["measured_leaf_area_m2_per_plant"]
    estimated_area = None
    area_method = None

    if leaves is not None and area is not None:
        estimated_area = leaves*area/10000

    if leaf_area is not None:
        area_method = "measured"
    elif estimated_area is not None:
        leaf_area = estimated_area
        area_method = "estimated_from_mean"

    result = {
        "inputs": v,
        "leaf_area_m2_per_plant": leaf_area,
        "leaf_area_method": area_method,
        "lai": None,
        "fruits_per_m2": None,
        "fruit_fresh_mass_kg_m2": None,
        "fruit_fresh_mass_t_ha": None,
        "fruit_dry_mass_g_per_plant": None,
        "fruit_carbon_stock_g_per_plant": None,
        "intercepted_ppfd": None,
        "transmitted_ppfd": None,
        "fruit_per_m2_leaf": None,
        "missing": missing,
        "invalid": invalid,
        "findings_fa": [],
        "references": REFERENCES,
        "automatic_control": False,
        "yield_forecast": None
    }

    if leaf_area is not None and density is not None:
        result["lai"] = leaf_area*density

    if fruit is not None and density is not None:
        result["fruits_per_m2"] = fruit*density

    if fruit is not None and mass is not None:
        fresh = fruit*mass

        if density is not None:
            result["fruit_fresh_mass_kg_m2"] = (
                fresh*density/1000
            )
            result["fruit_fresh_mass_t_ha"] = (
                fresh*density/100
            )

        dm = v["fruit_dry_matter_fraction"]
        cf = v["fruit_carbon_fraction_dm"]

        if dm is not None:
            result["fruit_dry_mass_g_per_plant"] = (
                fresh*dm
            )

            if cf is not None:
                result["fruit_carbon_stock_g_per_plant"] = (
                    fresh*dm*cf
                )

    if (
        fruit is not None
        and leaf_area is not None
        and leaf_area > 0
    ):
        result["fruit_per_m2_leaf"] = fruit/leaf_area

    lai = result["lai"]
    k = v["canopy_extinction_coefficient"]
    ppfd = v["incident_ppfd"]

    if (
        lai is not None
        and k is not None
        and ppfd is not None
    ):
        transmission = math.exp(-k*lai)
        result["transmitted_ppfd"] = ppfd*transmission
        result["intercepted_ppfd"] = ppfd*(1-transmission)

    findings = result["findings_fa"]

    if lai is not None:
        findings.append(
            f"شاخص سطح برگ: {lai:.3f}. "
            "تفسیر مطلوبیت آن به محصول، مرحله رشد "
            "و معماری تاج پوشش وابسته است."
        )

    if result["fruit_per_m2_leaf"] is not None:
        findings.append(
            "نسبت بار میوه به سطح برگ محاسبه شد؛ "
            "این نسبت به تنهایی اثبات کننده "
            "کمبود فتوسنتز نیست."
        )

    if result["intercepted_ppfd"] is not None:
        findings.append(
            "نور رهگیری شده با مدل بیر-لامبرت "
            "برآورد شد؛ این مقدار معادل فتوسنتز نیست."
        )

    if result["fruit_fresh_mass_t_ha"] is not None:
        findings.append(
            "جرم فعلی میوه محاسبه شد؛ "
            "این مقدار پیش بینی عملکرد برداشت نیست."
        )

    if missing:
        findings.append(
            "پارامترهای اندازه گیری نشده "
            "با ضرایب فرضی جایگزین نشده اند."
        )

    return result


def report_lines(result):
    labels = {
        "leaf_area_m2_per_plant": "سطح برگ هر بوته (m2)",
        "lai": "شاخص سطح برگ LAI",
        "fruits_per_m2": "تعداد میوه در مترمربع",
        "fruit_fresh_mass_t_ha": "جرم فعلی میوه (t/ha)",
        "fruit_dry_mass_g_per_plant": "ماده خشک میوه (g/plant)",
        "fruit_carbon_stock_g_per_plant": "ذخیره کربن میوه (g C/plant)",
        "intercepted_ppfd": "نور رهگیری شده (umol/m2/s)",
        "transmitted_ppfd": "نور عبوری (umol/m2/s)",
        "fruit_per_m2_leaf": "تعداد میوه بر مترمربع برگ"
    }

    lines = ["معماری و فیزیولوژی گیاه"]

    for key,label in labels.items():
        value = result.get(key)
        if value is not None:
            lines.append(f"{label}: {value:.3f}")

    lines.extend(result.get("findings_fa", []))
    return lines


def answer(question,result):
    q = str(question).lower()

    terms = (
        "برگ","میوه","بوته","تراکم",
        "تاج پوشش","مورفولوژی",
        "lai","canopy","fruit","leaf area"
    )

    if not any(term in q for term in terms):
        return None

    return chr(10).join(report_lines(result))
