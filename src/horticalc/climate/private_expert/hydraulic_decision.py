
import math


def number(value):
    if isinstance(value, bool):
        return None
    if isinstance(value, (int, float)):
        if math.isfinite(value):
            return float(value)
    return None


def analyze(hydraulic):
    result = {
        "status": "insufficient_evidence",
        "findings_fa": [],
        "hypotheses_fa": [],
        "management_fa": [],
        "verification_fa": [],
        "automatic_control": False,
    }

    if not isinstance(hydraulic, dict):
        return result

    c = hydraulic.get("computed") or {}

    demand = number(c.get(
        "transpiration_mmol_m2_s"
    ))

    supply = number(c.get(
        "hydraulic_supply_mmol_m2_s"
    ))

    capacity = number(c.get(
        "conditional_hydraulic_capacity"
    ))

    residual = number(c.get(
        "water_flux_residual_mmol_m2_s"
    ))

    vpd = number(c.get("leaf_vpd_kpa"))

    assimilation = number(c.get(
        "net_assimilation_umol_m2_s"
    ))

    iwue = number(c.get(
        "intrinsic_wue_umol_co2_per_mol_h2o"
    ))

    if iwue is not None:
        result[
            "intrinsic_wue_umol_co2_per_mol_h2o"
        ] = iwue

    if (
        assimilation is not None
        and demand is not None
        and demand > 0
    ):
        result[
            "instantaneous_wue_umol_per_mmol"
        ] = assimilation / demand

    if (
        demand is None
        or supply is None
        or demand < 0
        or supply < 0
    ):
        return result

    result["status"] = "conditional_analysis"

    deficit = max(0.0, demand - supply)

    result["water_deficit_mmol_m2_s"] = deficit

    result["water_deficit_g_m2_h"] = (
        deficit * 18.01528 * 3.6
    )

    result["supply_demand_ratio"] = (
        supply / demand if demand > 0 else None
    )

    if demand > 0:
        result["unmet_demand_fraction"] = (
            deficit / demand
        )

    if deficit > 0:
        result["findings_fa"].append(
            "در شرایط مفروض مدل، تقاضای تعرق "
            "از تأمین هیدرولیکی بیشتر است."
        )

        result["hypotheses_fa"].extend([
            "محدودیت انتقال آب در مسیر ریشه تا برگ",
            "افزایش تقاضای تبخیری محیط",
            "کاهش پتانسیل آب محیط ریشه",
            "خطای اندازه‌گیری یا کالیبراسیون مدل",
        ])

        result["management_fa"].extend([
            "پیش از افزایش آبیاری، وضعیت آب و "
            "اکسیژن محیط ریشه بررسی شود.",
            "کاهش تقاضای تبخیری با توجه به "
            "نور، دما و خطر میعان ارزیابی شود.",
            "بسته شدن روزنه‌ها ممکن است "
            "جذب کربن را نیز محدود کند.",
        ])

    else:
        result["findings_fa"].append(
            "در محاسبه فعلی کسری تأمین آب "
            "مشاهده نشد؛ این نتیجه نبود تنش "
            "واقعی گیاه را اثبات نمی‌کند."
        )

    if capacity is not None and capacity >= 0:
        result[
            "conditional_capacity_margin_mmol_m2_s"
        ] = capacity - demand

        if demand > capacity:
            result["findings_fa"].append(
                "تقاضای محاسبه‌شده از ظرفیت "
                "هیدرولیکی مشروط نیز بیشتر است."
            )

    if residual is not None:
        result["residual_consistency_error"] = (
            residual - (supply - demand)
        )

    if vpd is not None and vpd <= 0:
        result["findings_fa"].append(
            "گرادیان فشار بخار برگ مثبت نیست؛ "
            "مدل تعرق مثبت نباید بدون بررسی "
            "در این وضعیت تفسیر شود."
        )

    result["verification_fa"].extend([
        "پتانسیل آب برگ و ریشه مجدداً اندازه‌گیری شود.",
        "هدایت روزنه‌ای و دمای برگ بررسی شود.",
        "تغییرات تعرق و جذب کربن هم‌زمان ارزیابی شود.",
        "نتیجه با اندازه‌گیری واقعی اعتبارسنجی شود.",
    ])

    return result


def report_lines(result):
    if not result:
        return []

    lines = ["تحلیل یکپارچه محدودیت هیدرولیکی"]

    if result.get("status") == "insufficient_evidence":
        return lines + [
            "داده کافی برای تحلیل تعادل آب وجود ندارد."
        ]

    deficit = result.get("water_deficit_mmol_m2_s")

    if deficit is not None:
        lines.append(
            f"کسری مشروط تأمین آب: "
            f"{deficit:.3f} mmol/m²/s"
        )

    ratio = result.get("supply_demand_ratio")

    if ratio is not None:
        lines.append(
            f"نسبت تأمین به تقاضای آب: {ratio:.3f}"
        )

    for key in (
        "findings_fa",
        "hypotheses_fa",
        "management_fa",
        "verification_fa",
    ):
        lines.extend(result.get(key, []))

    return lines


def answer(question, result):
    q = str(question).lower()

    terms = (
        "هیدرولیک", "کسری آب", "تنش آبی",
        "تأمین آب", "hydraulic", "water deficit",
        "کارایی مصرف آب", "wue",
    )

    if not any(t in q for t in terms):
        return None

    return "\n".join(report_lines(result))
