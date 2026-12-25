
"""Integrated climate management conflict resolution."""

from .report_interactions import build_integrated_report

CONFLICTS = (
    (
        "condensation_priority",
        "heat_humidity_conflict",
        "temperature_humidity",
        "ابتدا خطر میعان را کنترل کنید. "
        "سپس دما را همراه با رطوبت‌زدایی "
        "به محدوده مطلوب نزدیک کنید."
    ),
    (
        "condensation_priority",
        "cold_humidity_interaction",
        "heating_dehumidification",
        "گرمایش کنترل‌شده همراه با خروج "
        "رطوبت بررسی شود تا سطح برگ از "
        "نقطه شبنم فاصله بگیرد."
    ),
    (
        "root_shoot_hydraulic_imbalance",
        "combined_transpiration_demand",
        "root_shoot_balance",
        "کاهش تقاضای تبخیری اندام هوایی "
        "و بهبود عملکرد ریشه هم‌زمان "
        "انجام شود."
    ),
    (
        "root_temperature_oxygen_review",
        "root_shoot_hydraulic_imbalance",
        "irrigation_root_function",
        "پیش از افزایش آبیاری، دمای ریشه، "
        "رطوبت بستر و زهکشی بررسی شود. "
        "تقاضای بالای تعرق الزاماً به معنی "
        "کمبود آب بستر نیست."
    ),
    (
        "carbon_light_interaction",
        "multiple_photosynthesis_constraints",
        "carbon_physiology",
        "تامین دی‌اکسیدکربن را همراه با "
        "اصلاح محدودیت‌های حرارتی و "
        "هیدرولیکی مدیریت کنید."
    ),
    (
        "carbon_light_interaction",
        "ventilation_drying_potential",
        "ventilation_carbon",
        "تهویه می‌تواند هم به کاهش رطوبت "
        "و هم به تامین CO2 از بیرون کمک کند. "
        "غنی‌سازی فعال CO2 باید با میزان "
        "تبادل هوا هماهنگ شود."
    ),
    (
        "heat_humidity_conflict",
        "ventilation_drying_limitation",
        "cooling_ventilation",
        "برای اصلاح هم‌زمان دما و رطوبت "
        "به تهویه تنها اتکا نکنید. "
        "ظرفیت سرمایش و رطوبت‌زدایی "
        "مستقل بررسی شود."
    ),
    (
        "condensation_priority",
        "ventilation_drying_limitation",
        "condensation_ventilation",
        "در صورت محدودیت رطوبت‌زدایی "
        "با هوای بیرون، گرمایش هماهنگ "
        "با رطوبت‌زدایی و گردش هوا "
        "بررسی شود."
    ),
)

def resolve_management(report):
    findings = {
        f["key"]: f
        for f in report.get(
            "physiological_interactions", []
        )
    }

    plans = []
    covered = set()

    for left,right,key,text in CONFLICTS:
        if left not in findings:
            continue
        if right not in findings:
            continue

        a,b = findings[left],findings[right]

        plans.append({
            "key": key,
            "priority": min(
                a["priority"],b["priority"]
            ),
            "type": "coordinated_management",
            "related_findings": [left,right],
            "recommendation_fa": text,
            "evidence": {
                **a.get("evidence", {}),
                **b.get("evidence", {})
            },
            "automatic_execution": False
        })

        covered.update((left,right))

    for key,f in findings.items():
        if key not in covered:
            plans.append({
                "key": key,
                "priority": f["priority"],
                "type": "individual_management",
                "related_findings": [key],
                "recommendation_fa":
                    f["recommendation_fa"],
                "evidence": f.get("evidence", {}),
                "automatic_execution": False
            })

    plans.sort(
        key=lambda x:(x["priority"],x["key"])
    )

    return {
        "management_plan": plans,
        "coordinated_actions": sum(
            p["type"] == "coordinated_management"
            for p in plans
        ),
        "original_findings_preserved": True,
        "automatic_control": False,
        "actuator_commands": []
    }

def build_management_report(
    result,crop=None,period=None
):
    report = build_integrated_report(
        result,crop,period
    )

    report["management_resolution"] = (
        resolve_management(report)
    )

    return report
