
import math

RULES = (
    "light_carbon_interaction",
    "temperature_vapor_pressure",
    "leaf_air_vpd_difference",
    "leaf_condensation",
    "carbon_supply_demand",
    "fruit_sink_competition",
    "hydraulic_stomatal_feedback",
    "stomatal_carbon_diffusion",
    "root_shoot_interaction",
    "light_co2_colimitation",
    "temperature_respiration",
    "night_reserve_dependence",
    "canopy_self_shading",
    "ventilation_tradeoff",
    "cooling_humidity_tradeoff",
    "co2_ventilation_tradeoff",
    "leaf_area_carbon_tradeoff",
    "fruit_load_carbon_tradeoff",
    "missing_evidence_guard",
    "alternative_hypothesis_guard",
    "conditional_prediction_guard",
    "no_automatic_actuation",
)

def num(x):
    if isinstance(x,bool):
        return None

    try:
        x = float(x)
    except (TypeError,ValueError,OverflowError):
        return None

    return x if math.isfinite(x) else None

def mapping(x):
    return x if isinstance(x,dict) else {}

def es(t):
    t = num(t)

    if t is None or not -40 <= t <= 80:
        return None

    return 0.6108*math.exp(17.27*t/(t+237.3))

def physical_state(data):
    t = num(data.get("air_temp_c"))
    leaf = num(data.get("leaf_temp_c"))
    rh = num(data.get("rh_percent"))

    result = {
        "air_vpd_kpa":None,
        "leaf_vpd_kpa":None,
        "condensation_possible":None,
    }

    a = es(t)
    l = es(leaf)

    if a is None or rh is None or not 0<=rh<=100:
        return result

    ea = a*rh/100

    result["air_vpd_kpa"] = a-ea

    if l is not None:
        result["leaf_vpd_kpa"] = l-ea
        result["condensation_possible"] = l<ea

    return result

def analyze(data,models):
    data = mapping(data)
    models = mapping(models)

    result = {
        "findings":[],
        "mechanisms":[],
        "alternatives":[],
        "missing_evidence":[],
        "management_options":[],
        "physical_state":physical_state(data),
        "automatic_control":False,
        "causality_proven":False,
    }

    def finding(code,text,evidence,status):
        result["findings"].append({
            "code":code,
            "text_fa":text,
            "evidence":evidence,
            "status":status,
        })

    def mechanism(code,chain,condition):
        result["mechanisms"].append({
            "code":code,
            "chain_fa":chain,
            "condition_fa":condition,
            "status":"conditional_mechanism",
        })

    def missing(field,text):
        result["missing_evidence"].append({
            "field":field,
            "text_fa":text,
        })

    def option(code,text,tradeoff,verify):
        result["management_options"].append({
            "code":code,
            "text_fa":text,
            "tradeoff_fa":tradeoff,
            "verification_fa":verify,
            "automatic_execution":False,
        })

    light = num(data.get("ppfd_umol_m2_s"))
    co2 = num(data.get("co2_ppm"))
    outside = num(data.get("outside_co2_ppm"))
    root = num(data.get("rootzone_temp_c"))
    vwc = num(data.get("rootzone_vwc_percent"))

    state = result["physical_state"]
    leaf_vpd = state["leaf_vpd_kpa"]

    budget = mapping(models.get("canopy_carbon_budget"))
    balance = mapping(budget.get("balance"))

    carbon = num(balance.get("balance_g_c_m2_day"))

    morphology = mapping(models.get("plant_morphology"))
    lai = num(morphology.get("lai"))
    fruits = num(morphology.get("fruits_per_m2"))

    if light is None or light<0:
        missing("ppfd","شدت نور معتبر برای تحلیل فتوسنتز لازم است.")

    if co2 is None or co2<0:
        missing("co2","غلظت معتبر دی اکسید کربن لازم است.")

    if leaf_vpd is None:
        missing("leaf_vpd","دمای برگ و رطوبت معتبر لازم است.")

    if root is None:
        missing("root_temperature","دمای محیط ریشه ثبت نشده است.")

    if vwc is None or not 0<=vwc<=100:
        missing("root_vwc","رطوبت حجمی معتبر محیط ریشه لازم است.")

    if lai is None:
        missing("lai","شاخص سطح برگ مشخص نیست.")

    if fruits is None:
        missing("fruit_load","بار میوه بر واحد سطح مشخص نیست.")

    if carbon is None:
        missing("carbon_budget","بودجه روزانه کربن قابل محاسبه نیست.")

    if leaf_vpd is not None:
        finding(
            "leaf_vpd",
            f"اختلاف فشار بخار برگ و هوا {leaf_vpd:.3f} کیلوپاسکال است.",
            {"leaf_vpd_kpa":leaf_vpd},
            "physical_calculation"
        )

        if leaf_vpd<0:
            finding(
                "condensation",
                "شرایط ترمودینامیکی برای میعان روی برگ مساعد است.",
                {"leaf_vpd_kpa":leaf_vpd},
                "physical_risk"
            )

            option(
                "condensation_management",
                "کاهش خطر میعان با بررسی تهویه و گرمایش هماهنگ.",
                "تهویه ممکن است اتلاف انرژی یا تغییر CO2 ایجاد کند.",
                "دمای برگ، نقطه شبنم و رطوبت سطح برگ دوباره بررسی شود."
            )

        if leaf_vpd>0:
            mechanism(
                "hydraulic_feedback",
                [
                    "اختلاف فشار بخار مثبت",
                    "تقاضای بالقوه تعرق",
                    "افزایش نیاز به انتقال آب",
                    "احتمال محدودیت هدایت روزنه ای",
                    "احتمال کاهش ورود CO2",
                ],
                "شدت پاسخ به هدایت روزنه، مقاومت لایه مرزی و ظرفیت انتقال آب وابسته است."
            )

    if light == 0:
        finding(
            "no_incident_ppfd",
            "در زمان اندازه گیری نور فتوسنتزی ورودی صفر است.",
            {"ppfd":light},
            "measured_condition"
        )

        mechanism(
            "dark_carbon",
            [
                "نبود نور فتوسنتزی",
                "توقف فتوسنتز وابسته به نور",
                "تداوم احتمالی تنفس",
                "وابستگی رشد به ذخایر کربنی",
            ],
            "اندازه گیری لحظه ای نماینده کل شبانه روز نیست."
        )

    if light is not None and light>0:
        mechanism(
            "light_co2",
            [
                "جذب فوتون",
                "انتقال الکترون",
                "تامین انرژی تثبیت کربن",
                "وابستگی به CO2 و ظرفیت بیوشیمیایی",
            ],
            "وجود نور به تنهایی اثبات کننده کفایت نور یا فتوسنتز مطلوب نیست."
        )

        if co2 is not None and outside is not None and 0<=co2<outside:
            finding(
                "co2_gradient",
                "غلظت CO2 داخل کمتر از بیرون است.",
                {
                    "inside_ppm":co2,
                    "outside_ppm":outside,
                    "difference_ppm":outside-co2,
                },
                "measured_gradient"
            )

            result["alternatives"].extend([
                {
                    "hypothesis_fa":"مصرف CO2 توسط تاج پوشش",
                    "verification_fa":"روند CO2 و فتوسنتز بررسی شود.",
                },
                {
                    "hypothesis_fa":"تبادل ناکافی هوا",
                    "verification_fa":"نرخ واقعی تهویه اندازه گیری شود.",
                },
                {
                    "hypothesis_fa":"اختلاف کالیبراسیون یا محل حسگر",
                    "verification_fa":"حسگرهای داخل و بیرون مقایسه شوند.",
                },
            ])

            option(
                "co2_exchange",
                "امکان بهبود تبادل CO2 بررسی شود.",
                "تهویه همزمان بر دما، رطوبت و تعرق اثر دارد.",
                "تغییر CO2، VPD برگ و دما پس از اقدام ثبت شود."
            )

    if lai is not None and lai>=0:
        mechanism(
            "canopy_structure",
            [
                "تغییر سطح برگ",
                "تغییر جذب نور تاج پوشش",
                "تغییر سایه اندازی داخلی",
                "تغییر تنفس و تثبیت خالص کربن",
            ],
            "اثر نهایی به معماری تاج پوشش و پارامترهای کالیبره وابسته است."
        )

    if carbon is not None:
        finding(
            "carbon_balance",
            f"تراز شرطی روزانه کربن {carbon:.3f} گرم کربن بر متر مربع است.",
            {"balance_g_c_m2_day":carbon},
            "conditional_model"
        )

        if carbon<0:
            mechanism(
                "source_sink_deficit",
                [
                    "تامین ناکافی نسبت به تقاضای مدل شده",
                    "احتمال مصرف ذخایر کربن",
                    "رقابت اندام های مصرف کننده",
                    "احتمال محدودیت رشد",
                ],
                "نتیجه به اعتبار مدل، ذخایر و تقاضای واقعی وابسته است."
            )

            for hypothesis,verification in (
                ("محدودیت تامین نور","تاریخچه PPFD و جذب تاج پوشش"),
                ("محدودیت تثبیت CO2","تبادل گازی و هدایت روزنه"),
                ("تقاضای زیاد میوه","رشد ماده خشک میوه"),
                ("هزینه بالای تنفس","دما و نرخ تنفس"),
                ("خطای پارامترهای مدل","اعتبارسنجی مستقل بودجه کربن"),
            ):
                result["alternatives"].append({
                    "hypothesis_fa":hypothesis,
                    "verification_fa":verification,
                })

            option(
                "source_sink_review",
                "سناریوهای تامین کربن و بار میوه مقایسه شوند.",
                "کاهش بار میوه ممکن است عملکرد بالقوه را کاهش دهد.",
                "رشد میوه، ماده خشک و ذخایر کربن بررسی شوند."
            )

    scenarios = budget.get("scenarios") or []

    valid = [
        row for row in scenarios
        if isinstance(row,dict)
        and num(row.get("balance_g_c_m2_day")) is not None
    ]

    result["conditional_scenarios"] = sorted(
        valid,
        key=lambda x:x["balance_g_c_m2_day"],
        reverse=True
    )

    result["scenario_warning_fa"] = (
        "ترتیب سناریوها فقط بر اساس تراز کربن است؛ "
        "به معنی رتبه بندی اقتصادی، توصیه هرس "
        "یا تعیین بار بهینه میوه نیست."
    )

    result["status"] = (
        "conditional_reasoning"
        if result["findings"] or result["mechanisms"]
        else "insufficient_evidence"
    )

    return result

def report_lines(result):
    lines = ["تحلیل یکپارچه محدودیت های فیزیولوژیک"]

    for row in result.get("findings",[]):
        lines.append(row["text_fa"])

    for row in result.get("mechanisms",[]):
        lines.append(" سپس ".join(row["chain_fa"]))
        lines.append(row["condition_fa"])

    for row in result.get("alternatives",[]):
        lines.append(
            "فرضیه جایگزین: "+row["hypothesis_fa"]
            +"؛ روش بررسی: "+row["verification_fa"]
        )

    for row in result.get("management_options",[]):
        lines.extend([
            row["text_fa"],
            "موازنه مدیریتی: "+row["tradeoff_fa"],
            "ارزیابی پس از اقدام: "+row["verification_fa"],
        ])

    for row in result.get("missing_evidence",[]):
        lines.append("داده مورد نیاز: "+row["text_fa"])

    lines.append(
        "روابط فوق مکانیسم های شرطی هستند "
        "و اثبات علیت یا تشخیص قطعی محسوب نمی شوند."
    )

    return list(dict.fromkeys(lines))

def answer(question,result):
    q = str(question).lower()

    terms = (
        "چرا","علت","محدودیت","فتوسنتز",
        "تعرق","روزنه","میوه","کربن",
        "رشد","ریشه","نور","رطوبت",
        "فیزیولوژی","vpd","co2",
        "physiology","limitation"
    )

    if not any(t in q for t in terms):
        return None

    return chr(10).join(report_lines(result))
