"""Private scientific engine for plant-water-atmosphere relations."""

from math import exp, isfinite

REFERENCES = [
    "Jones, H.G. (2014). Plants and Microclimate. 3rd ed.",
    "Taiz et al. Plant Physiology and Development.",
    "Allen et al. (1998). FAO Irrigation and Drainage Paper 56.",
    "Grossiord et al. (2020). Plant responses to rising vapor pressure deficit. New Phytologist. DOI:10.1111/nph.16485",
    "Monteith (1995). A reinterpretation of stomatal responses to humidity. Plant, Cell & Environment.",
    "Buckley (2017). Modeling stomatal conductance. Plant Physiology. DOI:10.1104/pp.16.01772",
]

def number(x):
    return (
        isinstance(x, (int, float))
        and not isinstance(x, bool)
        and isfinite(x)
    )

def pick(data, *keys):
    for key in keys:
        value = data.get(key)
        if number(value):
            return float(value)
    return None

def saturation_pressure(t):
    if not number(t) or not -40 <= t <= 70:
        return None
    return 0.6108 * exp(17.27*t/(t+237.3))

def combined_conductance(gs, gb):
    if not all(number(x) for x in (gs,gb)):
        return None
    if gs < 0 or gb <= 0:
        return None
    if gs == 0:
        return 0.0
    return 1/(1/gs+1/gb)

def leaf_water_flux(vpd, pressure, gs, gb):
    if not all(number(x) for x in (vpd,pressure)):
        return None
    if pressure <= 0 or vpd < 0 or vpd >= pressure:
        return None
    g = combined_conductance(gs,gb)
    if g is None:
        return None
    return {
        "mol_m2_s": g*vpd/pressure,
        "mmol_m2_s": 1000*g*vpd/pressure,
        "model": "simplified_diffusive_leaf_flux",
        "scope": "stomatal_pathway_only",
        "assumption": "consistent_leaf_area_basis_and_water_vapor_conductance"
    }

RULES = [
    ("VPD01",
     "نیروی محرک",
     "VPD برگ اختلاف فشار بخار اشباع در دمای برگ و فشار بخار واقعی هوای اطراف آن است.",
     "VPD بالا به تنهایی نرخ تعرق را تعیین نمی‌کند."),

    ("VPD02",
     "هدایت روزنه‌ای",
     "هدایت روزنه‌ای مسیر خروج بخار آب و ورود CO2 را تنظیم می‌کند.",
     "بدون اندازه‌گیری هدایت روزنه‌ای نمی‌توان میزان باز بودن روزنه را قطعی اعلام کرد."),

    ("VPD03",
     "بازخورد هیدرولیکی",
     "اگر اتلاف آب از ظرفیت تأمین آب ریشه بیشتر شود، پتانسیل آب برگ می‌تواند کاهش یابد.",
     "وجود VPD بالا برای اثبات افت پتانسیل آب کافی نیست."),

    ("VPD04",
     "تنظیم هورمونی",
     "ABA در تنظیم روزنه‌ها و پاسخ گیاه به وضعیت آبی نقش دارد.",
     "غلظت ABA از VPD یا رطوبت نسبی قابل محاسبه مستقیم نیست."),

    ("VPD05",
     "لایه مرزی",
     "سرعت هوا، اندازه برگ و شکل برگ بر مقاومت لایه مرزی اثر دارند.",
     "سرعت باد بیرون معادل سرعت هوا در سطح برگ نیست."),

    ("VPD06",
     "دمای برگ",
     "دمای برگ حاصل تعادل تابش، انتقال گرمای محسوس، تبادل گرمای نهان و ذخیره انرژی است.",
     "برگ گرم‌تر الزاماً دارای روزنه بسته نیست."),

    ("VPD07",
     "خنک‌کنندگی تبخیری",
     "تبخیر آب از برگ می‌تواند بخشی از انرژی جذب‌شده را به گرمای نهان تبدیل کند.",
     "اختلاف دمای برگ و هوا به تنهایی نرخ تعرق را مشخص نمی‌کند."),

    ("VPD08",
     "تنفس سلولی",
     "تنفس سلولی فرایند متابولیکی تولید انرژی است و در روز و شب رخ می‌دهد.",
     "VPD شاخص مستقیم شدت تنفس سلولی نیست."),

    ("VPD09",
     "فتوسنتز",
     "بسته شدن روزنه‌ها می‌تواند ورود CO2 و فتوسنتز را محدود کند.",
     "افت فتوسنتز ممکن است منشأ روزنه‌ای یا غیرروزنه‌ای داشته باشد."),

    ("VPD10",
     "تعرق شبانه",
     "در برخی گونه‌ها هدایت روزنه‌ای شبانه و اتلاف آب قابل توجه باقی می‌ماند.",
     "نبود نور به معنی تعرق صفر نیست."),

    ("VPD11",
     "تعریق قطره‌ای",
     "فشار مثبت ریشه می‌تواند خروج آب مایع از هیداتودها را ایجاد کند.",
     "تعریق قطره‌ای با تعرق بخاری و میعان یکسان نیست."),

    ("VPD12",
     "میعان",
     "رسیدن دمای سطح برگ به نقطه شبنم شرایط شروع میعان را فراهم می‌کند.",
     "VPD منفی برگ نباید به عنوان تعرق منفی گزارش شود."),

    ("VPD13",
     "رطوبت بستر",
     "آب قابل جذب تابع پتانسیل آب بستر و ویژگی‌های هیدرولیکی آن است.",
     "VWC بالا الزاماً به معنی آب‌رسانی مطلوب ریشه نیست."),

    ("VPD14",
     "اکسیژن ریشه",
     "اشباع بستر می‌تواند انتشار اکسیژن و عملکرد متابولیکی ریشه را محدود کند.",
     "تشخیص کمبود اکسیژن نیازمند شواهد تکمیلی است."),

    ("VPD15",
     "شوری و پتانسیل اسمزی",
     "افزایش غلظت املاح می‌تواند پتانسیل اسمزی محلول را کاهش دهد.",
     "از داده اقلیم به تنهایی نمی‌توان شوری بستر را تشخیص داد."),

    ("VPD16",
     "انتقال کلسیم",
     "جریان آوند چوبی در انتقال کلسیم نقش دارد و توزیع تعرق بین اندام‌ها مهم است.",
     "افزایش تعرق برگ الزاماً انتقال کلسیم به میوه را بهبود نمی‌دهد."),

    ("VPD17",
     "تعرق کوتیکولی",
     "حتی در شرایط بسته بودن روزنه‌ها، اتلاف آب از کوتیکول ممکن است ادامه یابد.",
     "هدایت روزنه‌ای صفر معادل اتلاف آب کل صفر نیست."),

    ("VPD18",
     "تفاوت گونه و رقم",
     "پاسخ روزنه‌ای به VPD میان گونه‌ها، ارقام و مراحل رشد متفاوت است.",
     "یک آستانه جهانی برای تمام محصولات معتبر نیست."),

    ("VPD19",
     "سازگاری زمانی",
     "پاسخ سریع روزنه‌ها و سازگاری بلندمدت گیاه به اقلیم فرایندهای متفاوتی هستند.",
     "یک اندازه‌گیری لحظه‌ای برای تشخیص تنش مزمن کافی نیست."),

    ("VPD20",
     "مصرف آب گلخانه",
     "مصرف آب گیاه و تبخیر سطح بستر در موازنه آب گلخانه نقش دارند.",
     "تعرق یک برگ بدون سطح برگ و توزیع تاج گیاه قابل تعمیم مستقیم به کل گلخانه نیست."),

    ("VPD21",
     "کارایی مصرف آب",
     "کارایی ذاتی مصرف آب با نسبت جذب CO2 به هدایت روزنه‌ای مرتبط است.",
     "کارایی مصرف آب از VPD به تنهایی قابل محاسبه نیست."),

    ("VPD22",
     "تابش و انرژی",
     "تعرق علاوه بر انتقال بخار به انرژی قابل دسترس وابسته است.",
     "PPFD به تنهایی معادل تابش خالص یا انرژی قابل تبخیر نیست."),

    ("VPD23",
     "تغییرات روزانه",
     "مدت مواجهه و روند زمانی VPD برای ارزیابی اثر اقلیم اهمیت دارند.",
     "میانگین روزانه می‌تواند دوره‌های کوتاه تنش را پنهان کند."),

    ("VPD24",
     "محدودیت ترکیبی",
     "پاسخ تعرق حاصل تعامل تقاضای اتمسفری، تأمین آب، هدایت بخار و انرژی است.",
     "هیچ یک از این عوامل به تنهایی برای تشخیص کامل کافی نیست."),
]

def analyze(data):
    t = pick(data,"air_temp_c")
    rh = pick(data,"rh_percent")
    leaf = pick(data,"leaf_temp_c")
    pressure = pick(data,"air_pressure_kpa")
    gs = pick(data,"stomatal_conductance_water_mol_m2_s")
    gb = pick(data,"boundary_conductance_water_mol_m2_s")

    out = {
        "air_vpd_kpa": None,
        "leaf_vpd_kpa": None,
        "leaf_air_delta_c": None,
        "actual_transpiration_measured": False,
        "estimated_stomatal_flux": None,
        "respiration_rate": None,
        "photosynthesis_rate": None,
        "findings": [],
        "questions": [],
        "references": REFERENCES,
        "automatic_control": False,
    }

    def finding(code, evidence, interpretation, alternatives):
        out["findings"].append({
            "rule_id": code,
            "evidence": evidence,
            "interpretation_fa": interpretation,
            "alternatives_fa": alternatives,
            "confirmed_diagnosis": False,
        })

    es_air = saturation_pressure(t)
    es_leaf = saturation_pressure(leaf)

    if es_air is not None and rh is not None and 0 <= rh <= 100:
        ea = es_air*rh/100
        out["air_vpd_kpa"] = es_air-ea
        out["actual_vapor_pressure_kpa"] = ea

        if es_leaf is not None:
            vpd = es_leaf-ea
            out["leaf_vpd_kpa"] = vpd
            out["leaf_air_delta_c"] = leaf-t

            if vpd <= 0:
                finding(
                    "VPD12",
                    {"leaf_vpd_kpa": vpd},
                    "شرایط فیزیکی اشباع یا میعان در سطح برگ مطرح است.",
                    ["خطای حسگر دمای برگ",
                     "اختلاف رطوبت موضعی تاج گیاه"]
                )
            else:
                finding(
                    "VPD01",
                    {"leaf_vpd_kpa": vpd},
                    "گرادیان بخار برای خروج آب از برگ وجود دارد؛ شدت واقعی تعرق هنوز تعیین نشده است.",
                    ["هدایت روزنه‌ای محدود",
                     "مقاومت لایه مرزی",
                     "محدودیت تأمین آب ریشه"]
                )

                out["estimated_stomatal_flux"] = leaf_water_flux(
                    vpd,pressure,gs,gb
                )

            if leaf > t:
                finding(
                    "VPD06",
                    {"leaf_air_delta_c": leaf-t},
                    "برگ از هوای اندازه‌گیری‌شده گرم‌تر است.",
                    ["بار تابشی",
                     "کاهش خنک‌کنندگی تبخیری",
                     "تبادل حرارتی محدود",
                     "اختلاف مکانی حسگرها"]
                )
            elif leaf < t:
                finding(
                    "VPD07",
                    {"leaf_air_delta_c": leaf-t},
                    "برگ از هوا سردتر است؛ خنک‌کنندگی تبخیری یکی از توضیحات ممکن است.",
                    ["سردشدن تابشی",
                     "شرایط موضعی هوا",
                     "خطای اندازه‌گیری"]
                )

        else:
            out["questions"].append(
                "دمای واقعی برگ چقدر است؟"
            )
    else:
        out["questions"].append(
            "دمای معتبر هوا و رطوبت نسبی هم‌زمان را وارد کنید."
        )

    if gs is None:
        out["questions"].append(
            "آیا هدایت روزنه‌ای با پورومتر اندازه‌گیری شده است؟"
        )

    if gb is None:
        out["questions"].append(
            "سرعت هوا در تاج گیاه و اندازه تقریبی برگ چقدر است؟"
        )

    if pick(data,"rootzone_vwc_percent") is None:
        out["questions"].append(
            "رطوبت بستر و روند آن پس از آبیاری چگونه است؟"
        )

    out["questions"].extend([
        "آیا پژمردگی در ساعات پرنور رخ می‌دهد و شب برطرف می‌شود؟",
        "آیا قطرات آب روی حاشیه برگ هستند یا تمام سطح برگ؟",
        "آیا تغییرات دمای برگ و VPD در طول روز ثبت شده‌اند؟"
    ])

    out["limitations_fa"] = [
        "VPD معادل نرخ تعرق نیست.",
        "VPD معادل شدت تنفس یا فتوسنتز نیست.",
        "تشخیص قطعی بسته شدن روزنه از VPD مجاز نیست.",
        "رطوبت حجمی بدون شناخت بستر کافی نیست.",
        "شار محاسباتی روزنه‌ای، تعرق کل گیاه نیست.",
        "هیچ فرمان خودکار به تجهیزات صادر نمی‌شود."
    ]

    from .leaf_energy_science import analyze as energy_analyze
    out['leaf_energy'] = energy_analyze(data, out)
    out['references'] = list(dict.fromkeys(out['references'] + out['leaf_energy']['references']))
    from .gas_exchange_science import analyze as gas_analyze
    out['gas_exchange'] = gas_analyze(data, out)
    out['references'] = list(dict.fromkeys(out['references'] + out['gas_exchange']['references']))
    return out

def report_lines(analysis):
    lines = ["تحلیل تخصصی روابط آب، گیاه و اتمسفر"]

    labels = {
        "air_vpd_kpa": "VPD هوا",
        "leaf_vpd_kpa": "VPD برگ",
        "leaf_air_delta_c": "اختلاف دمای برگ و هوا",
    }

    for key,label in labels.items():
        value = analysis.get(key)
        if value is not None:
            unit = "°C" if key.endswith("_c") else "kPa"
            lines.append(f"{label}: {value:.3f} {unit}")

    for item in analysis["findings"]:
        lines.append(item["interpretation_fa"])
        lines.append(
            "توضیحات جایگزین: "
            + "؛ ".join(item["alternatives_fa"])
        )

    flux = analysis["estimated_stomatal_flux"]
    if flux is not None:
        lines.append(
            "برآورد شار روزنه‌ای: "
            f"{flux['mmol_m2_s']:.3f} mmol/m²/s"
        )
    else:
        lines.append(
            "داده کافی برای برآورد عددی نرخ تعرق وجود ندارد."
        )

    from .leaf_energy_science import report_lines as energy_lines
    if analysis.get('leaf_energy'):
        lines.extend(energy_lines(analysis['leaf_energy']))
    from .gas_exchange_science import report_lines as gas_lines
    if analysis.get('gas_exchange'):
        lines.extend(gas_lines(analysis['gas_exchange']))
    lines.extend(analysis["limitations_fa"])
    return lines

def answer(question, analysis):
    q = question.lower().translate(str.maketrans("يك","یک"))

    groups = [
        (("تنفس",), ("VPD08","VPD09")),
        (("روزنه","aba","آبا"), ("VPD02","VPD03","VPD04","VPD09")),
        (("قطره","تعریق","شبنم","میعان"), ("VPD11","VPD12")),
        (("ریشه","بستر","جذب","آبیاری"), ("VPD03","VPD13","VPD14","VPD15")),
        (("کلسیم","گلگاه"), ("VPD16",)),
        (("شب","شبانه"), ("VPD10","VPD17")),
        (("نور","تابش","فتوسنتز"), ("VPD09","VPD22")),
        (("باد","فن","لایه مرزی"), ("VPD05","VPD06")),
        (("مصرف آب","کارایی"), ("VPD20","VPD21")),
        (("vpd","وی پی دی","تعرق"), ("VPD01","VPD02","VPD24")),
        (("روند","مزمن"), ("VPD19","VPD23")),
    ]

    ids = set()
    for terms,rule_ids in groups:
        if any(term in q for term in terms):
            ids.update(rule_ids)

    from .leaf_energy_science import answer as energy_answer
    energy = analysis.get('leaf_energy')
    advanced = energy_answer(question, energy) if energy else None
    from .gas_exchange_science import answer as gas_answer
    gas = analysis.get('gas_exchange')
    gas_text = gas_answer(question, gas) if gas else None
    advanced = '\n'.join(x for x in (advanced, gas_text) if x) or None
    if not ids:
        return advanced

    lines = [advanced] if advanced else []
    for code,title,mechanism,limit in RULES:
        if code in ids:
            lines.extend([title+": "+mechanism,limit])

    if ids.intersection(
        {"VPD01","VPD02","VPD06","VPD12","VPD24"}
    ):
        lines.extend(report_lines(analysis)[1:])

    if "VPD02" in ids:
        lines.append(
            "سؤال تکمیلی: آیا هدایت روزنه‌ای اندازه‌گیری شده است؟"
        )
    elif "VPD12" in ids:
        lines.append(
            "سؤال تکمیلی: قطرات روی حاشیه برگ هستند یا تمام سطح؟"
        )
    elif "VPD13" in ids:
        lines.append(
            "سؤال تکمیلی: نوع بستر و وضعیت زهکشی چیست؟"
        )

    return "\n".join(dict.fromkeys(lines))
