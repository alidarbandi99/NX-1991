
"""Climate management reasoning and decision review."""

from math import isfinite

def numeric(x):
    return isinstance(x,(int,float)) and not isinstance(x,bool) and isfinite(x)

def review(result, report):
    r = result.get("reading") or {}
    physics = result.get("physics") or {}
    ventilation = report.get("ventilation_intelligence") or {}
    findings = report.get("integrated_reasoning") or []

    active = {f["key"] for f in findings}
    options = report.get("management_options") or []

    decisions = []
    conflicts = []
    missing = []

    def conflict(a,b,reason):
        conflicts.append({
            "actions":[a,b],
            "reason_fa":reason,
            "requires_coordination":True
        })

    def evaluate(key, supports, risks, requirements):
        status = "conditional"

        if risks and not supports:
            status = "defer"

        if supports and not risks:
            status = "candidate"

        if supports and risks:
            status = "coordinate"

        if not supports and not risks:
            status = "insufficient_evidence"

        decisions.append({
            "key":key,
            "status":status,
            "support_fa":supports,
            "risks_fa":risks,
            "requirements_fa":requirements,
            "execution_authorized":False
        })

    condensation = "surface_condensation" in active
    hydraulic = "hydraulic_supply_demand" in active
    carbon = "carbon_supply_review" in active
    heat_humidity = "heat_humidity_conflict" in active
    root_risk = "root_aeration_review" in active

    for o in options:
        key = o["key"]
        supports = []
        risks = []
        requirements = list(o.get("requirements_fa",[]))

        if key == "ventilation":
            if ventilation.get("available"):
                if ventilation.get("drying_potential"):
                    supports.append("پتانسیل دفع رطوبت")
                else:
                    risks.append("دفع رطوبت با هوای بیرون تایید نشده است")

                if heat_humidity:
                    if ventilation.get("cooling_potential"):
                        supports.append("پتانسیل کاهش دمای هوا")
                    else:
                        risks.append("هوای بیرون برای سرمایش محسوس مناسب نیست")
            else:
                requirements.append("اندازه‌گیری اقلیم بیرون")

            if condensation:
                risks.append("احتمال سرد شدن برگ هنگام تهویه")

            if carbon:
                requirements.append("بررسی تغییر غلظت CO2 پس از تهویه")

        elif key == "heating":
            if condensation:
                supports.append("امکان افزایش حاشیه دمای برگ نسبت به نقطه شبنم")

            if heat_humidity:
                risks.append("احتمال تشدید گرمای نامطلوب")

            if hydraulic:
                risks.append("احتمال افزایش تقاضای تبخیر پیش از بهبود عملکرد ریشه")

        elif key == "shading":
            if heat_humidity or hydraulic:
                supports.append("امکان کاهش بار تابشی و تقاضای تبخیر")

            if condensation:
                risks.append("احتمال سرد شدن برگ و تشدید خطر شبنم")

            requirements.append("تایید نقش بار تابشی در مشکل موجود")

        elif key == "evaporative_cooling":
            if heat_humidity:
                supports.append("امکان کاهش دما")
                risks.append("تشدید رطوبت زیاد")

            if condensation:
                risks.append("احتمال تشدید خطر میعان")

        elif key == "dehumidification":
            if condensation or heat_humidity:
                supports.append("امکان کاهش فشار بخار و خطر اشباع")

            if hydraulic:
                risks.append("احتمال افزایش تقاضای تعرق")

        elif key == "root_management":
            if hydraulic:
                supports.append("بررسی محدودیت جذب آب در محیط ریشه")

            if root_risk:
                supports.append("بررسی دما، زهکشی و هوادهی بستر")

            if hydraulic or root_risk:
                risks.append("افزایش آبیاری بدون شناخت بستر توصیه نمی‌شود")

        elif key == "carbon_management":
            if carbon:
                supports.append("بررسی محدودیت تامین کربن")

            if hydraulic:
                risks.append("وجود محدودیت احتمالی دیگر در عملکرد گیاه")

            requirements.append("تایید کفایت نور و شرایط ایمنی")

        evaluate(key,supports,risks,requirements)

    if condensation:
        conflict(
            "evaporative_cooling",
            "dehumidification",
            "افزایش رطوبت می‌تواند با هدف کاهش خطر میعان تعارض داشته باشد."
        )

    if hydraulic:
        conflict(
            "dehumidification",
            "root_management",
            "افزایش تقاضای تعرق پیش از رفع محدودیت جذب آب باید بررسی شود."
        )

    if carbon:
        conflict(
            "ventilation",
            "carbon_management",
            "تبادل هوا می‌تواند با حفظ CO2 تزریقی تعارض داشته باشد."
        )

    if heat_humidity:
        conflict(
            "heating",
            "cooling",
            "گرمایش و سرمایش باید بر اساس هدف فیزیکی مشخص هماهنگ شوند."
        )

    for field in (
        "air_temp_c",
        "rh_percent",
        "leaf_temp_c",
        "outside_temp_c",
        "outside_rh_percent",
        "rootzone_temp_c",
        "rootzone_vwc_percent",
        "co2_ppm",
        "ppfd_umol_m2_s"
    ):
        if not numeric(r.get(field)):
            missing.append(field)

    priorities = []

    if condensation:
        priorities.append({
            "priority":1,
            "objective":"condensation_control",
            "text_fa":"ابتدا خطر تشکیل شبنم و خیس شدن سطح برگ بررسی و کنترل شود."
        })

    if hydraulic or root_risk:
        priorities.append({
            "priority":2,
            "objective":"root_shoot_balance",
            "text_fa":"تعادل ظرفیت جذب ریشه و تقاضای اندام هوایی بررسی شود."
        })

    if heat_humidity:
        priorities.append({
            "priority":2,
            "objective":"coordinated_heat_humidity",
            "text_fa":"دفع گرما و رطوبت به صورت هماهنگ بررسی شود."
        })

    if carbon:
        priorities.append({
            "priority":3,
            "objective":"carbon_supply",
            "text_fa":"تامین کربن با توجه به نور، محدودیت‌های گیاه و تهویه بررسی شود."
        })

    priorities.sort(key=lambda x:x["priority"])

    verification = [
        {
            "metric":"leaf_temp_c",
            "purpose_fa":"بررسی پاسخ حرارتی برگ"
        },
        {
            "metric":"leaf_vpd_kpa",
            "purpose_fa":"بازبینی تقاضای تبخیر در سطح برگ"
        },
        {
            "metric":"condensation_margin_c",
            "purpose_fa":"بازبینی خطر میعان"
        }
    ]

    if hydraulic or root_risk:
        verification.extend([
            {
                "metric":"rootzone_temp_c",
                "purpose_fa":"بازبینی شرایط حرارتی ریشه"
            },
            {
                "metric":"rootzone_vwc_percent",
                "purpose_fa":"بازبینی رطوبت بستر"
            }
        ])

    return {
        "decisions":decisions,
        "conflicts":conflicts,
        "management_priorities":priorities,
        "missing_evidence":missing,
        "verification_plan":verification,
        "automatic_execution":False,
        "field_validation_required":True,
        "optimal_action_proven":False
    }


def enrich_decisions(result,report):
    reviewed = review(result,report)

    report["decision_intelligence"] = reviewed

    lines = report.setdefault("pdf_lines_fa",[])

    lines.append("بازبینی کارشناسی تصمیم‌های مدیریتی")

    for item in reviewed["management_priorities"]:
        lines.append(item["text_fa"])

    for item in reviewed["decisions"]:
        if item["support_fa"] or item["risks_fa"]:
            lines.extend(item["support_fa"])
            lines.extend(item["risks_fa"])

    for item in reviewed["conflicts"]:
        lines.append(
            "تعارض مدیریتی: " + item["reason_fa"]
        )

    report["actuator_commands"] = []
    return report
