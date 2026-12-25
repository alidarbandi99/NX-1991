"""Dynamic stomatal physiology.
Explicit calibration and time-series forcing.
No automatic control or private cross-block access.
"""

from math import exp, expm1, isfinite

REFERENCES = [
    "Lawson and Blatt (2014). Plant Physiology 164:1556-1570. DOI:10.1104/pp.114.237107",
    "McAusland et al. (2016). New Phytologist 211:1209-1220.",
    "Vialet-Chabrand et al. (2017). Plant Physiology 174:583-598.",
    "Medlyn et al. (2011). Global Change Biology 17:2134-2144.",
    "Buckley (2017). Plant Physiology 174:572-582.",
]

MW = 0.01801528

def num(x):
    return (
        isinstance(x,(int,float))
        and not isinstance(x,bool)
        and isfinite(x)
    )

def valid(x,low,high):
    return num(x) and low<=x<=high

def saturation_vapor_pressure(t):
    return 0.6108*exp(
        17.27*t/(t+237.3)
    )

def leaf_vpd(air,leaf,rh):
    return (
        saturation_vapor_pressure(leaf)
        -saturation_vapor_pressure(air)*rh/100
    )

def combined_conductance(gs,gb):
    if gs<=0 or gb<=0:
        return 0.0

    return gs*gb/(gs+gb)

def water_flux(gs,gb,d,p):
    if d<0:
        return None

    return (
        combined_conductance(gs,gb)
        *d/p*1000
    )

def advance(gs,target,dt,tau_open,tau_close):
    tau = (
        tau_open
        if target>gs
        else tau_close
    )

    x = dt/tau

    end = (
        target
        +(gs-target)*exp(-x)
    )

    mean = (
        target
        +(gs-target)
        *(-expm1(-x))/x
    )

    return {
        "end":end,
        "mean":mean,
        "tau_s":tau,
        "direction":
            "opening" if target>gs
            else "closing" if target<gs
            else "equilibrium",
    }

def integrate_water(
    gs,target,dt,tau,gb,d,p
):
    """Composite midpoint quadrature.

    Returns mmol H2O per square metre leaf.
    Constant forcing over each interval.
    """

    if d<0:
        return None

    n = min(
        512,
        max(16,int(dt/tau*16)+1)
    )

    step = dt/n
    total = 0.0

    for j in range(n):
        t = (j+0.5)*step

        g = (
            target
            +(gs-target)*exp(-t/tau)
        )

        total += (
            water_flux(g,gb,d,p)
            *step
        )

    return total

def analyze(data):
    history = data.get(
        "stomatal_time_series"
    )

    if not isinstance(history,list) or not history:
        return {
            "status":"insufficient_time_series",
            "references":REFERENCES,
            "automatic_control":False,
        }

    required = (
        "initial_gs_water_mol_m2_s",
        "stomatal_opening_tau_s",
        "stomatal_closing_tau_s",
        "stomatal_max_interval_s",
        "air_pressure_kpa",
    )

    missing = [
        k for k in required
        if not num(data.get(k))
    ]

    if missing:
        return {
            "status":"missing_parameters",
            "missing":missing,
            "references":REFERENCES,
        }

    if not data.get(
        "stomatal_parameter_reference"
    ):
        return {
            "status":"calibration_reference_required",
            "references":REFERENCES,
        }

    gs = data[
        "initial_gs_water_mol_m2_s"
    ]

    opening = data[
        "stomatal_opening_tau_s"
    ]

    closing = data[
        "stomatal_closing_tau_s"
    ]

    max_interval = data[
        "stomatal_max_interval_s"
    ]

    pressure = data["air_pressure_kpa"]

    if not (
        gs>=0
        and opening>0
        and closing>0
        and max_interval>0
        and pressure>0
    ):
        return {
            "status":"invalid_parameters",
            "references":REFERENCES,
        }

    rows = []
    failures = []
    elapsed = 0.0

    dynamic_water = 0.0
    equilibrium_water = 0.0
    excess_water = 0.0
    saved_water = 0.0

    complete_water = True
    previous_end = None

    opening_time = 0.0
    closing_time = 0.0

    for i,record in enumerate(history):

        if not isinstance(record,dict):
            failures.append({
                "index":i,
                "reason":"invalid_record"
            })
            break

        fields = (
            "start_time_s",
            "duration_s",
            "air_temp_c",
            "leaf_temp_c",
            "rh_percent",
            "boundary_conductance_water_mol_m2_s",
            "target_gs_water_mol_m2_s",
        )

        absent = [
            k for k in fields
            if not num(record.get(k))
        ]

        if absent:
            failures.append({
                "index":i,
                "reason":"missing_forcing",
                "missing":absent,
            })
            break

        if not record.get(
            "target_gs_reference"
        ):
            failures.append({
                "index":i,
                "reason":"target_provenance_required"
            })
            break

        start = record["start_time_s"]
        dt = record["duration_s"]
        air = record["air_temp_c"]
        leaf = record["leaf_temp_c"]
        rh = record["rh_percent"]

        gb = record[
            "boundary_conductance_water_mol_m2_s"
        ]

        target = record[
            "target_gs_water_mol_m2_s"
        ]

        if not (
            0<dt<=max_interval
            and valid(air,-40,70)
            and valid(leaf,-40,70)
            and valid(rh,0,100)
            and gb>0
            and target>=0
        ):
            failures.append({
                "index":i,
                "reason":"invalid_forcing"
            })
            break

        if previous_end is not None:
            if abs(start-previous_end)>1e-6:
                failures.append({
                    "index":i,
                    "reason":"time_gap_or_overlap"
                })
                break

        d = leaf_vpd(air,leaf,rh)

        if (
            saturation_vapor_pressure(leaf)>=pressure
            or saturation_vapor_pressure(air)*rh/100>=pressure
        ):
            failures.append({
                "index":i,
                "reason":"invalid_vapor_pressure"
            })
            break

        state = advance(
            gs,target,dt,opening,closing
        )

        dyn = integrate_water(
            gs,target,dt,state["tau_s"],
            gb,d,pressure
        )

        eq_rate = water_flux(
            target,gb,d,pressure
        )

        eq = (
            eq_rate*dt
            if eq_rate is not None
            else None
        )

        delta = None

        if dyn is None or eq is None:
            complete_water = False
        else:
            delta = dyn-eq
            dynamic_water += dyn
            equilibrium_water += eq

            if delta>0:
                excess_water += delta
            else:
                saved_water -= delta

        if state["direction"]=="opening":
            opening_time += dt

        elif state["direction"]=="closing":
            closing_time += dt

        measured = record.get(
            "measured_gs_water_mol_m2_s"
        )

        residual = None

        if num(measured) and measured>=0:
            residual = (
                state["end"]-measured
            )

        rows.append({
            "index":i,
            "start_time_s":start,
            "duration_s":dt,
            "leaf_vpd_kpa":d,
            "gs_initial":gs,
            "gs_target":target,
            "gs_end":state["end"],
            "gs_mean":state["mean"],
            "tau_s":state["tau_s"],
            "direction":state["direction"],
            "dynamic_water_mmol_m2":dyn,
            "equilibrium_water_mmol_m2":eq,
            "water_difference_mmol_m2":delta,
            "measured_end_gs":measured
                if num(measured) else None,
            "measurement_residual":residual,
            "ppfd":record.get("ppfd_umol_m2_s"),
            "co2_ppm":record.get("co2_ppm"),
            "condensation_possible":d<0,
        })

        gs = state["end"]
        elapsed += dt
        previous_end = start+dt

    residuals = [
        r["measurement_residual"]
        for r in rows
        if r["measurement_residual"] is not None
    ]

    summary = {
        "elapsed_s":elapsed,
        "opening_time_s":opening_time,
        "closing_time_s":closing_time,
        "final_gs":gs,
        "measurement_count":len(residuals),
        "mean_absolute_gs_residual":
            sum(abs(x) for x in residuals)
            /len(residuals)
            if residuals else None,
        "water_balance":None,
    }

    if complete_water and not failures and rows:
        summary["water_balance"] = {
            "dynamic_water_g_m2_leaf":
                dynamic_water*MW,
            "equilibrium_water_g_m2_leaf":
                equilibrium_water*MW,
            "excess_vs_equilibrium_g_m2_leaf":
                excess_water*MW,
            "reduction_vs_equilibrium_g_m2_leaf":
                saved_water*MW,
            "net_difference_g_m2_leaf":
                (dynamic_water-equilibrium_water)*MW,
        }

    return {
        "status":
            "partial_solution" if failures
            else "converged",
        "rows":rows,
        "failures":failures,
        "summary":summary,
        "parameter_reference":
            data["stomatal_parameter_reference"],
        "references":REFERENCES,
        "automatic_control":False,
        "assumptions":[
            "piecewise_constant_forcing",
            "first_order_stomatal_kinetics",
            "externally_supplied_equilibrium_gs",
            "no_unobserved_history_interpolation",
            "no_carbon_assimilation_prediction",
        ],
    }

RULES = [
    ("ST01","تاخیر روزنه ای",
     "هدایت روزنه ای ممکن است نسبت به تغییر نور و تقاضای تبخیری با تاخیر پاسخ دهد."),

    ("ST02","عدم تقارن",
     "ثابت زمانی باز شدن و بسته شدن روزنه الزاماً یکسان نیست."),

    ("ST03","حافظه محیطی",
     "هدایت فعلی روزنه به وضعیت اولیه و تاریخچه تحریک وابسته است."),

    ("ST04","نور متناوب",
     "تغییرات سریع نور ممکن است باعث ناهماهنگی موقت فتوسنتز و هدایت روزنه ای شود."),

    ("ST05","افت ناگهانی نور",
     "پس از کاهش نور ممکن است هدایت روزنه ای موقتاً بیشتر از مقدار تعادلی باقی بماند."),

    ("ST06","افزایش ناگهانی نور",
     "باز شدن کند روزنه ممکن است ورود CO2 و افزایش فتوسنتز را محدود کند."),

    ("ST07","VPD بالا",
     "VPD بالا الزاماً به معنی تعرق بالا نیست؛ هدایت روزنه ای و لایه مرزی نیز تعیین کننده هستند."),

    ("ST08","دمای برگ",
     "فشار بخار اشباع در دمای برگ باید برای محاسبه گرادیان بخار استفاده شود."),

    ("ST09","هدایت لایه مرزی",
     "هدایت کل بخار آب از مقاومت های روزنه ای و لایه مرزی تاثیر می پذیرد."),

    ("ST10","افزایش CO2",
     "پاسخ روزنه به CO2 به گونه، وضعیت آبی و شرایط نوری وابسته است."),

    ("ST11","ABA",
     "پیام رسانی اسید آبسیزیک می تواند در تنظیم هدایت روزنه ای تحت تنش آبی نقش داشته باشد."),

    ("ST12","تنظیم هیدرولیکی",
     "تغییر پتانسیل آب برگ می تواند پاسخ روزنه به محیط را تعدیل کند."),

    ("ST13","ریتم شبانه روزی",
     "رفتار روزنه فقط تابع محیط لحظه ای نیست و تنظیم درون زاد نیز ممکن است موثر باشد."),

    ("ST14","تعرق شبانه",
     "تاریکی الزاماً به معنی هدایت روزنه ای صفر یا توقف کامل تعرق نیست."),

    ("ST15","نور آبی",
     "نور آبی می تواند مسیرهای اختصاصی تنظیم باز شدن روزنه را فعال کند."),

    ("ST16","القای فتوسنتزی",
     "فعال شدن آنزیم های فتوسنتزی و تغییر هدایت روزنه ای ممکن است زمان بندی متفاوت داشته باشند."),

    ("ST17","کارایی مصرف آب",
     "تغییر تعرق به تنهایی برای محاسبه کارایی مصرف آب کافی نیست؛ جذب کربن هم لازم است."),

    ("ST18","داده زمانی",
     "از یک اندازه گیری لحظه ای نمی توان ثابت زمانی روزنه را تعیین کرد."),

    ("ST19","کالیبراسیون",
     "ثابت زمانی روزنه باید برای محصول و شرایط مورد مطالعه اندازه گیری یا مستند شود."),

    ("ST20","تنش ریشه",
     "کمبود اکسیژن ریشه ممکن است جذب آب و پاسخ روزنه ای را محدود کند."),

    ("ST21","میعان",
     "VPD منفی برگ نشان دهنده امکان میعان است و نباید به عنوان تعرق مثبت گزارش شود."),

    ("ST22","تفاوت برگ ها",
     "برگ های جوان، پیر، آفتاب گیر و سایه گیر ممکن است سینتیک روزنه ای متفاوت داشته باشند."),

    ("ST23","تنش گرمایی",
     "باز شدن روزنه می تواند به سرمایش تبخیری کمک کند، مشروط به تامین آب و شرایط انتقال بخار."),

    ("ST24","تغییر ناگهانی VPD",
     "پاسخ گذرای روزنه به تغییر VPD ممکن است پیچیده تر از یک مدل نمایی ساده باشد."),

    ("ST25","بازخورد انرژی",
     "تغییر هدایت روزنه ای می تواند تعرق و دمای برگ را تغییر دهد و دوباره بر VPD برگ اثر بگذارد."),

    ("ST26","مقایسه تعادلی",
     "اختلاف تعرق مدل پویا و تعادلی فقط نسبت به سناریوی مرجع تعریف شده معنا دارد."),

    ("ST27","عدم قطعیت",
     "خطای حسگر دمای برگ، رطوبت و فشار هوا بر تخمین شار بخار اثر می گذارد."),

    ("ST28","محدودیت مدل",
     "مدل مرتبه اول روزنه تمام رفتارهای زیستی، پیام رسانی و پاسخ های چندمرحله ای را بازنمایی نمی کند."),
]

def report_lines(result):
    lines = [
        "تحلیل پویای هدایت روزنه ای و حافظه فیزیولوژیک"
    ]

    if result["status"]!="converged":
        lines.append(
            "وضعیت حل: "+result["status"]
        )

        if result.get("missing"):
            lines.append(
                "پارامترهای لازم: "
                +", ".join(result["missing"])
            )

    summary = result.get("summary")

    if not summary:
        lines.append(
            "برای تحلیل عددی، تاریخچه زمانی معتبر و "
            "ثابت های زمانی کالیبره شده لازم است."
        )
        return lines

    lines.extend([
        f"مدت داده پردازش شده: "
        f"{summary['elapsed_s']/60:.2f} دقیقه",

        f"زمان پاسخ بازشدن: "
        f"{summary['opening_time_s']/60:.2f} دقیقه",

        f"زمان پاسخ بسته شدن: "
        f"{summary['closing_time_s']/60:.2f} دقیقه",

        f"هدایت روزنه ای نهایی مدل: "
        f"{summary['final_gs']:.5f} mol/m²/s",
    ])

    balance = summary["water_balance"]

    if balance:
        lines.extend([
            f"تعرق پویای تجمعی: "
            f"{balance['dynamic_water_g_m2_leaf']:.3f} g/m² leaf",

            f"تعرق سناریوی تعادلی: "
            f"{balance['equilibrium_water_g_m2_leaf']:.3f} g/m² leaf",

            f"افزایش تجمعی نسبت به تعادل: "
            f"{balance['excess_vs_equilibrium_g_m2_leaf']:.3f} g/m² leaf",

            f"کاهش تجمعی نسبت به تعادل: "
            f"{balance['reduction_vs_equilibrium_g_m2_leaf']:.3f} g/m² leaf",

            f"اختلاف خالص تعرق: "
            f"{balance['net_difference_g_m2_leaf']:.3f} g/m² leaf",
        ])

    else:
        lines.append(
            "موازنه کامل تعرق به علت داده ناقص "
            "یا شرایط احتمالی میعان گزارش نمی شود."
        )

    if summary["measurement_count"]:
        lines.append(
            f"تعداد مقایسه با هدایت اندازه گیری شده: "
            f"{summary['measurement_count']}؛ "
            f"میانگین قدرمطلق باقیمانده: "
            f"{summary['mean_absolute_gs_residual']:.5f}"
        )

    lines.extend([
        "این مدل شار آب را تحت شرایط محیطی ثابت در هر بازه محاسبه می کند.",
        "مقدار تعادلی هدایت روزنه ای باید از مدل معتبر یا داده مستقل تامین شود.",
        "اختلاف تعرق با سناریوی تعادلی به تنهایی اثبات اتلاف غیرمفید آب نیست.",
        "بدون حل همزمان جذب کربن، کارایی مصرف آب قابل تعیین نیست.",
    ])

    return lines

def answer(question,result):
    q = question.lower().translate(
        str.maketrans("يك","یک")
    )

    categories = [
        (
            ("روزنه","هدایت","stomata","gs","تاخیر","حافظه"),
            ("ST01","ST02","ST03","ST11","ST12",
             "ST13","ST18","ST19","ST24","ST28")
        ),
        (
            ("نور","ابر","فتوسنتز","ppfd"),
            ("ST04","ST05","ST06","ST15","ST16","ST22")
        ),
        (
            ("تعرق","آب","vpd","رطوبت"),
            ("ST07","ST08","ST09","ST14","ST17",
             "ST21","ST26","ST27")
        ),
        (
            ("co2","co₂","کربن"),
            ("ST06","ST10","ST16","ST17")
        ),
        (
            ("ریشه","هیدرولیک","دما","گرما"),
            ("ST08","ST12","ST20","ST23","ST25")
        ),
    ]

    ids = set()

    for terms,codes in categories:
        if any(term in q for term in terms):
            ids.update(codes)

    if not ids:
        return None

    lines = report_lines(result)

    for code,title,rule in RULES:
        if code in ids:
            lines.append(title+": "+rule)

    return "\n".join(
        dict.fromkeys(lines)
    )
