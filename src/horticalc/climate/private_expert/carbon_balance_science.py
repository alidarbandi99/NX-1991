
import math

REFERENCES = [
    "Atkin & Tjoelker (2003), "
    "Thermal acclimation and the dynamic response "
    "of plant respiration to temperature.",
    "Farquhar, von Caemmerer & Berry (1980), "
    "A biochemical model of photosynthetic CO2 "
    "assimilation in leaves of C3 species.",
    "Amthor (2000), The McCree-de Wit-Penning "
    "de Vries-Thornley respiration paradigms."
]

RULES = [
    ("R01", "تنفس گیاه در روز و شب ادامه دارد."),
    ("R02", "فتوسنتز خالص با فتوسنتز ناخالص متفاوت است."),
    ("R03", "تنفس روزانه نباید دوباره از خروجی خالص FvCB کسر شود."),
    ("R04", "تنفس شبانه به دمای واقعی بافت وابسته است."),
    ("R05", "دمای هوا الزاماً معادل دمای برگ نیست."),
    ("R06", "Q10 ثابت جهانی برای تمام محصولات نیست."),
    ("R07", "سازگاری حرارتی می‌تواند پاسخ تنفس را تغییر دهد."),
    ("R08", "تنفس نگهداری با تنفس رشد متفاوت است."),
    ("R09", "تنفس ریشه و ساقه باید مستقل محاسبه شود."),
    ("R10", "فتوسنتز لحظه‌ای معادل تولید روزانه نیست."),
    ("R11", "DLI به تنهایی تراز کربن را تعیین نمی‌کند."),
    ("R12", "توزیع زمانی نور بر جذب کربن اثر دارد."),
    ("R13", "افزایش CO2 در تاریکی الزاماً سود تولیدی ندارد."),
    ("R14", "تنش آبی ممکن است تثبیت کربن را محدود کند."),
    ("R15", "بسته شدن روزنه می‌تواند جذب CO2 را کاهش دهد."),
    ("R16", "محدودیت مزوفیل مستقل از هدایت روزنه‌ای است."),
    ("R17", "فتوممانعت ممکن است بازده تثبیت کربن را کاهش دهد."),
    ("R18", "افزایش دمای شب همیشه موجب کاهش عملکرد نهایی نیست."),
    ("R19", "کاهش دمای شب ممکن است رشد و انتقال مواد را محدود کند."),
    ("R20", "تراز کربن مثبت الزاماً به معنی افزایش عملکرد میوه نیست."),
    ("R21", "قدرت مخزن مصرف‌کننده بر تخصیص کربن اثر دارد."),
    ("R22", "تجمع قند ممکن است بازخورد محدودکننده فتوسنتز ایجاد کند."),
    ("R23", "تنفس به دسترسی سوبسترای کربنی وابسته است."),
    ("R24", "کمبود اکسیژن ریشه تفسیر تنفس را تغییر می‌دهد."),
    ("R25", "تبدیل کربن به ماده خشک نیازمند ترکیب واقعی زیست‌توده است."),
    ("R26", "تاریخچه ناقص نباید به عنوان شبانه‌روز کامل تفسیر شود."),
    ("R27", "داده اندازه‌گیری‌شده و خروجی مدل باید تفکیک شوند."),
    ("R28", "ضرایب تنفس باید دارای منبع و دامنه اعتبار باشند."),
    ("R29", "تراز کربن برگ با تراز کل گیاه یکسان نیست."),
    ("R30", "برآورد کربن نباید مستقیماً به عملکرد اقتصادی تبدیل شود.")
]

def num(x):
    if isinstance(x, bool):
        return None
    try:
        v = float(x)
        return v if math.isfinite(v) else None
    except (ValueError, TypeError):
        return None

def respiration(temp, ref_rate, ref_temp,
                q10, valid_min, valid_max):
    values = list(map(num, (
        temp, ref_rate, ref_temp,
        q10, valid_min, valid_max
    )))
    if any(v is None for v in values):
        return None

    t, r, tr, q, lo, hi = values

    if r < 0 or q <= 0 or lo > hi:
        return None
    if not lo <= t <= hi:
        return None
    if not lo <= tr <= hi:
        return None

    try:
        value = r * q ** ((t-tr)/10)
        return value if math.isfinite(value) else None
    except OverflowError:
        return None

def integrate(history, max_gap_s):
    # Time: seconds
    # Flux: signed net CO2, umol/m2 leaf/s
    # Positive = assimilation
    # Negative = carbon release

    if not isinstance(history, list):
        return None

    gap = num(max_gap_s)
    if gap is None or gap <= 0:
        return None

    rows = []
    for item in history:
        if not isinstance(item, dict):
            return None

        t = num(item.get("time_s"))
        a = num(item.get("net_co2_umol_m2_s"))

        if t is None or a is None:
            return None

        rows.append((t,a))

    if len(rows) < 2:
        return None

    gain = loss = covered = 0.0
    skipped = 0

    for (t0,a0),(t1,a1) in zip(rows,rows[1:]):
        dt = t1-t0

        if dt <= 0:
            return None

        if dt > gap:
            skipped += 1
            continue

        covered += dt

        if a0 >= 0 and a1 >= 0:
            gain += (a0+a1)*dt/2
        elif a0 <= 0 and a1 <= 0:
            loss -= (a0+a1)*dt/2
        else:
            fraction = abs(a0)/(abs(a0)+abs(a1))
            left = a0*dt*fraction/2
            right = a1*dt*(1-fraction)/2
            gain += max(left,0)+max(right,0)
            loss += max(-left,0)+max(-right,0)

    if covered <= 0:
        return None

    span = rows[-1][0]-rows[0][0]
    factor = 12.011e-6

    return {
        "net_carbon_g_m2_leaf": (gain-loss)*factor,
        "positive_carbon_g_m2_leaf": gain*factor,
        "released_carbon_g_m2_leaf": loss*factor,
        "covered_hours": covered/3600,
        "coverage_fraction": covered/span,
        "skipped_intervals": skipped,
        "full_24h": (
            skipped == 0 and
            abs(span-86400) < 1e-6
        )
    }

def analyze(data):
    data = data if isinstance(data,dict) else {}
    cfg = data.get("carbon_balance_inputs")

    if not isinstance(cfg,dict):
        cfg = {}

    result = {
        "status": "insufficient_data",
        "scope": "leaf_area",
        "references": REFERENCES,
        "automatic_control": False,
        "findings_fa": [],
        "missing_fa": [],
        "respiration": None,
        "integration": None
    }

    calibration = cfg.get("respiration_calibration")

    if isinstance(calibration,dict):
        provenance = calibration.get("source")

        if isinstance(provenance,str) and provenance.strip():
            r = respiration(
                cfg.get("leaf_temp_c"),
                calibration.get("reference_rate"),
                calibration.get("reference_temp_c"),
                calibration.get("q10"),
                calibration.get("valid_min_c"),
                calibration.get("valid_max_c")
            )

            if r is not None:
                result["respiration"] = {
                    "umol_co2_m2_leaf_s": r,
                    "source": provenance,
                    "kind": "conditional_model"
                }
                result["findings_fa"].append(
                    "تنفس بر اساس پارامترهای ورودی و "
                    "دمای برگ برآورد شده است."
                )

    if result["respiration"] is None:
        result["missing_fa"].append(
            "دمای برگ و پارامترهای معتبر تنفس "
            "همراه منبع و محدوده کالیبراسیون لازم است."
        )

    basis = cfg.get("flux_basis")
    provenance = cfg.get("flux_source")

    if (
        basis == "net_leaf_co2"
        and isinstance(provenance,str)
        and provenance.strip()
    ):
        result["integration"] = integrate(
            cfg.get("history"),
            cfg.get("max_gap_s")
        )

    balance = result["integration"]

    if balance is not None:
        balance["source"] = provenance
        net = balance["net_carbon_g_m2_leaf"]

        result["findings_fa"].append(
            f"تراز خالص کربن در بازه پوشش داده‌شده: "
            f"{net:.4f} گرم کربن بر متر مربع برگ."
        )

        if not balance["full_24h"]:
            result["findings_fa"].append(
                "این نتیجه نماینده یک شبانه‌روز کامل نیست."
            )

        if net < 0:
            result["findings_fa"].append(
                "در بازه بررسی‌شده آزادسازی خالص کربن "
                "بیش از تثبیت آن بوده است."
            )

    else:
        result["missing_fa"].append(
            "تاریخچه زمانی شار خالص CO2 برگ، "
            "منبع داده و حداکثر فاصله مجاز نمونه‌ها لازم است."
        )

    if balance is not None and result["respiration"] is not None:
        result["status"] = "conditional_estimate"
    elif balance is not None or result["respiration"] is not None:
        result["status"] = "partial"

    return result

def report_lines(result):
    lines = ["تنفس گیاهی و تراز خالص کربن"]

    r = result.get("respiration")
    if r is not None:
        lines.append(
            f"تنفس مدل‌شده: "
            f"{r['umol_co2_m2_leaf_s']:.4f} "
            "میکرومول CO2 بر متر مربع برگ در ثانیه."
        )

    b = result.get("integration")
    if b is not None:
        lines.append(
            f"مدت پوشش داده: {b['covered_hours']:.2f} ساعت."
        )
        lines.append(
            f"پوشش زمانی: {100*b['coverage_fraction']:.1f} درصد."
        )

    lines.extend(result.get("findings_fa",[]))
    lines.extend(result.get("missing_fa",[]))
    lines.append(
        "تراز کربن برگ معادل تولید ماده خشک "
        "یا عملکرد کل گیاه نیست."
    )

    return lines

def answer(question,result):
    q = str(question).lower()
    q = q.replace("ي","ی").replace("ك","ک")

    terms = (
        "تنفس","کربن","ماده خشک","قند",
        "respiration","carbon","biomass",
        "q10","فتوسنتز شب"
    )

    if not any(term in q for term in terms):
        return None

    lines = report_lines(result)

    if "شب" in q or "دما" in q or "q10" in q:
        lines.extend([
            "افزایش دمای بافت در محدوده معتبر "
            "معمولاً تنفس را افزایش می‌دهد.",
            "دمای مطلوب شب باید همزمان با رشد، "
            "انتقال مواد و تراز کربن ارزیابی شود."
        ])

    if "فتوسنتز" in q or "خالص" in q:
        lines.append(
            "از شار خالص فتوسنتز نباید تنفس روزانه "
            "را برای بار دوم کسر کرد."
        )

    return chr(10).join(dict.fromkeys(lines))


# CL127: source-sink physiology

_cl127_previous_analyze = analyze
_cl127_previous_report_lines = report_lines
_cl127_previous_answer = answer

def analyze(data):
    from .source_sink_science import analyze as ss

    result = _cl127_previous_analyze(data)

    if isinstance(result,dict):
        extra = ss(data)
        result["source_sink"] = extra
        result["references"] = list(dict.fromkeys(
            list(result.get("references") or [])
            + extra["references"]
        ))

    return result

def report_lines(result):
    from .source_sink_science import report_lines as ss

    lines = list(_cl127_previous_report_lines(result))

    if result.get("source_sink"):
        lines.extend(ss(result["source_sink"]))

    return list(dict.fromkeys(lines))

def answer(question,result):
    from .source_sink_science import answer as ss

    original = _cl127_previous_answer(question,result)
    extra = result.get("source_sink")

    text = ss(question,extra) if extra else None

    lines = []

    for item in (original,text):
        if item:
            lines.extend(item.splitlines())

    return chr(10).join(dict.fromkeys(lines)) or None


# CL128: phloem and carbohydrate reserves

_cl128_previous_analyze = analyze
_cl128_previous_report_lines = report_lines
_cl128_previous_answer = answer

def analyze(data):
    from .phloem_reserve_science import analyze as pr

    result = _cl128_previous_analyze(data)

    if isinstance(result,dict):
        extra = pr(data)
        result["phloem_reserves"] = extra

        result["references"] = list(dict.fromkeys(
            list(result.get("references") or [])
            + extra["references"]
        ))

    return result

def report_lines(result):
    from .phloem_reserve_science import report_lines as pr

    lines = list(_cl128_previous_report_lines(result))

    if result.get("phloem_reserves"):
        lines.extend(pr(result["phloem_reserves"]))

    return list(dict.fromkeys(lines))

def answer(question,result):
    from .phloem_reserve_science import answer as pr

    original = _cl128_previous_answer(question,result)
    extra = result.get("phloem_reserves")

    text = pr(question,extra) if extra else None

    lines = []

    for item in (original,text):
        if item:
            lines.extend(item.splitlines())

    return chr(10).join(dict.fromkeys(lines)) or None


# CL129: physiological memory and acclimation

_cl129_previous_analyze = analyze
_cl129_previous_report_lines = report_lines
_cl129_previous_answer = answer

def analyze(data):
    from .physiological_memory import analyze as pm

    result = _cl129_previous_analyze(data)

    if isinstance(result,dict):
        extra = pm(data)
        result["physiological_memory"] = extra

        result["references"] = list(dict.fromkeys(
            list(result.get("references") or [])
            + extra["references"]
        ))

    return result

def report_lines(result):
    from .physiological_memory import report_lines as pm

    lines = list(_cl129_previous_report_lines(result))

    if result.get("physiological_memory"):
        lines.extend(pm(result["physiological_memory"]))

    return list(dict.fromkeys(lines))

def answer(question,result):
    from .physiological_memory import answer as pm

    original = _cl129_previous_answer(question,result)
    memory = result.get("physiological_memory")

    extra = pm(question,memory) if memory else None

    lines = []

    for item in (original,extra):
        if item:
            lines.extend(item.splitlines())

    return chr(10).join(dict.fromkeys(lines)) or None
