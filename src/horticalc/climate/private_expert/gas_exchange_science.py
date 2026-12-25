"""Private gas exchange and plant hydraulics models."""

from math import sqrt, isfinite

REFERENCES = [
    "Medlyn et al. (2011). Reconciling the optimal and empirical approaches to modelling stomatal conductance. Global Change Biology. DOI:10.1111/j.1365-2486.2010.02375.x",
    "Ball, Woodrow and Berry (1987). A model predicting stomatal conductance and its contribution to the control of photosynthesis.",
    "Farquhar, von Caemmerer and Berry (1980). A biochemical model of photosynthetic CO2 assimilation in leaves of C3 species.",
    "Buckley (2017). Modeling stomatal conductance. Plant Physiology. DOI:10.1104/pp.16.01772",
    "Grossiord et al. (2020). Plant responses to rising vapor pressure deficit. New Phytologist. DOI:10.1111/nph.16485",
    "Tyree and Zimmermann. Xylem Structure and the Ascent of Sap.",
    "Atkin and Tjoelker (2003). Thermal acclimation and the dynamic response of plant respiration to temperature.",
]

def num(x):
    return (
        isinstance(x,(int,float))
        and not isinstance(x,bool)
        and isfinite(x)
    )

def medlyn(a,cs,d,g0,g1):
    if not all(num(x) for x in (a,cs,d,g0,g1)):
        return None
    if a < 0 or cs <= 0 or d <= 0:
        return None
    if g0 < 0 or g1 < 0:
        return None
    return g0+1.6*(1+g1/sqrt(d))*a/cs

def ball_berry(a,cs,hs,g0,m):
    if not all(num(x) for x in (a,cs,hs,g0,m)):
        return None
    if a < 0 or cs <= 0 or not 0 <= hs <= 1:
        return None
    if g0 < 0 or m < 0:
        return None
    return g0+m*a*hs/cs

def hydraulic_supply(k,psi_root,psi_leaf):
    if not all(num(x) for x in (k,psi_root,psi_leaf)):
        return None
    if k < 0:
        return None
    return k*(psi_root-psi_leaf)

def respiration_q10(r_ref,t,t_ref,q10):
    if not all(num(x) for x in (r_ref,t,t_ref,q10)):
        return None
    if r_ref < 0 or q10 <= 0:
        return None
    if not -40 <= t <= 70:
        return None
    if not -40 <= t_ref <= 70:
        return None
    try:
        value = r_ref*q10**((t-t_ref)/10)
        return value if isfinite(value) else None
    except OverflowError:
        return None

RULES = [
    ("GAS01","فتوسنتز خالص",
     "جذب خالص CO2 حاصل فتوسنتز و فرایندهای آزادکننده CO2 است.",
     "PPFD به تنهایی نرخ جذب خالص کربن را تعیین نمی‌کند."),

    ("GAS02","هدایت روزنه‌ای",
     "روزنه‌ها مسیر مشترک ورود CO2 و خروج بخار آب هستند.",
     "هدایت بخار آب و هدایت CO2 باید از نظر واحد و نوع گاز تفکیک شوند."),

    ("GAS03","مدل Medlyn",
     "مدل Medlyn جذب کربن، CO2 سطح برگ و VPD را با هدایت روزنه‌ای مرتبط می‌کند.",
     "پارامترهای g0 و g1 باید متناسب با محصول و شرایط کالیبره شوند."),

    ("GAS04","مدل Ball-Berry",
     "هدایت روزنه‌ای در این مدل با جذب خالص کربن و رطوبت سطح برگ مرتبط است.",
     "رطوبت نسبی هوای گلخانه الزاماً برابر رطوبت سطح برگ نیست."),

    ("GAS05","پاسخ غیرخطی",
     "افزایش VPD ممکن است ابتدا تقاضای تبخیری را افزایش دهد و سپس پاسخ روزنه‌ای آن را محدود کند.",
     "شکل منحنی پاسخ برای همه گونه‌ها یکسان نیست."),

    ("GAS06","محدودیت روزنه‌ای",
     "کاهش هدایت روزنه‌ای می‌تواند ورود CO2 را محدود کند.",
     "افت فتوسنتز الزاماً ناشی از بسته شدن روزنه نیست."),

    ("GAS07","محدودیت بیوشیمیایی",
     "ظرفیت روبیسکو، انتقال الکترون و مصرف محصولات فتوسنتزی می‌توانند جذب کربن را محدود کنند.",
     "تشخیص محدودیت بیوشیمیایی نیازمند داده تبادل گازی یا شواهد اختصاصی است."),

    ("GAS08","هدایت مزوفیل",
     "انتقال CO2 از فضای بین سلولی به کلروپلاست دارای مقاومت است.",
     "هدایت روزنه‌ای تنها مقاومت مسیر ورود CO2 نیست."),

    ("GAS09","CO2 بین سلولی",
     "غلظت CO2 بین سلولی حاصل تعامل جذب کربن و هدایت مسیر انتشار است.",
     "CO2 هوای گلخانه معادل CO2 بین سلولی نیست."),

    ("GAS10","تنفس نوری",
     "فعالیت اکسیژنازی روبیسکو در گیاهان C3 با تنفس نوری مرتبط است.",
     "تنفس نوری و تنفس میتوکندریایی فرایندهای متفاوت هستند."),

    ("GAS11","تنفس تاریکی",
     "تنفس میتوکندریایی به دما، مواد آلی و وضعیت متابولیکی وابسته است.",
     "VPD شاخص مستقیم تنفس تاریکی نیست."),

    ("GAS12","مدل Q10",
     "مدل Q10 پاسخ موضعی نرخ تنفس به تغییر دما را تقریب می‌زند.",
     "Q10 ثابت جهانی نیست و سازگاری حرارتی باید لحاظ شود."),

    ("GAS13","کارایی ذاتی آب",
     "نسبت جذب خالص CO2 به هدایت روزنه‌ای شاخص کارایی ذاتی مصرف آب است.",
     "کارایی ذاتی برگ معادل کارایی مصرف آب کل گلخانه نیست."),

    ("GAS14","کارایی لحظه‌ای آب",
     "نسبت جذب خالص کربن به شار تعرق شاخص کارایی لحظه‌ای برگ است.",
     "این شاخص بدون اندازه‌گیری یا برآورد معتبر تعرق قابل محاسبه نیست."),

    ("GAS15","افزایش CO2",
     "افزایش CO2 می‌تواند جذب کربن و رفتار روزنه‌ای را تغییر دهد.",
     "پاسخ به CO2 تابع نور، دما، گونه و ظرفیت مصرف مواد فتوسنتزی است."),

    ("HYD01","پیوستار هیدرولیکی",
     "انتقال آب در مسیر بستر، ریشه، ساقه و برگ به اختلاف پتانسیل آب و هدایت هیدرولیکی وابسته است.",
     "رطوبت حجمی بستر جایگزین پتانسیل آب نیست."),

    ("HYD02","پتانسیل آب",
     "آب در مسیرهای هیدرولیکی تحت اثر اختلاف پتانسیل کل حرکت می‌کند.",
     "پتانسیل اسمزی، فشاری، ماتریک و گرانشی باید متناسب با مسیر بررسی شوند."),

    ("HYD03","هدایت ریشه",
     "هدایت هیدرولیکی ریشه با دما، وضعیت ریشه و ویژگی‌های غشایی تغییر می‌کند.",
     "دمای پایین ریشه به تنهایی مقدار کاهش جذب را مشخص نمی‌کند."),

    ("HYD04","کاویتاسیون",
     "کشش شدید آب در آوند چوبی ممکن است با تشکیل آمبولی و افت هدایت همراه شود.",
     "VPD بالا به تنهایی اثبات کاویتاسیون نیست."),

    ("HYD05","ذخیره آب گیاه",
     "بافت‌های گیاه می‌توانند بخشی از اختلاف زمانی جذب و تعرق را جبران کنند.",
     "جذب آب ریشه و تعرق برگ در هر لحظه الزاماً برابر نیستند."),

    ("HYD06","پژمردگی",
     "پژمردگی ممکن است با کاهش فشار تورژسانس مرتبط باشد.",
     "پژمردگی می‌تواند ناشی از محدودیت آب، اختلال ریشه یا عوامل دیگر باشد."),

    ("HYD07","بازیابی شبانه",
     "کاهش تقاضای تبخیری ممکن است امکان بازیابی وضعیت آبی گیاه را فراهم کند.",
     "بهبود شبانه به تنهایی علت تنش روزانه را اثبات نمی‌کند."),

    ("HYD08","تنش اسمزی",
     "کاهش پتانسیل اسمزی محیط ریشه می‌تواند جذب آب را محدود کند.",
     "بستر مرطوب الزاماً به معنی نبود تنش آبی نیست."),

    ("HYD09","ناهمگنی تاج",
     "برگ‌های آفتاب‌گیر و سایه‌گیر ممکن است هدایت و وضعیت آبی متفاوتی داشته باشند.",
     "یک برگ نماینده قطعی تمام تاج گیاه نیست."),

    ("HYD10","تأخیر پاسخ",
     "تغییرات روزنه، ذخیره آب بافت و جذب ریشه ممکن است با تأخیرهای متفاوت رخ دهند.",
     "پاسخ لحظه‌ای نباید به عنوان تعادل پایدار تفسیر شود."),
]

def analyze(data,vapor):
    a = data.get("net_assimilation_umol_m2_s")
    cs = data.get("leaf_surface_co2_umol_mol")
    d = data.get("leaf_surface_vpd_kpa")
    gs = data.get("stomatal_conductance_water_mol_m2_s")
    hs = data.get("leaf_surface_rh_fraction")
    e = data.get("measured_transpiration_mmol_m2_s")

    models = {
        "medlyn_gs_mol_m2_s": medlyn(
            a,cs,d,
            data.get("medlyn_g0"),
            data.get("medlyn_g1")
        ),
        "ball_berry_gs_mol_m2_s": ball_berry(
            a,cs,hs,
            data.get("ball_berry_g0"),
            data.get("ball_berry_m")
        ),
        "hydraulic_flux_mmol_m2_s": hydraulic_supply(
            data.get("hydraulic_conductance_mmol_m2_s_mpa"),
            data.get("root_water_potential_mpa"),
            data.get("leaf_water_potential_mpa")
        ),
        "respiration_umol_m2_s": respiration_q10(
            data.get("reference_respiration_umol_m2_s"),
            data.get("leaf_temp_c"),
            data.get("respiration_reference_temp_c"),
            data.get("respiration_q10")
        ),
        "intrinsic_wue_umol_mol":
            a/gs if num(a) and num(gs) and gs > 0 else None,
        "instantaneous_wue_umol_mmol":
            a/e if num(a) and num(e) and e > 0 else None,
    }

    findings = [
        "هدایت روزنه‌ای، فتوسنتز، تعرق و تنفس باید به صورت متغیرهای مستقل تحلیل شوند."
    ]

    lv = vapor.get("leaf_vpd_kpa")

    if num(lv) and lv > 0:
        findings.append(
            "گرادیان خروج بخار آب وجود دارد، اما میزان هدایت روزنه‌ای و تأمین آب تعیین‌کننده پاسخ واقعی هستند."
        )

    if num(a) and a < 0:
        findings.append(
            "تبادل خالص CO2 منفی است؛ مدل روزنه‌ای مبتنی بر جذب مثبت کربن در این وضعیت استفاده نمی‌شود."
        )

    if num(gs) and gs == 0:
        findings.append(
            "هدایت روزنه‌ای گزارش‌شده صفر است؛ اتلاف کوتیکولی همچنان ممکن است."
        )

    if num(e) and e < 0:
        findings.append(
            "شار تعرق منفی گزارش شده است؛ قرارداد علامت و اعتبار اندازه‌گیری بررسی شود."
        )

    from .photosynthesis_science import analyze as photo_analyze
    photo = photo_analyze(data)
    from .coupled_physiology import analyze as coupled_analyze
    coupled = coupled_analyze(data)
    return {
        'photosynthesis': photo,
        'coupled_physiology': coupled,
        "models": models,
        "findings": findings,
        'references': list(dict.fromkeys(REFERENCES + photo['references'] + coupled['references'])),
        "missing_model_count": sum(
            value is None for value in models.values()
        ),
        "automatic_control": False,
        "confirmed_diagnosis": False,
    }

def report_lines(result):
    lines = ["تحلیل تخصصی تبادل گازی و هیدرولیک گیاه"]

    labels = {
        "medlyn_gs_mol_m2_s":
            ("هدایت روزنه‌ای مدل Medlyn","mol/m²/s"),
        "ball_berry_gs_mol_m2_s":
            ("هدایت روزنه‌ای مدل Ball-Berry","mol/m²/s"),
        "hydraulic_flux_mmol_m2_s":
            ("شار هیدرولیکی مدل","mmol/m²/s"),
        "respiration_umol_m2_s":
            ("تنفس برآوردی مدل Q10","µmol/m²/s"),
        "intrinsic_wue_umol_mol":
            ("کارایی ذاتی مصرف آب","µmol/mol"),
        "instantaneous_wue_umol_mmol":
            ("کارایی لحظه‌ای مصرف آب","µmol/mmol"),
    }

    lines.extend(result["findings"])

    for key,value in result["models"].items():
        if value is not None:
            label,unit = labels[key]
            lines.append(f"{label}: {value:.4f} {unit}")

    if result["missing_model_count"]:
        lines.append(
            "برخی مدل‌ها به دلیل نبود ورودی یا پارامتر معتبر حل نشده‌اند."
        )

    from .photosynthesis_science import report_lines as photo_lines
    if result.get('photosynthesis'):
        lines.extend(photo_lines(result['photosynthesis']))
    from .coupled_physiology import report_lines as coupled_lines
    if result.get('coupled_physiology'):
        lines.extend(coupled_lines(result['coupled_physiology']))
    return lines

def answer(question,result):
    q = question.lower().translate(str.maketrans("يك","یک"))

    groups = [
        (("روزنه","medlyn","مدلین","بال بری","ball"),
         ("GAS02","GAS03","GAS04","GAS05","GAS06")),
        (("فتوسنتز","روبیسکو","کربن","co2","co₂"),
         ("GAS01","GAS06","GAS07","GAS08","GAS09","GAS15")),
        (("تنفس","q10"),
         ("GAS10","GAS11","GAS12")),
        (("کارایی","wue","راندمان"),
         ("GAS13","GAS14")),
        (("هیدرولیک","پتانسیل","جذب","ریشه"),
         ("HYD01","HYD02","HYD03","HYD08")),
        (("پژمردگی","پژمرده","تورژسانس"),
         ("HYD05","HYD06","HYD07")),
        (("کاویتاسیون","آمبولی"),
         ("HYD04",)),
        (("تاج","سایه","آفتاب"),
         ("HYD09",)),
        (("تاخیر","تأخیر","روند","بازیابی"),
         ("HYD05","HYD07","HYD10")),
        (("vpd","وی پی دی","تعرق"),
         ("GAS05","HYD01","HYD05")),
    ]

    ids = set()
    for terms,codes in groups:
        if any(term in q for term in terms):
            ids.update(codes)

    from .photosynthesis_science import answer as photo_answer
    photo = result.get('photosynthesis')
    advanced = photo_answer(question, photo) if photo else None
    from .coupled_physiology import answer as coupled_answer
    coupled = result.get('coupled_physiology')
    ct = coupled_answer(question,coupled) if coupled else None
    advanced = '\n'.join(x for x in (advanced,ct) if x) or None
    if not ids:
        return advanced

    lines = [advanced] if advanced else []

    for code,title,mechanism,limit in RULES:
        if code in ids:
            lines.extend([
                title+": "+mechanism,
                "محدودیت: "+limit
            ])

    lines.extend(report_lines(result)[1:])

    if ids.intersection({"HYD01","HYD06"}):
        lines.append(
            "سؤال تکمیلی: نوع بستر، وضعیت زهکشی و زمان بروز پژمردگی چیست؟"
        )
    elif ids.intersection({"GAS03","GAS06"}):
        lines.append(
            "سؤال تکمیلی: آیا هدایت روزنه‌ای یا جذب خالص CO2 اندازه‌گیری شده است؟"
        )

    return "\n".join(dict.fromkeys(lines))
