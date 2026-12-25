
"""Independent climate reasoning and conditional decision support."""
from math import isfinite

def number(x):
    return isinstance(x, (int, float)) and not isinstance(x, bool) and isfinite(x)

def analyze(result, report):
    r = result.get("reading") or {}
    p = result.get("physics") or {}
    rows = {
        x["metric"]: x
        for x in report.get("numeric_interpretation", [])
    }

    t = r.get("air_temp_c")
    rh = r.get("rh_percent")
    leaf = r.get("leaf_temp_c")
    root = r.get("rootzone_temp_c")
    vwc = r.get("rootzone_vwc_percent")
    co2 = r.get("co2_ppm")
    outdoor = r.get("outside_co2_ppm")
    light = r.get("ppfd_umol_m2_s")
    dew = p.get("dewpoint_c")
    lvpd = p.get("leaf_vpd_kpa")
    avpd = p.get("air_vpd_kpa")

    findings = []

    def status(key):
        return rows.get(key, {}).get("status")

    def add(key, priority, evidence, mechanism,
            alternatives, action, verification):
        findings.append({
            "key": key,
            "priority": priority,
            "evidence": evidence,
            "mechanism_fa": mechanism,
            "alternative_explanations_fa": alternatives,
            "recommendation_fa": action,
            "verification_fa": verification,
            "causal_status": "conditional_hypothesis",
            "automatic_execution": False
        })

    if number(leaf) and number(dew) and leaf <= dew:
        add(
            "surface_condensation", 1,
            {"leaf_temp_c": leaf, "dewpoint_c": dew},
            "دمای برگ به نقطه شبنم رسیده یا از آن پایین‌تر است؛ بنابراین شرایط فیزیکی تشکیل شبنم فراهم است.",
            ["خطای حسگر", "اختلاف دمای برگ در نقاط مختلف سالن"],
            "ابتدا حاشیه دمای برگ نسبت به نقطه شبنم را افزایش دهید. گرمایش، گردش هوا و رطوبت‌زدایی را هماهنگ بررسی کنید.",
            "دمای برگ و نقطه شبنم را مجدداً اندازه‌گیری کنید."
        )

    if status("rootzone_temp_c") == "below" and (
        status("leaf_vpd_kpa") == "above"
        or status("air_temp_c") == "above"
    ):
        add(
            "hydraulic_supply_demand", 2,
            {"root_temp": root, "leaf_vpd": lvpd,
             "air_temp": t, "vwc": vwc},
            "سرمای ریشه می‌تواند ظرفیت جذب آب را محدود کند، درحالی‌که شرایط اندام هوایی تقاضای آب را افزایش می‌دهد.",
            ["شوری بستر", "اختلال ریشه", "کمبود اکسیژن"],
            "پیش از افزایش آبیاری، عملکرد و دمای ریشه و رطوبت واقعی بستر را بررسی کنید.",
            "روند دمای ریشه، رطوبت بستر و دمای برگ بررسی شود."
        )

    if number(light) and light > 0 and number(co2) \
       and number(outdoor) and co2 < outdoor:
        add(
            "carbon_supply_review", 3,
            {"co2": co2, "outside_co2": outdoor,
             "ppfd": light},
            "غلظت کمتر CO2 داخل نسبت به بیرون می‌تواند با مصرف فتوسنتزی یا محدودیت تبادل هوا سازگار باشد.",
            ["خطای حسگر", "تفاوت محل اندازه‌گیری", "تهویه ناکافی"],
            "تبادل هوا، نور، دما و امکان تامین ایمن CO2 را هم‌زمان ارزیابی کنید.",
            "CO2 داخل و بیرون با حسگر معتبر و در چند زمان مقایسه شود."
        )

    if status("air_temp_c") == "above" and \
       status("rh_percent") == "above":
        add(
            "heat_humidity_conflict", 2,
            {"temperature": t, "humidity": rh,
             "leaf_vpd": lvpd},
            "سرمایش تبخیری ممکن است رطوبت را بیشتر کند و سرمایش بدون رطوبت‌زدایی نیز خطر نزدیک شدن به اشباع را افزایش دهد.",
            ["بار تابشی بالا", "تبادل هوای ناکافی"],
            "سرمایش و دفع رطوبت را به‌صورت هماهنگ انتخاب کنید.",
            "دما، فشار بخار و حاشیه نقطه شبنم پس از اقدام کنترل شود."
        )

    if status("rootzone_vwc_percent") == "above" and \
       status("rootzone_temp_c") == "below":
        add(
            "root_aeration_review", 2,
            {"root_temp": root, "vwc": vwc},
            "رطوبت زیاد همراه با سرمای ریشه می‌تواند عملکرد ریشه را محدود کند؛ کمبود اکسیژن بدون اطلاعات بستر قطعی نیست.",
            ["زهکشی ضعیف", "خطای سنجش VWC"],
            "زهکشی، هوادهی بستر و دمای ریشه را بررسی کنید.",
            "نوع بستر، زه‌آب و وضعیت ریشه ثبت شود."
        )

    findings.sort(key=lambda x: (x["priority"], x["key"]))
    return findings


def compare_options(result, report, options):
    rows = {
        x["metric"]: x
        for x in report.get("numeric_interpretation", [])
    }
    physics = result.get("physics") or {}
    reading = result.get("reading") or {}

    metrics = (
        "air_temp_c", "rh_percent", "leaf_vpd_kpa"
    )

    def distance(v, row):
        lo = row.get("minimum")
        hi = row.get("maximum")
        if not all(number(x) for x in (v, lo, hi)):
            return None
        if hi <= lo:
            return None
        return max(lo-v, v-hi, 0)/(hi-lo)

    for option in options:
        effects = {}
        for metric in metrics:
            row = rows.get(metric, {})
            old = reading.get(metric, physics.get(metric))
            new = option.get(metric)
            a = distance(old, row)
            b = distance(new, row)
            if a is not None and b is not None:
                effects[metric] = a-b

        option["reference_improvement"] = effects
        option["pareto_dominated"] = False
        option["engineering_only"] = True

    for a in options:
        for b in options:
            if a is b:
                continue
            x = a["reference_improvement"]
            y = b["reference_improvement"]
            if not x or x.keys() != y.keys():
                continue
            if a.get("condensation") != b.get("condensation"):
                continue
            if all(y[k] >= x[k] for k in x) and \
               any(y[k] > x[k] for k in x):
                a["pareto_dominated"] = True
                break

    return sorted(options, key=lambda x: (
        x.get("condensation") is not False,
        x["pareto_dominated"],
        not bool(x["reference_improvement"]),
        x.get("key", "")
    ))


def extend_report(result, report):
    findings = analyze(result, report)
    options = compare_options(
        result, report, report.get("alternatives", [])
    )

    report["integrated_reasoning"] = findings
    report["alternatives"] = options

    report["decision_constraints"] = {
        "automatic_execution": False,
        "biological_prediction_validated": False,
        "causality_proven": False,
        "missing_evidence_is_unknown": True
    }

    lines = report.setdefault("pdf_lines_fa", [])
    if findings:
        lines.append("تحلیل علّی و ترکیبی شرایط گلخانه")

    for f in findings:
        lines.extend([
            f["mechanism_fa"],
            "علت‌های جایگزین: " +
            "، ".join(f["alternative_explanations_fa"]),
            "اقدام مدیریتی: " + f["recommendation_fa"],
            "روش بازبینی: " + f["verification_fa"]
        ])

    if options:
        lines.append(
            "مقایسه چندمعیاره راهکارها؛ "
            "بهبود یک شاخص نباید تشدید شاخص دیگر را پنهان کند."
        )

    for o in options:
        lines.append(
            o.get("title_fa", o["key"]) +
            ("؛ دارای گزینه بهتر در معیارهای قابل مقایسه."
             if o["pareto_dominated"]
             else "؛ نیازمند بررسی شرایط اجرایی.")
        )

    from .dynamic_intelligence import enrich_dynamic
    return enrich_dynamic(result, report)
