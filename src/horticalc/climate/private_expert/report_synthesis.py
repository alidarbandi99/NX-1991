
"""Evidence-driven climate report synthesis."""

from .expert_report import build_report
from .report_organization import (
    organize_report, deduplicate
)

def fmt(value):
    return f"{float(value):.2f}".rstrip("0").rstrip(".")

def synthesize(result, crop=None, period=None):
    report = organize_report(
        build_report(result, crop, period)
    )

    expert = result.get("expert") or {}
    private = expert.get("private_expert") or {}
    decision = private.get("decision") or {}
    facts = private.get("facts") or {}

    values = {
        row["metric"]: row["value"]
        for row in report["observations"]
    }

    findings = []
    management = []
    used = set()

    def add(key, diagnosis, advice, requires):
        if not all(
            facts.get(k) is True for k in requires
        ):
            return

        findings.append({
            "key": key,
            "diagnosis_fa": diagnosis,
            "management_fa": advice,
            "evidence": list(requires)
        })

    add(
        "root_demand",
        "پایین بودن دمای ریشه هم‌زمان با تقاضای "
        "بالای تعرق می‌تواند تعادل جذب و مصرف آب "
        "گیاه را مختل کند.",
        "اصلاح شرایط حرارتی ریشه و کاهش فشار "
        "تعرقی در اولویت قرار گیرد. افزایش "
        "آبیاری به‌تنهایی راهکار مناسبی نیست.",
        ("cold_root", "high_demand")
    )

    add(
        "heat_dryness",
        "دمای بالا و رطوبت پایین به‌صورت هم‌زمان "
        "فشار تبخیری محیط را افزایش می‌دهند و "
        "ممکن است عملکرد روزنه‌ها محدود شود.",
        "کاهش بار حرارتی و تنظیم رطوبت به‌صورت "
        "هماهنگ انجام شود. وضعیت VPD برگ "
        "پس از اصلاح دوباره بررسی شود.",
        ("air_temperature_high", "humidity_low")
    )

    add(
        "wet_root_demand",
        "رطوبت بالای بستر همراه با تقاضای زیاد "
        "تعرق، احتمال محدودیت عملکرد ریشه را "
        "مطرح می‌کند.",
        "پیش از افزایش آبیاری، زهکشی، تهویه "
        "بستر و وضعیت ریشه بررسی شود.",
        ("wet_root", "high_demand")
    )

    add(
        "heat_carbon",
        "دمای بالا همراه با کاهش غلظت دی‌اکسید "
        "کربن نسبت به بیرون، می‌تواند استفاده "
        "گیاه از نور موجود را محدود کند.",
        "مدیریت دما و تامین دی‌اکسید کربن "
        "با توجه به شدت نور و وضعیت تهویه "
        "به‌صورت هماهنگ انجام شود.",
        ("air_temperature_high",
         "co2_below_outside", "light_present")
    )

    add(
        "ventilation_tradeoff",
        "هوای بیرون خشک‌تر ولی گرم‌تر است. "
        "تهویه می‌تواند به کاهش رطوبت کمک کند "
        "اما ممکن است بار حرارتی را افزایش دهد.",
        "تهویه با توجه به دمای داخل و خارج "
        "و پاسخ واقعی رطوبت گلخانه تنظیم شود.",
        ("outside_drier", "outside_hotter")
    )

    add(
        "condensation",
        "شرایط فعلی نشان‌دهنده امکان تشکیل "
        "رطوبت آزاد روی سطح برگ است. تداوم "
        "این وضعیت می‌تواند خطر بیماری را "
        "افزایش دهد.",
        "مدیریت رطوبت، گردش هوا و دمای سطح "
        "برگ در اولویت قرار گیرد.",
        ("condensation",)
    )

    t = values.get("air_temp_c")
    rh = values.get("rh_percent")
    leaf = values.get("leaf_temp_c")
    dew = values.get("dew_point_c")

    observations = []

    if t is not None:
        observations.append(
            f"دمای هوا {fmt(t)} درجه سانتی‌گراد"
        )

    if rh is not None:
        observations.append(
            f"رطوبت نسبی {fmt(rh)} درصد"
        )

    if observations:
        opening = " و ".join(observations) + " است."
    else:
        opening = "تحلیل بر اساس اطلاعات ثبت‌شده انجام شد."

    if leaf is not None and dew is not None:
        margin = float(leaf) - float(dew)

        report["leaf_dew_margin_c"] = margin

        if margin <= 0:
            opening += (
                " دمای برگ در حد نقطه شبنم "
                "یا پایین‌تر از آن است."
            )
        else:
            opening += (
                f" دمای برگ {fmt(margin)} درجه "
                "بالاتر از نقطه شبنم است."
            )

    for action in decision.get("actions", []):
        text = str(action.get("text_fa") or "").strip()

        if not text:
            continue

        key = action.get("key") or text

        if key in used:
            continue

        used.add(key)

        management.append({
            "key": key,
            "text_fa": text,
            "priority": action.get("priority"),
            "deviation": action.get(
                "deviation_score"
            ),
            "rule_refs": action.get("rule_refs") or [],
            "source_refs": action.get("source_refs") or []
        })

    report["executive_summary_fa"] = opening

    report["integrated_findings"] = findings

    report["management_plan_fa"] = deduplicate(
        [x["management_fa"] for x in findings] +
        [x["text_fa"] for x in management]
    )

    report["prioritized_actions"] = management

    report["report_engine"] = (
        "climate_scientific_synthesis_v1"
    )

    report["automatic_control"] = False
    report["actuator_commands"] = []

    return report
