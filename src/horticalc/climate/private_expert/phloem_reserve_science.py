
import math

R = 8.314462618
CARBON_MOLAR_MASS = 12.011
SUCROSE_CARBONS = 12

REFERENCES = [
    "Munch (1930), Die Stoffbewegungen in der Pflanze.",
    "Knoblauch et al. (2016), Testing the Munch hypothesis "
    "of long distance phloem transport in plants, eLife 5:e15341.",
    "Graf et al. (2010), Circadian control of carbohydrate "
    "availability for growth in Arabidopsis plants, PNAS.",
    "Scialdone et al. (2013), Arabidopsis plants perform "
    "arithmetic division to prevent starvation at night, eLife."
]

RULES = [
    ("P01","ساکارز یکی از اشکال اصلی انتقال کربن در گیاه است."),
    ("P02","بارگیری قند پتانسیل اسمزی آبکش را تغییر می‌دهد."),
    ("P03","ورود آب می‌تواند فشار تورژسانس آبکش را افزایش دهد."),
    ("P04","اختلاف فشار محرک جریان توده‌ای آبکش است."),
    ("P05","مقاومت مسیر بر سرعت انتقال اثر دارد."),
    ("P06","فشار اسمزی و فشار هیدرواستاتیک یکسان نیستند."),
    ("P07","پتانسیل آب آوند چوبی معادل فشار آبکش نیست."),
    ("P08","غلظت ساکارز به تنهایی برای محاسبه جریان کافی نیست."),
    ("P09","رابطه وانت‌هوف تقریب محلول ایده‌آل است."),
    ("P10","محلول غلیظ ممکن است رفتار غیرایده‌آل داشته باشد."),
    ("P11","ویسکوزیته شیره بر مقاومت انتقال اثر دارد."),
    ("P12","دما می‌تواند ویسکوزیته و متابولیسم را تغییر دهد."),
    ("P13","کمبود آب ممکن است انتقال کربن را محدود کند."),
    ("P14","کاهش فشار منبع می‌تواند گرادیان انتقال را کاهش دهد."),
    ("P15","تخلیه قند در مخزن بر گرادیان فشار اثر دارد."),
    ("P16","اندام‌های مصرف‌کننده ظرفیت تخلیه متفاوت دارند."),
    ("P17","تولید کربن با انتقال کربن یکسان نیست."),
    ("P18","بخشی از کربن روزانه ممکن است ذخیره شود."),
    ("P19","نشاسته گذرا می‌تواند منبع کربن شبانه باشد."),
    ("P20","ذخیره نشاسته ظرفیت نامحدود ندارد."),
    ("P21","تجزیه نشاسته با طول شب ارتباط دارد."),
    ("P22","تنظیم شبانه ذخایر به ساعت زیستی وابسته است."),
    ("P23","رفتار آرابیدوپسیس الزاماً برای همه محصولات معتبر نیست."),
    ("P24","سرعت تجزیه ذخیره باید کالیبره شود."),
    ("P25","تنفس شبانه بخشی از مصرف کربن است."),
    ("P26","رشد شبانه نیز به عرضه کربن نیاز دارد."),
    ("P27","اتمام ذخیره پیش از سپیده‌دم یک ریسک احتمالی است."),
    ("P28","ذخیره باقی‌مانده الزاماً نشانه اختلال نیست."),
    ("P29","تجمع قند ممکن است ناشی از محدودیت مصرف باشد."),
    ("P30","تجمع قند ممکن است ناشی از محدودیت انتقال باشد."),
    ("P31","تغییر نور می‌تواند الگوی ذخیره را تغییر دهد."),
    ("P32","تغییر طول شب می‌تواند نیاز ذخیره را تغییر دهد."),
    ("P33","تراز کربن باید از دوباره‌شماری تنفس جلوگیری کند."),
    ("P34","واحد جرم کربن با جرم ساکارز متفاوت است."),
    ("P35","تخصیص ذخیره با تولید ماده خشک یکسان نیست."),
    ("P36","بدون داده معتبر پیش‌بینی عددی نباید صادر شود.")
]

def num(x):
    if isinstance(x,bool):
        return None
    try:
        v = float(x)
        return v if math.isfinite(v) else None
    except (TypeError,ValueError,OverflowError):
        return None

def nonnegative(x):
    v = num(x)
    return v if v is not None and v >= 0 else None

def positive(x):
    v = num(x)
    return v if v is not None and v > 0 else None

def documented(x):
    return isinstance(x,str) and bool(x.strip())

def osmotic_potential(concentration_mol_l,temp_c):
    c = nonnegative(concentration_mol_l)
    t = num(temp_c)

    if c is None or t is None or t <= -273.15:
        return None

    value = -R*(t+273.15)*c/1000

    return value if math.isfinite(value) else None

def phloem_transport(cfg):
    missing = []

    cs = nonnegative(
        cfg.get("source_sucrose_mol_l")
    )

    ck = nonnegative(
        cfg.get("sink_sucrose_mol_l")
    )

    ps = nonnegative(
        cfg.get("source_turgor_mpa")
    )

    pk = nonnegative(
        cfg.get("sink_turgor_mpa")
    )

    k = positive(
        cfg.get("conductance_l_h_mpa")
    )

    ts = num(cfg.get("source_temp_c"))
    tk = num(cfg.get("sink_temp_c"))

    if not documented(cfg.get("parameter_source")):
        return {
            "status":"insufficient_data",
            "missing_fa":[
                "منبع پارامترهای انتقال آبکش مشخص نیست."
            ]
        }

    result = {
        "status":"insufficient_data",
        "source_osmotic_mpa":osmotic_potential(cs,ts),
        "sink_osmotic_mpa":osmotic_potential(ck,tk),
        "flow_l_h":None,
        "carbon_flux_g_c_h":None,
        "missing_fa":missing,
        "automatic_control":False
    }

    if any(v is None for v in (cs,ck,ps,pk,k)):
        missing.append(
            "غلظت ساکارز، فشار تورژسانس منبع و مخزن "
            "و هدایت مسیر انتقال لازم است."
        )
        return result

    dp = ps-pk
    flow = k*dp

    upstream = cs if flow >= 0 else ck

    flux = (
        flow*upstream*SUCROSE_CARBONS
        *CARBON_MOLAR_MASS
    )

    if not all(math.isfinite(v) for v in (dp,flow,flux)):
        result["status"] = "invalid_numeric_range"
        return result

    result.update({
        "status":"conditional_estimate",
        "pressure_gradient_mpa":dp,
        "flow_l_h":flow,
        "carbon_flux_g_c_h":flux,
        "direction":(
            "source_to_sink" if flow > 0
            else "reverse" if flow < 0
            else "no_pressure_driven_flow"
        ),
        "model":"linear_pressure_flow",
        "assumption_fa":(
            "هدایت موثر مسیر ثابت فرض شده است. "
            "جریان منفی یک نتیجه مدل است و "
            "اثبات برگشت واقعی جریان آبکش نیست."
        )
    })

    return result

def reserve_step(starch,sugar,production,demand,
                 storage,mobilization,capacity,dt):

    incoming = production*dt
    requested = demand*dt

    available = sugar+incoming

    # Mobilization is limited by existing starch.
    released = min(starch,mobilization*dt)

    starch_after = starch-released
    available += released

    consumed = min(available,requested)
    available -= consumed

    # Store only carbon remaining after consumption.
    stored = min(
        available,
        storage*dt,
        max(0,capacity-starch_after)
    )

    starch_after += stored
    sugar_after = available-stored

    residual = (
        starch+sugar+incoming
        -consumed-starch_after-sugar_after
    )

    return {
        "starch_g_c":starch_after,
        "sugar_g_c":sugar_after,
        "produced_g_c":incoming,
        "consumed_g_c":consumed,
        "unmet_demand_g_c":requested-consumed,
        "mobilized_g_c":released,
        "stored_g_c":stored,
        "mass_residual_g_c":residual
    }

def reserve_history(cfg):
    if not documented(cfg.get("parameter_source")):
        return {
            "status":"insufficient_data",
            "reason_fa":"منبع پارامترهای ذخیره مشخص نیست."
        }

    if cfg.get("carbon_basis") != "plant_allocatable_g_c":
        return {
            "status":"insufficient_data",
            "reason_fa":"مبنای کربن قابل تخصیص مشخص نیست."
        }

    starch = nonnegative(cfg.get("initial_starch_g_c"))
    sugar = nonnegative(cfg.get("initial_sugar_g_c"))
    capacity = nonnegative(cfg.get("starch_capacity_g_c"))

    history = cfg.get("intervals")

    if (
        any(v is None for v in (starch,sugar,capacity))
        or starch > capacity
        or not isinstance(history,list)
        or not history
    ):
        return {
            "status":"insufficient_data",
            "reason_fa":"ذخیره اولیه، ظرفیت و تاریخچه لازم است."
        }

    if len(history) > 10000:
        return {"status":"history_limit_exceeded"}

    initial = starch+sugar
    elapsed = 0.0
    rows = []
    first_shortfall = None

    for index,item in enumerate(history):
        if not isinstance(item,dict):
            return {"status":"invalid_history","index":index}

        dt = positive(item.get("duration_h"))
        prod = nonnegative(item.get("production_g_c_h"))
        demand = nonnegative(item.get("demand_g_c_h"))
        store = nonnegative(item.get("storage_limit_g_c_h"))
        release = nonnegative(
            item.get("mobilization_limit_g_c_h")
        )

        if any(v is None for v in (
            dt,prod,demand,store,release
        )):
            return {
                "status":"invalid_history",
                "index":index
            }

        row = reserve_step(
            starch,sugar,prod,demand,
            store,release,capacity,dt
        )

        if not all(math.isfinite(v) for v in row.values()):
            return {
                "status":"invalid_numeric_range",
                "index":index
            }

        if (
            row["unmet_demand_g_c"] > 0
            and first_shortfall is None
        ):
            first_shortfall = index

        elapsed += dt
        starch = row["starch_g_c"]
        sugar = row["sugar_g_c"]

        rows.append({
            **row,
            "interval":index,
            "elapsed_h":elapsed
        })

    produced = sum(x["produced_g_c"] for x in rows)
    consumed = sum(x["consumed_g_c"] for x in rows)
    unmet = sum(x["unmet_demand_g_c"] for x in rows)

    return {
        "status":"conditional_estimate",
        "initial_reserve_g_c":initial,
        "final_starch_g_c":starch,
        "final_sugar_g_c":sugar,
        "total_produced_g_c":produced,
        "total_consumed_g_c":consumed,
        "total_unmet_g_c":unmet,
        "first_shortfall_interval":first_shortfall,
        "duration_h":elapsed,
        "mass_residual_g_c":(
            initial+produced-consumed-starch-sugar
        ),
        "history":rows,
        "assumption_fa":(
            "مصرف قبل از ذخیره‌سازی در هر بازه "
            "یک فرض محاسباتی است؛ "
            "نرخ‌ها باید مستقل کالیبره شوند."
        )
    }

def night_budget(reserve,night_hours,demand_rate):
    reserve = nonnegative(reserve)
    hours = positive(night_hours)
    demand = nonnegative(demand_rate)

    if any(v is None for v in (reserve,hours,demand)):
        return None

    required = hours*demand

    if not math.isfinite(required):
        return None

    return {
        "required_g_c":required,
        "reserve_g_c":reserve,
        "surplus_g_c":max(0,reserve-required),
        "shortfall_g_c":max(0,required-reserve),
        "average_budget_g_c_h":reserve/hours,
        "depletion_time_h":(
            reserve/demand if demand > 0 else None
        ),
        "assumption_fa":(
            "مصرف ثابت و دسترسی کامل به ذخیره فرض شده؛ "
            "این محاسبه مدل ساعت زیستی نیست."
        )
    }

def analyze(data):
    data = data if isinstance(data,dict) else {}
    cfg = data.get("phloem_reserve_inputs")

    if not isinstance(cfg,dict):
        cfg = {}

    transport = cfg.get("transport")
    reserves = cfg.get("reserves")
    night = cfg.get("night")

    transport = transport if isinstance(transport,dict) else {}
    reserves = reserves if isinstance(reserves,dict) else {}
    night = night if isinstance(night,dict) else {}

    budget = None

    if documented(night.get("parameter_source")):
        budget = night_budget(
            night.get("accessible_reserve_g_c"),
            night.get("night_duration_h"),
            night.get("total_demand_g_c_h")
        )

    t = phloem_transport(transport)
    r = reserve_history(reserves)

    hypotheses = []

    if t.get("status") == "conditional_estimate":
        if t["pressure_gradient_mpa"] <= 0:
            hypotheses.append(
                "گرادیان فشار مفروض برای انتقال "
                "مثبت منبع به مخزن کافی نیست."
            )

    if r.get("status") == "conditional_estimate":
        if r["total_unmet_g_c"] > 0:
            hypotheses.append(
                "در تاریخچه مفروض، بخشی از تقاضای "
                "کربن تامین نشده است."
            )

    if budget and budget["shortfall_g_c"] > 0:
        hypotheses.append(
            "ذخیره قابل دسترس در سناریوی مصرف ثابت "
            "برای کل شب کافی نیست."
        )

    return {
        "transport":t,
        "reserves":r,
        "night_budget":budget,
        "hypotheses_fa":hypotheses,
        "references":REFERENCES,
        "automatic_control":False
    }

def report_lines(result):
    lines = ["انتقال آبکش و پویایی ذخایر کربن"]

    t = result["transport"]
    r = result["reserves"]
    n = result["night_budget"]

    if t.get("status") == "conditional_estimate":
        lines.extend([
            f"اختلاف فشار: {t['pressure_gradient_mpa']:.4f} MPa",
            f"جریان حجمی: {t['flow_l_h']:.6f} L/h",
            f"شار کربن: {t['carbon_flux_g_c_h']:.6f} g C/h",
            t["assumption_fa"]
        ])
    else:
        lines.extend(t.get("missing_fa",[]))

    if r.get("status") == "conditional_estimate":
        lines.extend([
            f"نشاسته نهایی: {r['final_starch_g_c']:.4f} g C",
            f"قند نهایی: {r['final_sugar_g_c']:.4f} g C",
            f"تقاضای تامین‌نشده: {r['total_unmet_g_c']:.4f} g C",
            f"باقیمانده تراز جرم: {r['mass_residual_g_c']:.8f} g C",
            r["assumption_fa"]
        ])
    else:
        lines.append(
            r.get("reason_fa","تاریخچه ذخیره قابل محاسبه نیست.")
        )

    if n:
        lines.extend([
            f"نیاز کربن شب: {n['required_g_c']:.4f} g C",
            f"کسری ذخیره: {n['shortfall_g_c']:.4f} g C",
            n["assumption_fa"]
        ])

    lines.extend(result["hypotheses_fa"])

    return list(dict.fromkeys(lines))

def answer(question,result):
    q = str(question).lower()
    q = q.replace("ي","ی").replace("ك","ک")

    terms = (
        "آبکش","نشاسته","ساکارز","اسمزی",
        "ذخیره","قند","مونش","کربن شب",
        "phloem","starch","sucrose","munch"
    )

    if not any(t in q for t in terms):
        return None

    lines = report_lines(result)

    if "نشاسته" in q or "شب" in q:
        lines.append(
            "ذخیره کربوهیدرات روزانه می‌تواند "
            "مصرف شبانه را تامین کند؛ اما سرعت "
            "بسیج ذخیره نیز یک محدودیت مستقل است."
        )

    if "آبکش" in q or "مونش" in q:
        lines.append(
            "انتقال فشاری به اختلاف تورژسانس "
            "و هدایت موثر مسیر وابسته است."
        )

    return chr(10).join(dict.fromkeys(lines))
