
"""Independent climate expert report builder."""

CROPS = {
    "pepper": "فلفل دلمه‌ای",
    "tomato": "گوجه‌فرنگی",
    "cucumber": "خیار",
    "eggplant": "بادمجان",
    "lettuce": "کاهو"
}

METRICS = {
    "outside_temp_c": ("دمای بیرون", "درجه سانتی‌گراد"),
    "outside_rh_percent": ("رطوبت نسبی بیرون", "درصد"),
    "outside_co2_ppm": ("دی‌اکسید کربن بیرون", "ppm"),
    "dewpoint_c": ("نقطه شبنم", "درجه سانتی‌گراد"),
    "air_temp_c": ("دمای هوا", "درجه سانتی‌گراد"),
    "rh_percent": ("رطوبت نسبی", "درصد"),
    "leaf_temp_c": ("دمای برگ", "درجه سانتی‌گراد"),
    "rootzone_temp_c": ("دمای ریشه", "درجه سانتی‌گراد"),
    "rootzone_vwc_percent": ("رطوبت حجمی بستر", "درصد"),
    "air_vpd_kpa": ("VPD هوا", "کیلوپاسکال"),
    "leaf_vpd_kpa": ("VPD برگ", "کیلوپاسکال"),
    "dew_point_c": ("نقطه شبنم", "درجه سانتی‌گراد"),
    "co2_ppm": ("دی‌اکسید کربن", "ppm"),
    "ppfd_umol_m2_s": ("شدت نور فتوسنتزی", "µmol/m²/s")
}

def unique(items):
    return list(dict.fromkeys(
        str(x).strip() for x in items
        if x is not None and str(x).strip()
    ))

def build_report(result, crop=None, period=None):
    expert = result.get("expert") or {}
    private = expert.get("private_expert") or {}
    decision = private.get("decision") or {}
    reading = result.get("reading") or {}
    physics = result.get("physics") or {}

    if hasattr(reading, "model_dump"):
        reading = reading.model_dump()

    crop = crop or reading.get("crop")
    period = period or reading.get("period")

    measurements = {}
    for key in METRICS:
        for group in (reading, physics, {"ppfd_umol_m2_s": ((result.get("light_snapshot") or {}).get("inside") or {}).get("ppfd_umol_m2_s")},
                      private.get("measurements") or {}):
            if group.get(key) is not None:
                measurements[key] = group[key]
                break

    observations = []
    for key, value in measurements.items():
        name, unit = METRICS[key]
        observations.append({
            "metric": key,
            "name_fa": name,
            "value": value,
            "unit": unit
        })

    recommendations = []
    references = []

    for action in decision.get("actions", []):
        text = str(action.get("text_fa") or "").strip()
        if text:
            recommendations.append(text)

        references.extend(
            action.get("source_refs") or []
        )

    recommendations = unique(recommendations)

    advice = result.get("farmer_advice_fa") or []
    if isinstance(advice, str):
        advice = advice.splitlines()

    recommendations = unique(
        recommendations + advice
    )

    combined = []
    for item in expert.get("combined_analysis") or []:
        if isinstance(item, dict):
            text = (
                item.get("text_fa")
                or item.get("message_fa")
                or item.get("advice_fa")
            )
            if text:
                combined.append(text)

    if recommendations:
        summary = recommendations[0]
    elif observations:
        summary = (
            "شرایط ثبت‌شده گلخانه بررسی شد. "
            "توصیه اصلاحی مشخصی از قواعد فعال به دست نیامد."
        )
    else:
        summary = (
            "برای تحلیل اقلیم، دما و رطوبت "
            "گلخانه را ثبت کنید."
        )

    return {
        "title_fa": "گزارش کارشناسی اقلیم گلخانه",
        "crop_fa": CROPS.get(crop, crop),
        "period_fa": {
            "day": "روز", "night": "شب"
        }.get(period, period),
        "summary_fa": summary,
        "observations": observations,
        "combined_analysis_fa": unique(combined),
        "recommendations_fa": recommendations,
        "references": unique(references),
        "delivery": "pdf",
        "automatic_control": False,
        "actuator_commands": []
    }
