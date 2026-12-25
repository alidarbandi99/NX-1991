
"""Integrated climate physiological reasoning."""

from math import isfinite, exp
from .report_numeric import build_numeric_report

def analyze_interactions(report):
    rows = {
        r["metric"]: r
        for r in report.get("numeric_interpretation", [])
    }

    def value(key):
        v = rows.get(key, {}).get("value")
        if isinstance(v, (int, float)):
            if not isinstance(v, bool) and isfinite(v):
                return v
        return None

    def status(key, expected):
        return rows.get(key, {}).get("status") == expected

    findings = []

    def add(key, priority, evidence, diagnosis, action):
        findings.append({
            "key": key,
            "priority": priority,
            "evidence": {
                k: value(k) for k in evidence
                if value(k) is not None
            },
            "diagnosis_fa": diagnosis,
            "recommendation_fa": action,
            "automatic_execution": False
        })

    air = value("air_temp_c")
    leaf = value("leaf_temp_c")
    rh = value("rh_percent")
    vpd = value("leaf_vpd_kpa")
    root = value("rootzone_temp_c")
    light = value("ppfd_umol_m2_s")
    co2 = value("co2_ppm")
    outside_co2 = value("outside_co2_ppm")
    outside_temp = value("outside_temp_c")
    outside_rh = value("outside_rh_percent")

    hot = status("air_temp_c", "above")
    cold = status("air_temp_c", "below")
    humid = status("rh_percent", "above")
    dry = status("rh_percent", "below")
    demand = status("leaf_vpd_kpa", "above")
    low_demand = status("leaf_vpd_kpa", "below")
    cold_root = status("rootzone_temp_c", "below")
    wet_root = status("rootzone_vwc_percent", "above")
    dry_root = status("rootzone_vwc_percent", "below")

    condensation = vpd is not None and vpd <= 0

    if condensation:
        add(
            "condensation_priority", 1,
            ["air_temp_c", "leaf_temp_c",
             "rh_percent", "leaf_vpd_kpa"],
            "شرایط ترمودینامیکی سطح برگ برای "
            "میعان مساعد است.",
            "ابتدا حاشیه ایمنی نقطه شبنم را "
            "بهبود دهید. کاهش مستقل دمای هوا "
            "بدون مدیریت رطوبت توصیه نمی‌شود."
        )

    if hot and humid:
        add(
            "heat_humidity_conflict", 2,
            ["air_temp_c", "rh_percent",
             "leaf_vpd_kpa"],
            "دمای بالا و رطوبت زیاد به صورت "
            "هم‌زمان نیازمند مدیریت هستند.",
            "سرمایش و رطوبت‌زدایی را هماهنگ کنید. "
            "پیش از استفاده از سرمایش تبخیری "
            "ظرفیت تبخیر و خطر میعان بررسی شود."
        )

    if hot and dry and demand:
        add(
            "combined_transpiration_demand", 2,
            ["air_temp_c", "rh_percent",
             "leaf_vpd_kpa"],
            "دمای بالا و رطوبت پایین همراه با "
            "VPD بالای برگ، تقاضای تبخیری را "
            "افزایش داده‌اند.",
            "کاهش بار حرارتی و مدیریت رطوبت "
            "در اولویت است. وضعیت تامین آب "
            "ریشه نیز بررسی شود."
        )

    if cold_root and demand:
        add(
            "root_shoot_hydraulic_imbalance", 2,
            ["rootzone_temp_c", "leaf_vpd_kpa",
             "air_temp_c", "rh_percent"],
            "سرمای ریشه می‌تواند ظرفیت جذب آب "
            "را در شرایط تقاضای تبخیری بالا "
            "محدود کند.",
            "اصلاح دمای ریشه و کاهش فشار "
            "تبخیری را هماهنگ کنید. افزایش "
            "آبیاری صرفاً بر اساس VPD انجام نشود."
        )

    if wet_root and cold_root:
        add(
            "root_temperature_oxygen_review", 2,
            ["rootzone_temp_c",
             "rootzone_vwc_percent"],
            "سرمای ریشه و رطوبت بالای بستر "
            "ممکن است عملکرد ریشه را محدود کنند.",
            "دمای بستر، زهکشی و تهویه ریشه "
            "بررسی شوند. اشباع واقعی بستر "
            "بدون اطلاعات تکمیلی قطعی نیست."
        )

    if dry_root and demand:
        add(
            "root_water_supply_review", 2,
            ["rootzone_vwc_percent",
             "leaf_vpd_kpa"],
            "رطوبت پایین بستر همراه با تقاضای "
            "تبخیری بالا احتمال محدودیت تامین "
            "آب گیاه را افزایش می‌دهد.",
            "زمان‌بندی آبیاری و توزیع آب "
            "در ناحیه ریشه بررسی و اصلاح شود."
        )

    if (
        light is not None and light > 0
        and co2 is not None
        and outside_co2 is not None
        and co2 < outside_co2
    ):
        add(
            "carbon_light_interaction", 3,
            ["ppfd_umol_m2_s", "co2_ppm",
             "outside_co2_ppm"],
            "در حضور نور، غلظت دی‌اکسیدکربن "
            "داخل کمتر از بیرون است؛ محدودیت "
            "تامین کربن محتمل است.",
            "تامین CO2 و تبادل هوا را با توجه "
            "به شدت نور، دما و وضعیت تهویه "
            "مدیریت کنید."
        )

        if hot or demand or cold_root:
            add(
                "multiple_photosynthesis_constraints", 2,
                ["co2_ppm", "ppfd_umol_m2_s",
                 "air_temp_c", "leaf_vpd_kpa",
                 "rootzone_temp_c"],
                "علاوه بر تامین کربن، عوامل "
                "حرارتی یا هیدرولیکی نیز ممکن "
                "است فتوسنتز را محدود کنند.",
                "اصلاح CO2 به تنهایی کافی نیست. "
                "محدودیت‌های اقلیمی و عملکرد "
                "ریشه هم‌زمان مدیریت شوند."
            )

    if cold and humid:
        add(
            "cold_humidity_interaction", 2,
            ["air_temp_c", "rh_percent",
             "leaf_vpd_kpa"],
            "دمای پایین و رطوبت بالا می‌توانند "
            "خشک شدن سطح گیاه را محدود کنند.",
            "گرمایش و رطوبت‌زدایی هماهنگ "
            "بررسی شوند؛ وضعیت نقطه شبنم "
            "در اولویت قرار گیرد."
        )

    if humid and low_demand and not condensation:
        add(
            "low_evaporative_demand", 3,
            ["rh_percent", "leaf_vpd_kpa"],
            "رطوبت بالا همراه با VPD پایین "
            "نیروی محرک تعرق را کاهش می‌دهد.",
            "مدیریت رطوبت و گردش هوا بررسی "
            "شود؛ کاهش تعرق به معنی توقف "
            "قطعی جذب عناصر نیست."
        )

    if (
        air is not None and rh is not None
        and outside_temp is not None
        and outside_rh is not None
        and -50 <= air <= 70
        and -50 <= outside_temp <= 70
        and 0 <= rh <= 100
        and 0 <= outside_rh <= 100
    ):
        def vp(t, h):
            return (
                0.6108 * exp(17.27*t/(t+237.3))
                * h/100
            )

        difference = vp(air, rh) - vp(
            outside_temp, outside_rh
        )

        if humid or condensation:
            if difference > 0:
                add(
                    "ventilation_drying_potential", 2,
                    ["air_temp_c", "rh_percent",
                     "outside_temp_c",
                     "outside_rh_percent"],
                    "فشار بخار آب بیرون کمتر "
                    "از داخل است؛ تهویه ظرفیت "
                    "رطوبت‌زدایی دارد.",
                    "تهویه با توجه به اختلاف "
                    "دما، باد و ظرفیت گرمایش "
                    "مدیریت شود."
                )
            else:
                add(
                    "ventilation_drying_limitation", 2,
                    ["air_temp_c", "rh_percent",
                     "outside_temp_c",
                     "outside_rh_percent"],
                    "هوای بیرون در فشار جوی "
                    "مشابه، ظرفیت مناسبی برای "
                    "رطوبت‌زدایی مستقیم ندارد.",
                    "به تهویه به عنوان تنها "
                    "راه کاهش رطوبت اتکا نشود."
                )

    findings.sort(
        key=lambda f: (f["priority"], f["key"])
    )

    return findings

def build_integrated_report(
    result, crop=None, period=None
):
    report = build_numeric_report(
        result, crop, period
    )

    findings = analyze_interactions(report)

    report["physiological_interactions"] = findings

    report["management_priorities"] = [
        {
            "priority": f["priority"],
            "key": f["key"],
            "recommendation_fa":
                f["recommendation_fa"]
        }
        for f in findings
    ]

    report["interaction_semantics"] = (
        "conditional_physiological_reasoning"
    )

    report["actuator_commands"] = []
    return report
