
import math

REFERENCES = [
    "Dodd et al. (2005), Plant circadian clocks "
    "increase photosynthesis, growth, survival, "
    "and competitive advantage, Science 309.",
    "Atkin and Tjoelker (2003), Thermal acclimation "
    "and the dynamic response of plant respiration "
    "to temperature, Trends in Plant Science 8.",
    "Kaiser et al. (2015), Dynamic photosynthesis "
    "in different environmental conditions, "
    "Journal of Experimental Botany 66.",
    "Graf et al. (2010), Circadian control of "
    "carbohydrate availability for growth, PNAS.",
    "Way and Yamori (2014), Thermal acclimation "
    "of photosynthesis, Plant Cell and Environment."
]

RULES = [
    ("M01","پاسخ گیاه فقط تابع اقلیم لحظه‌ای نیست."),
    ("M02","تاریخچه نور بر ظرفیت فتوسنتزی اثر دارد."),
    ("M03","تاریخچه دما بر سازگاری حرارتی اثر دارد."),
    ("M04","تنش آبی قبلی می‌تواند پاسخ فعلی را تغییر دهد."),
    ("M05","سازگاری و پاسخ لحظه‌ای دو فرایند متفاوت‌اند."),
    ("M06","القای فتوسنتز پس از افزایش نور زمان‌بر است."),
    ("M07","فعال‌شدن روبیسکو ممکن است محدودکننده باشد."),
    ("M08","بازشدن روزنه‌ها الزاماً همزمان با افزایش نور نیست."),
    ("M09","سرعت بازشدن و بسته‌شدن روزنه ممکن است متفاوت باشد."),
    ("M10","نور متناوب با نور ثابت هم‌انرژی الزاماً معادل نیست."),
    ("M11","DLI یکسان تضمین‌کننده جذب کربن یکسان نیست."),
    ("M12","توزیع زمانی نور اهمیت فیزیولوژیک دارد."),
    ("M13","سازگاری نوری به گونه و سن برگ وابسته است."),
    ("M14","Vcmax می‌تواند در سازگاری تغییر کند."),
    ("M15","Jmax می‌تواند در سازگاری تغییر کند."),
    ("M16","هدایت مزوفیل ممکن است تحت تاثیر سازگاری باشد."),
    ("M17","دمای بهینه فتوسنتز یک ثابت جهانی نیست."),
    ("M18","تنفس نیز قابلیت سازگاری حرارتی دارد."),
    ("M19","پاسخ حاد گرمایی با سازگاری بلندمدت متفاوت است."),
    ("M20","ساعت زیستی با چرخه روشنایی تنظیم می‌شود."),
    ("M21","زمان طلوع به تنهایی فاز ساعت زیستی را تعیین نمی‌کند."),
    ("M22","چرخه شبانه‌روزی می‌تواند مستقل از نور لحظه‌ای ادامه یابد."),
    ("M23","دامنه نوسان زیستی به فرایند و محصول وابسته است."),
    ("M24","فاز ساعت زیستی باید از شواهد معتبر تعیین شود."),
    ("M25","تغییر ناگهانی برنامه روشنایی ممکن است عدم تطابق ایجاد کند."),
    ("M26","تنظیم ذخیره نشاسته با طول شب ارتباط دارد."),
    ("M27","رفتار آرابیدوپسیس قابل تعمیم مستقیم به همه محصولات نیست."),
    ("M28","تنش تکرارشونده ممکن است پاسخ‌های بعدی را تغییر دهد."),
    ("M29","حافظه تنش الزاماً به معنی افزایش تحمل نیست."),
    ("M30","بازیابی هیدرولیکی و فتوسنتزی ممکن است همزمان نباشد."),
    ("M31","بهبود VPD تضمین‌کننده بازیابی فوری فتوسنتز نیست."),
    ("M32","دمای برگ می‌تواند سریع‌تر از سازگاری بیوشیمیایی تغییر کند."),
    ("M33","آسیب فتوسیستم با سازگاری برگ یکسان نیست."),
    ("M34","حافظه فیزیولوژیک باید با تاریخچه واقعی تغذیه شود."),
    ("M35","نبود تاریخچه به معنی نبود تنش قبلی نیست."),
    ("M36","ثابت زمانی بدون کالیبراسیون نباید ساخته شود."),
    ("M37","تغییر ظرفیت مدل الزاماً تغییر ظرفیت اندازه‌گیری‌شده نیست."),
    ("M38","پارامترهای چند فرایند نباید بدون شاهد یکسان فرض شوند."),
    ("M39","اثر نور و دما می‌تواند متقابل باشد."),
    ("M40","نتایج مدل مشروط جایگزین اندازه‌گیری مستقیم نیست.")
]

PARAMETERS = {
    "vcmax25":"umol_m2_s",
    "jmax25":"umol_m2_s",
    "rd25":"umol_m2_s",
    "gm":"mol_m2_s",
    "g1":"sqrt_kpa",
    "hydraulic_conductance":"mmol_m2_s_mpa",
    "induction_fraction":"fraction"
}

def num(x):
    if isinstance(x,bool):
        return None
    try:
        v = float(x)
        return v if math.isfinite(v) else None
    except (TypeError,ValueError,OverflowError):
        return None

def documented(x):
    return isinstance(x,str) and bool(x.strip())

def valid_state(name,x):
    v = num(x)
    if v is None or v < 0:
        return None
    if name == "induction_fraction" and v > 1:
        return None
    return v

def advance(current,target,dt,tau):
    values = [num(x) for x in (current,target,dt,tau)]
    if any(x is None for x in values):
        return None
    x,y,dt,tau = values
    if dt < 0 or tau <= 0:
        return None
    weight = -math.expm1(-dt/tau)
    result = (1-weight)*x+weight*y
    return result if math.isfinite(result) else None

def advance_stress(current,target,dt,tau_onset,tau_recovery=None):
    """Onset and recovery may follow different calibrated time constants."""
    tau = tau_recovery if tau_recovery is not None and target < current else tau_onset
    result = advance(current,target,dt,tau)
    if result is None:
        raise ArithmeticError("invalid stress memory kinetics")
    return result


def vulnerability(psi,psi50,slope):
    """Fraction of conductance lost at a water potential (calibrated logistic)."""
    psi,psi50,slope = num(psi),num(psi50),num(slope)
    if psi is None or psi50 is None or slope is None or psi50 >= 0 or slope <= 0:
        raise ValueError("invalid xylem vulnerability calibration")
    z = max(-700.,min(700.,slope*(psi-psi50)))
    return 1/(1+math.exp(z))


def circadian_signal(cfg):
    if not documented(cfg.get("parameter_source")):
        return {"status":"insufficient_calibration"}

    t = num(cfg.get("elapsed_h"))
    period = num(cfg.get("period_h"))
    phase = num(cfg.get("peak_phase_h"))
    amplitude = num(cfg.get("amplitude"))
    baseline = num(cfg.get("baseline"))

    if any(v is None for v in (
        t,period,phase,amplitude,baseline
    )):
        return {"status":"insufficient_data"}

    if period <= 0 or amplitude < 0:
        return {"status":"invalid_parameters"}

    if not documented(cfg.get("process")):
        return {"status":"missing_process"}

    angle = 2*math.pi*((t-phase)%period)/period
    value = baseline+amplitude*math.cos(angle)

    if not math.isfinite(value):
        return {"status":"invalid_numeric_range"}

    return {
        "status":"conditional_estimate",
        "process":cfg["process"],
        "signal":value,
        "period_h":period,
        "peak_phase_h":phase,
        "assumption_fa":(
            "مدل هارمونیک ساده است؛ "
            "تنظیم فاز توسط نور و شبکه ژنی "
            "به صورت مکانیکی حل نشده است."
        )
    }

def acclimation_history(cfg):
    name = cfg.get("parameter")

    if name not in PARAMETERS:
        return {"status":"unsupported_parameter"}

    if cfg.get("unit") != PARAMETERS[name]:
        return {"status":"invalid_unit"}

    if not documented(cfg.get("parameter_source")):
        return {"status":"insufficient_calibration"}

    state = valid_state(name,cfg.get("initial_value"))
    up = num(cfg.get("tau_increase_h"))
    down = num(cfg.get("tau_decrease_h"))
    history = cfg.get("intervals")

    if (
        state is None
        or up is None or down is None
        or up <= 0 or down <= 0
        or not isinstance(history,list)
        or not history
        or len(history) > 10000
    ):
        return {"status":"insufficient_data"}

    initial = state
    elapsed = 0.0
    rows = []

    for index,item in enumerate(history):
        if not isinstance(item,dict):
            return {"status":"invalid_history","index":index}

        dt = num(item.get("duration_h"))
        target = valid_state(name,item.get("equilibrium_value"))

        if (
            dt is None or dt <= 0 or target is None
            or not documented(item.get("equilibrium_source"))
        ):
            return {"status":"invalid_history","index":index}

        tau = up if target >= state else down
        new = advance(state,target,dt,tau)

        if new is None:
            return {"status":"invalid_numeric_range"}

        elapsed += dt

        if not math.isfinite(elapsed):
            return {"status":"invalid_numeric_range"}

        rows.append({
            "elapsed_h":elapsed,
            "previous":state,
            "equilibrium":target,
            "state":new,
            "lag":target-new,
            "tau_h":tau
        })

        state = new

    return {
        "status":"conditional_estimate",
        "parameter":name,
        "unit":PARAMETERS[name],
        "initial_value":initial,
        "final_value":state,
        "change":state-initial,
        "history":rows,
        "parameter_source":cfg["parameter_source"]
    }

def exposure_history(cfg):
    history = cfg.get("intervals")

    if (
        not isinstance(history,list)
        or not history
        or len(history)>10000
    ):
        return {"status":"insufficient_history"}

    heat = num(cfg.get("heat_reference_c"))
    cold = num(cfg.get("cold_reference_c"))
    dry = num(cfg.get("vpd_reference_kpa"))

    calibrated = documented(cfg.get("threshold_source"))

    if not calibrated:
        heat = cold = dry = None

    if dry is not None and dry < 0:
        return {"status":"invalid_threshold"}

    if heat is not None and cold is not None and cold > heat:
        return {"status":"invalid_threshold"}

    hours = 0.0
    photons = 0.0
    temp_integral = 0.0
    vpd_integral = 0.0

    coverage = {
        "light_h":0.0,
        "temperature_h":0.0,
        "vpd_h":0.0
    }

    hot_degree_hours = 0.0
    cold_degree_hours = 0.0
    dry_kpa_hours = 0.0

    for index,row in enumerate(history):
        if not isinstance(row,dict):
            return {"status":"invalid_history","index":index}

        dt = num(row.get("duration_h"))
        if dt is None or dt <= 0:
            return {"status":"invalid_history","index":index}

        hours += dt

        light = num(row.get("ppfd_umol_m2_s"))
        temp = num(row.get("leaf_temp_c"))
        vpd = num(row.get("leaf_vpd_kpa"))

        if light is not None and light >= 0:
            photons += light*dt*3600/1e6
            coverage["light_h"] += dt

        if temp is not None and temp > -273.15:
            temp_integral += temp*dt
            coverage["temperature_h"] += dt

            if heat is not None:
                hot_degree_hours += max(0,temp-heat)*dt

            if cold is not None:
                cold_degree_hours += max(0,cold-temp)*dt

        if vpd is not None:
            vpd_integral += vpd*dt
            coverage["vpd_h"] += dt

            if dry is not None:
                dry_kpa_hours += max(0,vpd-dry)*dt

    values = [
        hours,photons,temp_integral,vpd_integral,
        hot_degree_hours,cold_degree_hours,dry_kpa_hours
    ]

    if not all(math.isfinite(x) for x in values):
        return {"status":"invalid_numeric_range"}

    return {
        "status":"observed_interval_summary",
        "duration_h":hours,
        "coverage":coverage,
        "integrated_light_mol_m2":(
            photons if coverage["light_h"] else None
        ),
        "mean_leaf_temp_c":(
            temp_integral/coverage["temperature_h"]
            if coverage["temperature_h"] else None
        ),
        "mean_leaf_vpd_kpa":(
            vpd_integral/coverage["vpd_h"]
            if coverage["vpd_h"] else None
        ),
        "heat_degree_hours":(
            hot_degree_hours
            if heat is not None and coverage["temperature_h"]
            else None
        ),
        "cold_degree_hours":(
            cold_degree_hours
            if cold is not None and coverage["temperature_h"]
            else None
        ),
        "vpd_excess_kpa_hours":(
            dry_kpa_hours
            if dry is not None and coverage["vpd_h"]
            else None
        ),
        "complete_coverage":all(
            math.isclose(x,hours,rel_tol=1e-10)
            for x in coverage.values()
        ),
        "limitation_fa":(
            "مقادیر تجمعی فقط بازه‌های دارای داده را پوشش می‌دهند. "
            "بار تجمعی VPD معادل آسیب یا تعرق واقعی نیست."
        )
    }

def analyze(data):
    data = data if isinstance(data,dict) else {}
    cfg = data.get("physiological_memory_inputs")
    cfg = cfg if isinstance(cfg,dict) else {}

    histories = cfg.get("acclimation",[])
    histories = histories if isinstance(histories,list) else []

    states = [
        acclimation_history(x)
        for x in histories[:32]
        if isinstance(x,dict)
    ]

    exposure = cfg.get("exposure")
    exposure = exposure if isinstance(exposure,dict) else {}

    clock = cfg.get("circadian")
    clock = clock if isinstance(clock,dict) else {}

    return {
        "acclimation":states,
        "exposure":exposure_history(exposure),
        "circadian":circadian_signal(clock),
        "references":REFERENCES,
        "automatic_control":False,
        "automatic_parameter_override":False
    }

def report_lines(result):
    lines = ["حافظه فیزیولوژیک و سازگاری اقلیمی"]

    e = result["exposure"]
    c = result["circadian"]

    if e.get("status") == "observed_interval_summary":
        lines.append(
            f"مدت تاریخچه: {e['duration_h']:.2f} ساعت"
        )

        fields = [
            ("integrated_light_mol_m2","نور تجمعی mol/m2"),
            ("mean_leaf_temp_c","میانگین دمای برگ C"),
            ("mean_leaf_vpd_kpa","میانگین VPD برگ kPa"),
            ("heat_degree_hours","بار حرارتی درجه ساعت"),
            ("cold_degree_hours","بار سرمایی درجه ساعت"),
            ("vpd_excess_kpa_hours","بار VPD kPa.h")
        ]

        for key,label in fields:
            value = e.get(key)
            if value is not None:
                lines.append(f"{label}: {value:.4f}")

        for key,value in e["coverage"].items():
            lines.append(f"پوشش {key}: {value:.2f} h")

        lines.append(e["limitation_fa"])
    else:
        lines.append("تاریخچه معتبر اقلیم در دسترس نیست.")

    for row in result["acclimation"]:
        if row.get("status") == "conditional_estimate":
            lines.append(
                f"{row['parameter']}: "
                f"{row['initial_value']:.4f} -> "
                f"{row['final_value']:.4f} {row['unit']}"
            )
        else:
            lines.append(
                "یکی از مدل‌های سازگاری فاقد داده معتبر است."
            )

    if c.get("status") == "conditional_estimate":
        lines.append(
            f"سیگنال زیستی {c['process']}: {c['signal']:.4f}"
        )
        lines.append(c["assumption_fa"])

    lines.append(
        "نتایج سازگاری بدون اعتبارسنجی، "
        "پارامترهای موتور اصلی را تغییر نمی‌دهند."
    )

    return list(dict.fromkeys(lines))

def answer(question,result):
    q = str(question).lower()
    q = q.replace("ي","ی").replace("ك","ک")

    terms = (
        "حافظه","سازگاری","تاریخچه","ساعت زیستی",
        "القای فتوسنتز","نور متناوب","تنش قبلی",
        "acclimation","circadian","induction","memory"
    )

    if not any(t in q for t in terms):
        return None

    lines = report_lines(result)

    if "نور" in q or "فتوسنتز" in q:
        lines.append(
            "نور تجمعی برابر لزوما جذب کربن برابر ایجاد نمی‌کند؛ "
            "پاسخ غیرخطی نور، القای فتوسنتز و پویایی روزنه‌ها "
            "باید بررسی شوند."
        )

    if "تنش" in q or "حافظه" in q:
        lines.append(
            "بازیابی شرایط هوا ممکن است سریع‌تر از "
            "بازیابی هدایت هیدرولیکی و ظرفیت فتوسنتزی باشد."
        )

    if "ساعت" in q or "circadian" in q:
        lines.append(
            "فاز ساعت زیستی از ساعت رسمی یا "
            "زمان طلوع به تنهایی قابل تعیین نیست."
        )

    return chr(10).join(dict.fromkeys(lines))
