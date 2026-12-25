
"""CL125: PSII photochemistry and photoprotection.
No universal crop stress thresholds.
No automatic equipment control.
"""

from math import isfinite, exp

REFERENCES = [
    "Maxwell and Johnson (2000). Chlorophyll fluorescence: a practical guide. J Exp Bot 51:659-668.",
    "Kramer et al. (2004). New fluorescence parameters for the determination of QA redox state and excitation energy fluxes. Photosynth Res 79:209-218.",
    "Baker (2008). Chlorophyll fluorescence: a probe of photosynthesis in vivo. Annu Rev Plant Biol 59:89-113.",
    "Ruban (2016). Nonphotochemical chlorophyll fluorescence quenching. Plant Physiol 170:1903-1916.",
    "Aro et al. (1993). Photoinhibition of photosystem II. Biochim Biophys Acta 1143:113-134.",
]

RULES = [
    "افزایش نور الزاماً موجب افزایش جذب خالص کربن نمی شود.",
    "فتوشیمی و تثبیت کربن دو فرایند مرتبط اما متفاوت هستند.",
    "کاهش بازده عملیاتی PSII الزاماً آسیب فتوسیستم نیست.",
    "NPQ بالا می تواند بیانگر حفاظت فعال برگ باشد.",
    "NPQ پایین الزاماً نشانه سلامت فتوسیستم نیست.",
    "اتلاف تنظیم نشده انرژی معادل اندازه گیری مستقیم ROS نیست.",
    "فتومهاری حاصل برهم کنش آسیب و ظرفیت ترمیم است.",
    "پروتئین D1 در چرخه آسیب و ترمیم PSII نقش دارد.",
    "دمای پایین ممکن است مصرف بیوشیمیایی انرژی را محدود کند.",
    "نور زیاد همراه دمای پایین می تواند عدم تعادل انرژی ایجاد کند.",
    "دمای بالا ممکن است ترمیم فتوسیستم و بیوشیمی را مختل کند.",
    "کمبود CO2 کلروپلاست می تواند مصرف انرژی فتوشیمیایی را محدود کند.",
    "بسته شدن روزنه ها ممکن است محدودیت کربن را تشدید کند.",
    "مقاومت مزوفیل می تواند با وجود Ci کافی جذب کربن را محدود کند.",
    "تنش آبی ممکن است هم محدودیت انتشار و هم محدودیت بیوشیمی ایجاد کند.",
    "چرخه زانتوفیل در حفاظت فتوشیمیایی نقش دارد.",
    "گرادیان پروتون تیلاکوئید در تنظیم اتلاف حرارتی نقش دارد.",
    "پروتئین PsbS در تنظیم بخش سریع NPQ اهمیت دارد.",
    "NPQ شامل مولفه هایی با سرعت بازیابی متفاوت است.",
    "کاهش Fv/Fm ممکن است ناشی از خاموشی پایدار یا آسیب باشد.",
    "مدت سازگاری تاریکی در تفسیر Fv/Fm اهمیت دارد.",
    "اندازه گیری منفرد Fv/Fm برای تشخیص علت کافی نیست.",
    "مقایسه زمانی باید تحت پروتکل اندازه گیری سازگار انجام شود.",
    "برگ آفتاب خورده و سایه خورده ظرفیت نوری متفاوتی دارند.",
    "سازگاری نوری بلندمدت با پاسخ کوتاه مدت متفاوت است.",
    "نور متغیر می تواند به دلیل تاخیر بازیابی NPQ جذب کربن را محدود کند.",
    "ETR بدون جذب نوری و سهم انرژی PSII تخمین مشروط است.",
    "انتقال الکترون الزاماً به طور کامل صرف تثبیت CO2 نمی شود.",
    "تنفس نوری یکی از مسیرهای مصرف انرژی فتوشیمیایی است.",
    "نرخ تولید ROS از PPFD به تنهایی قابل محاسبه نیست.",
    "DLI بالا به تنهایی فتومهاری را اثبات نمی کند.",
    "محدودیت مخزن مصرف کربن ممکن است بازخورد فتوسنتزی ایجاد کند.",
    "توصیه سایه اندازی باید هزینه کاهش فتوسنتز را نیز بررسی کند.",
    "افزایش CO2 بدون بررسی نور و ظرفیت بیوشیمی توصیه قطعی نیست.",
    "کالیبراسیون اختصاصی محصول و سن برگ برای تشخیص کمی ضروری است.",
]

def num(x):
    if isinstance(x, bool):
        return None
    if isinstance(x, (int,float)) and isfinite(x):
        return float(x)
    return None

def fluorescence(data):
    keys = ("fo","fm","fs","fm_prime")
    v = {k:num(data.get(k)) for k in keys}
    missing = [k for k in keys if v[k] is None]

    if missing:
        return {
            "status":"missing_inputs",
            "missing":missing,
        }

    fo,fm,fs,fmp = (v[k] for k in keys)

    if not (0 < fo < fm and 0 < fs <= fmp <= fm):
        return {"status":"invalid_fluorescence"}

    if data.get("protocol_verified") is not True:
        return {"status":"protocol_required"}

    fvfm = (fm-fo)/fm
    phi_psii = (fmp-fs)/fmp
    npq = (fm-fmp)/fmp

    # Complementary energy partition:
    phi_no = fs/fm
    phi_npq = fs/fmp - fs/fm

    result = {
        "status":"conditional_fluorescence",
        "fv_fm":fvfm,
        "phi_psii":phi_psii,
        "npq":npq,
        "phi_npq":phi_npq,
        "phi_no":phi_no,
        "energy_partition_residual":
            1-phi_psii-phi_npq-phi_no,
    }

    fop = num(data.get("fo_prime"))

    if fop is not None and 0 < fop <= fs and fop < fmp:
        qp = (fmp-fs)/(fmp-fop)
        result["qp"] = qp
        result["ql"] = qp*fop/fs

    ppfd = num(data.get("ppfd"))
    absorptance = num(data.get("absorptance"))
    psii_fraction = num(data.get("psii_fraction"))

    if (
        None not in (ppfd,absorptance,psii_fraction)
        and ppfd >= 0
        and 0 < absorptance <= 1
        and 0 < psii_fraction <= 1
    ):
        result["etr_umol_m2_s"] = (
            ppfd*absorptance*psii_fraction*phi_psii
        )
    else:
        result["etr_umol_m2_s"] = None

    return result

def advance_damage(damage, kd, kr, dt):
    """Conditional first-order damage-repair model.
    kd and kr: calibrated rates in s^-1.
    damage: dimensionless fraction.
    """

    d,kd,kr,dt = map(num,(damage,kd,kr,dt))

    if None in (d,kd,kr,dt):
        return None

    if not 0 <= d <= 1 or min(kd,kr,dt) < 0:
        return None

    total = kd+kr

    if total == 0:
        return d

    equilibrium = kd/total

    return equilibrium + (
        d-equilibrium
    )*exp(-total*dt)

def advance_npq(previous,target,dt,tau_on,tau_off):
    """Phenomenological NPQ relaxation.
    Time and time constants in seconds.
    """

    x,y,dt,on,off = map(
        num,(previous,target,dt,tau_on,tau_off)
    )

    if None in (x,y,dt,on,off):
        return None

    if min(x,y,dt) < 0 or min(on,off) <= 0:
        return None

    tau = on if y > x else off

    return y+(x-y)*exp(-dt/tau)

def recovery_analysis(history):
    if not isinstance(history,list) or len(history)<2:
        return {"status":"missing_history"}

    points = []

    for row in history:
        if not isinstance(row,dict):
            return {"status":"invalid_history"}

        t = num(row.get("elapsed_s"))
        value = num(row.get("fv_fm"))

        if (
            t is None or value is None
            or t < 0 or not 0 < value < 1
            or row.get("protocol_verified") is not True
        ):
            return {"status":"invalid_history"}

        points.append((t,value))

    if any(
        b[0] <= a[0]
        for a,b in zip(points,points[1:])
    ):
        return {"status":"invalid_time_order"}

    duration = points[-1][0]-points[0][0]
    change = points[-1][1]-points[0][1]

    return {
        "status":"descriptive_recovery",
        "duration_s":duration,
        "fv_fm_initial":points[0][1],
        "fv_fm_final":points[-1][1],
        "fv_fm_change":change,
        "mean_change_per_hour":change*3600/duration,
        "damage_confirmed":False,
    }

def analyze(data):
    result = {
        "status":"knowledge_available",
        "references":list(REFERENCES),
        "automatic_control":False,
    }

    params = data.get("photoprotection_parameters")

    if not isinstance(params,dict):
        result["missing"] = [
            "photoprotection_parameters"
        ]
        return result

    fl = fluorescence(params)
    result["fluorescence"] = fl
    result["status"] = fl["status"]

    result["recovery"] = recovery_analysis(
        params.get("recovery_history")
    )

    reference = params.get("parameter_reference")

    if isinstance(reference,str) and reference.strip():
        result["references"].append(reference)

        result["damage_model"] = advance_damage(
            params.get("initial_damage"),
            params.get("damage_rate_s"),
            params.get("repair_rate_s"),
            params.get("dt_s"),
        )

        result["npq_dynamic"] = advance_npq(
            params.get("initial_npq"),
            params.get("target_npq"),
            params.get("dt_s"),
            params.get("tau_on_s"),
            params.get("tau_off_s"),
        )

    result["diagnostic_hypotheses"] = [
        {
            "mechanism":"regulated_photoprotection",
            "evidence_required":"NPQ and relaxation history",
        },
        {
            "mechanism":"persistent_photoinhibition",
            "evidence_required":"standardized dark recovery and baseline",
        },
        {
            "mechanism":"carbon_sink_limitation",
            "evidence_required":"gas exchange and source-sink evidence",
        },
        {
            "mechanism":"diffusion_limitation",
            "evidence_required":"gs, gm, Ci and Cc",
        },
        {
            "mechanism":"thermal_biochemical_limitation",
            "evidence_required":"leaf temperature and calibrated kinetics",
        },
    ]

    return result

def report_lines(result):
    lines = [
        "تحلیل حفاظت فتوشیمیایی و فتومهاری",
        "وضعیت مدل: "+result["status"],
    ]

    fl = result.get("fluorescence",{})

    if fl.get("status") == "conditional_fluorescence":
        for key,label in (
            ("fv_fm","حداکثر بازده PSII"),
            ("phi_psii","بازده عملیاتی PSII"),
            ("npq","خاموشی غیرفتوشیمیایی"),
            ("phi_npq","سهم اتلاف تنظیم شده"),
            ("phi_no","سهم اتلاف تنظیم نشده"),
            ("qp","خاموشی فتوشیمیایی"),
            ("ql","شاخص بازبودن مراکز واکنش"),
            ("etr_umol_m2_s","انتقال الکترون برآوردی"),
        ):
            value = fl.get(key)

            if value is not None:
                lines.append(f"{label}: {value:.4f}")

    else:
        lines.append(
            "تشخیص عددی به داده معتبر فلورسانس نیاز دارد."
        )

    recovery = result.get("recovery",{})

    if recovery.get("status") == "descriptive_recovery":
        lines.append(
            f"تغییر Fv/Fm طی بازیابی: {recovery['fv_fm_change']:.4f}"
        )

    if result.get("damage_model") is not None:
        lines.append(
            f"سهم آسیب در مدل مشروط: {result['damage_model']:.4f}"
        )

    if result.get("npq_dynamic") is not None:
        lines.append(
            f"NPQ پیش بینی شده مشروط: {result['npq_dynamic']:.4f}"
        )

    lines.extend([
        "NPQ بالا به تنهایی نشانه آسیب نیست.",
        "کاهش بازده PSII به تنهایی فتومهاری پایدار را اثبات نمی کند.",
        "برای تفکیک محدودیت کربن، مزوفیل و فتوشیمی داده مکمل لازم است.",
        "هیچ فرمان خودکار سایه اندازی یا تغییر نور صادر نمی شود.",
    ])

    return lines

def answer(question,result):
    q = str(question).lower().translate(
        str.maketrans("يك","یک")
    )

    terms = (
        "فتومهاری","فتوشیمی","فلورسانس",
        "تنش نوری","نور اضافی","زانتوفیل",
        "اکسیژن فعال","فتوسیستم",
        "npq","psii","fv/fm","ros",
        "photoinhibition","photoprotection",
    )

    if not any(t in q for t in terms):
        return None

    lines = report_lines(result)

    if any(t in q for t in (
        "چرا","علت","چگونه","مکانیزم"
    )):
        lines.extend(RULES)

    return chr(10).join(dict.fromkeys(lines))


# CL126: private carbon balance extension

_cl126_previous_analyze = analyze
_cl126_previous_report_lines = report_lines
_cl126_previous_answer = answer

def analyze(data):
    from .carbon_balance_science import analyze as cb
    result = _cl126_previous_analyze(data)
    if isinstance(result,dict):
        carbon = cb(data)
        result["carbon_balance"] = carbon
        result["references"] = list(dict.fromkeys(
            list(result.get("references") or [])
            + carbon["references"]
        ))
    return result

def report_lines(result):
    from .carbon_balance_science import report_lines as cb
    lines = list(_cl126_previous_report_lines(result))
    if result.get("carbon_balance"):
        lines.extend(cb(result["carbon_balance"]))
    return list(dict.fromkeys(lines))

def answer(question,result):
    from .carbon_balance_science import answer as cb
    original = _cl126_previous_answer(question,result)
    carbon = result.get("carbon_balance")
    extra = cb(question,carbon) if carbon else None

    lines = []
    for text in (original,extra):
        if text:
            lines.extend(text.splitlines())

    return chr(10).join(dict.fromkeys(lines)) or None
