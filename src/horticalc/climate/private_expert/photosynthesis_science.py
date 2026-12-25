"""Private C3 biochemical photosynthesis engine."""

from math import sqrt, exp, isfinite

REFERENCES = [
    "Farquhar, von Caemmerer and Berry (1980). A biochemical model of photosynthetic CO2 assimilation in leaves of C3 species. Planta 149:78-90. DOI:10.1007/BF00386231",
    "Bernacchi et al. (2001). Improved temperature response functions for models of Rubisco-limited photosynthesis.",
    "von Caemmerer (2000). Biochemical Models of Leaf Photosynthesis.",
    "Sharkey et al. (2007). Fitting photosynthetic carbon dioxide response curves for C3 leaves.",
    "Medlyn et al. (2011). Global Change Biology. DOI:10.1111/j.1365-2486.2010.02375.x",
]

def num(x):
    return (
        isinstance(x,(int,float))
        and not isinstance(x,bool)
        and isfinite(x)
    )

def arrhenius(p25,ha,temp_c):
    if not all(num(x) for x in (p25,ha,temp_c)):
        return None

    if p25 < 0 or ha < 0:
        return None

    if not -40 <= temp_c <= 70:
        return None

    tk = temp_c+273.15
    tref = 298.15
    r = 8.314462618

    try:
        value = p25*exp(
            ha/r*(1/tref-1/tk)
        )
        return value if isfinite(value) else None
    except OverflowError:
        return None

def electron_transport(ppfd,jmax,alpha,theta):
    if not all(
        num(x) for x in
        (ppfd,jmax,alpha,theta)
    ):
        return None

    if (
        ppfd < 0 or jmax < 0
        or not 0 <= alpha <= 1
        or not 0 < theta <= 1
    ):
        return None

    x = alpha*ppfd
    b = x+jmax

    if b == 0:
        return 0.0

    disc = b*b-4*theta*x*jmax

    if disc < 0:
        if disc > -1e-10*b*b:
            disc = 0.0
        else:
            return None

    return 2*x*jmax/(b+sqrt(disc))

def fvcb(ci,oxygen,vcmax,kc,ko,gamma,j,rd,tpu=None):
    vals = (ci,oxygen,vcmax,kc,ko,gamma,j,rd)

    if not all(num(x) for x in vals):
        return None

    if any(x < 0 for x in vals):
        return None

    if kc <= 0 or ko <= 0:
        return None

    if 4*ci+8*gamma <= 0:
        return None

    ac = vcmax*(ci-gamma)/(
        ci+kc*(1+oxygen/ko)
    )

    aj = j*(ci-gamma)/(
        4*ci+8*gamma
    )

    rates = {
        "rubisco": ac,
        "electron_transport": aj,
    }

    if tpu is not None:
        if not num(tpu) or tpu < 0:
            return None

        rates["tpu"] = 3*tpu

    limit = min(rates,key=rates.get)

    return {
        "gross_limited_rates_umol_m2_s": rates,
        "net_assimilation_umol_m2_s":
            rates[limit]-rd,
        "limiting_branch": limit,
        "respiration_umol_m2_s": rd,
        "tpu_included": tpu is not None,
        "scope": "simplified_C3_FvCB",
        "ci_used_as_carboxylation_co2_proxy": True,
    }

RULES = [
    ("PHOTO01","ظرفیت روبیسکو",
     "ظرفیت کربوکسیلاسیون روبیسکو یکی از محدودیت‌های اصلی جذب کربن است.",
     "Vcmax از دمای هوا یا CO2 محیط به تنهایی قابل تعیین نیست."),

    ("PHOTO02","بازسازی RuBP",
     "انتقال الکترون در تامین انرژی و قدرت احیا برای بازسازی RuBP نقش دارد.",
     "PPFD با نرخ انتقال الکترون یکسان نیست."),

    ("PHOTO03","محدودیت TPU",
     "مصرف و انتقال محصولات فتوسنتزی ممکن است ظرفیت جذب کربن را محدود کند.",
     "TPU باید از داده معتبر یا برازش منحنی تبادل گازی تعیین شود."),

    ("PHOTO04","عامل محدودکننده",
     "عامل محدودکننده فتوسنتز ممکن است با تغییر نور، دما و CO2 تغییر کند.",
     "عامل محدودکننده مدل، تشخیص قطعی وضعیت واقعی گیاه نیست."),

    ("PHOTO05","CO2 بین سلولی",
     "غلظت CO2 بین سلولی با هدایت روزنه‌ای و مصرف کربن ارتباط دارد.",
     "CO2 محیط جایگزین مستقیم Ci نیست."),

    ("PHOTO06","هدایت مزوفیل",
     "غلظت CO2 محل کربوکسیلاسیون ممکن است از Ci کمتر باشد.",
     "مدل مبتنی بر Ci نیازمند پارامترهای سازگار با همین فرض است."),

    ("PHOTO07","نقطه جبران CO2",
     "گاما استار با نقطه جبران CO2 در نبود تنفس میتوکندریایی مرتبط است.",
     "گاما استار با نقطه جبران خالص کل برگ یکسان نیست."),

    ("PHOTO08","رقابت اکسیژن",
     "اکسیژن و CO2 در واکنش‌های روبیسکو رقابت دارند.",
     "افزایش CO2 می‌تواند سهم نسبی تنفس نوری را تغییر دهد."),

    ("PHOTO09","تنفس نوری",
     "تنفس نوری بخشی از کربن تثبیت‌شده و انرژی را مصرف می‌کند.",
     "تنفس نوری نباید با تعرق یا تنفس تاریکی اشتباه شود."),

    ("PHOTO10","تنفس روزانه",
     "تنفس غیرنوری در روشنایی نیز ادامه دارد.",
     "نرخ تنفس تاریکی الزاماً برابر Rd در روشنایی نیست."),

    ("PHOTO11","پاسخ دمایی",
     "پارامترهای بیوشیمیایی فتوسنتز به دمای برگ وابسته‌اند.",
     "مدل آرنیوس ساده افت ظرفیت در دماهای بسیار بالا را توصیف نمی‌کند."),

    ("PHOTO12","نور اشباع",
     "پاسخ فتوسنتز به نور معمولاً در نور بالا کاهش شیب پیدا می‌کند.",
     "نقطه اشباع نور برای همه محصولات و شرایط یکسان نیست."),

    ("PHOTO13","نور کم",
     "در نور محدود، افزایش CO2 ممکن است پاسخ محدودتری ایجاد کند.",
     "مقدار دقیق پاسخ به وضعیت بیوشیمیایی و هدایت CO2 وابسته است."),

    ("PHOTO14","نور زیاد",
     "تابش زیاد در شرایط محدودیت مصرف انرژی می‌تواند فشار بر سامانه فتوسنتزی را افزایش دهد.",
     "نور زیاد به تنهایی اثبات آسیب نوری نیست."),

    ("PHOTO15","فتومهاری",
     "اختلال یا تنظیم کاهشی سامانه فتوسنتزی ممکن است در شرایط نور اضافی رخ دهد.",
     "تشخیص فتومهاری نیازمند شواهدی مانند فلورسانس کلروفیل است."),

    ("PHOTO16","تنش آبی",
     "تنش آبی ممکن است ابتدا هدایت روزنه‌ای و سپس فرایندهای غیرروزنه‌ای را محدود کند.",
     "ترتیب و شدت پاسخ به گونه و شرایط وابسته است."),

    ("PHOTO17","دمای بالا",
     "دمای بالا می‌تواند تنفس، تنفس نوری و ظرفیت بیوشیمیایی را تغییر دهد.",
     "دمای بالا الزاماً به معنی توقف فتوسنتز نیست."),

    ("PHOTO18","دمای پایین",
     "دمای پایین ممکن است سرعت واکنش‌های آنزیمی و مصرف محصولات فتوسنتزی را محدود کند.",
     "پاسخ دمایی به سازگاری و گونه وابسته است."),

    ("PHOTO19","تغذیه و ظرفیت",
     "وضعیت تغذیه گیاه می‌تواند ظرفیت آنزیمی و فتوسنتزی را تغییر دهد.",
     "از داده اقلیم نمی‌توان کمبود عنصر غذایی را قطعی تشخیص داد."),

    ("PHOTO20","منبع و مخزن",
     "ظرفیت مصرف و ذخیره مواد فتوسنتزی بر عملکرد منبع کربن اثر می‌گذارد.",
     "فتوسنتز بالای یک برگ تضمین عملکرد بالای محصول نیست."),

    ("PHOTO21","القای فتوسنتز",
     "پس از افزایش نور، فعال شدن فتوسنتز و باز شدن روزنه‌ها ممکن است زمان‌بر باشد.",
     "مدل پایدار تمام رفتار گذرای گیاه را پوشش نمی‌دهد."),

    ("PHOTO22","سازگاری نوری",
     "برگ‌های آفتاب و سایه می‌توانند ظرفیت فتوسنتزی متفاوتی داشته باشند.",
     "پارامترهای یک برگ نباید بدون بررسی به کل تاج تعمیم داده شوند."),

    ("PHOTO23","مسیر C3",
     "مدل FvCB برای توصیف فتوسنتز بیوشیمیایی گیاهان C3 توسعه یافته است.",
     "نباید مستقیماً برای گیاهان C4 یا CAM استفاده شود."),

    ("PHOTO24","کربن خالص",
     "جذب خالص کربن در مقیاس برگ با موازنه کربن کل گیاه متفاوت است.",
     "برآورد رشد به تنفس اندام‌ها و تخصیص کربن نیز نیاز دارد."),

    ("PHOTO25","برهمکنش اقلیم",
     "نور، CO2، دما، VPD و وضعیت آبی می‌توانند به صورت همزمان محدودکننده باشند.",
     "بهینه سازی مستقل هر متغیر الزاماً بهینه سازی کل سامانه نیست."),
]

def analyze(data):
    ppfd = data.get("ppfd_umol_m2_s")
    temp = data.get("leaf_temp_c")

    j = electron_transport(
        ppfd,
        data.get("jmax_at_leaf_temp_umol_m2_s"),
        data.get("effective_quantum_yield"),
        data.get("electron_transport_curvature")
    )

    measured_j = data.get(
        "electron_transport_umol_m2_s"
    )

    if num(measured_j) and measured_j >= 0:
        j = measured_j

    model = None

    if data.get("photosynthetic_pathway") == "C3":
        model = fvcb(
            data.get("ci_umol_mol"),
            data.get("oxygen_mmol_mol"),
            data.get("vcmax_at_leaf_temp_umol_m2_s"),
            data.get("kc_at_leaf_temp_umol_mol"),
            data.get("ko_at_leaf_temp_mmol_mol"),
            data.get("gamma_star_at_leaf_temp_umol_mol"),
            j,
            data.get("rd_at_leaf_temp_umol_m2_s"),
            data.get("tpu_at_leaf_temp_umol_m2_s")
        )

    findings = [
        "فتوسنتز تابع همزمان ظرفیت بیوشیمیایی، انتقال CO2، انرژی نور و وضعیت آبی است."
    ]

    if num(ppfd) and ppfd == 0:
        findings.append(
            "نور فتوسنتزی ثبت‌شده صفر است؛ جذب فتوسنتزی وابسته به نور نباید مثبت فرض شود."
        )

    if num(temp):
        findings.append(
            "پارامترهای مدل باید در دمای واقعی برگ معتبر باشند."
        )

    if model is not None:
        labels = {
            "rubisco": "ظرفیت روبیسکو",
            "electron_transport": "انتقال الکترون",
            "tpu": "مصرف تریوز فسفات",
        }

        findings.append(
            "شاخه محدودکننده در مدل: "
            + labels[model["limiting_branch"]]
        )

        if not model["tpu_included"]:
            findings.append(
                "محدودیت TPU به دلیل نبود پارامتر معتبر بررسی نشده است."
            )

    return {
        "model": model,
        "electron_transport_umol_m2_s": j,
        "findings": findings,
        "references": REFERENCES,
        "automatic_control": False,
        "confirmed_diagnosis": False,
    }

def report_lines(result):
    lines = ["تحلیل بیوشیمیایی فتوسنتز C3"]
    lines.extend(result["findings"])

    model = result["model"]

    if model is None:
        lines.append(
            "پارامترهای کافی برای حل عددی مدل FvCB موجود نیست."
        )
    else:
        a = model["net_assimilation_umol_m2_s"]

        lines.append(
            f"جذب خالص کربن مدل: {a:.4f} µmol/m²/s"
        )

        for key,value in model[
            "gross_limited_rates_umol_m2_s"
        ].items():
            lines.append(
                f"{key}: {value:.4f} µmol/m²/s"
            )

        lines.append(
            "نتیجه برآورد مشروط مدل است، نه اندازه‌گیری مستقیم فتوسنتز."
        )

    return lines

def answer(question,result):
    q = question.lower().translate(
        str.maketrans("يك","یک")
    )

    groups = [
        (("روبیسکو","vcmax","فارکوهار","fvcb"),
         ("PHOTO01","PHOTO02","PHOTO03","PHOTO04")),

        (("نور","تابش","ppfd","jmax"),
         ("PHOTO02","PHOTO12","PHOTO13",
          "PHOTO14","PHOTO15","PHOTO21")),

        (("co2","co₂","کربن","دی اکسید"),
         ("PHOTO05","PHOTO06","PHOTO07",
          "PHOTO08","PHOTO13")),

        (("تنفس","تنفس نوری"),
         ("PHOTO07","PHOTO09","PHOTO10","PHOTO17")),

        (("دما","گرما","سرما"),
         ("PHOTO11","PHOTO17","PHOTO18")),

        (("آب","تعرق","vpd","روزنه"),
         ("PHOTO05","PHOTO06","PHOTO16","PHOTO25")),

        (("رشد","عملکرد","میوه"),
         ("PHOTO03","PHOTO19","PHOTO20","PHOTO24")),

        (("سایه","تاج"),
         ("PHOTO21","PHOTO22")),

        (("فتوسنتز","فتوسنتزی"),
         ("PHOTO01","PHOTO02","PHOTO03",
          "PHOTO04","PHOTO23","PHOTO25")),
    ]

    ids = set()

    for terms,codes in groups:
        if any(term in q for term in terms):
            ids.update(codes)

    if not ids:
        return None

    lines = []

    for code,title,mechanism,limit in RULES:
        if code in ids:
            lines.extend([
                title+": "+mechanism,
                "محدودیت: "+limit
            ])

    lines.extend(report_lines(result)[1:])

    if result["model"] is None:
        lines.append(
            "سؤال تکمیلی: آیا داده تبادل گازی، Ci یا پارامترهای کالیبره‌شده فتوسنتز محصول موجود است؟"
        )

    return "\n".join(dict.fromkeys(lines))
