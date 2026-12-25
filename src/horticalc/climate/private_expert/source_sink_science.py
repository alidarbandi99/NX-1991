
import math

REFERENCES = [
    "Marcelis (1996), Sink strength as a determinant "
    "of dry matter partitioning in the whole plant.",
    "Paul & Foyer (2001), Sink regulation "
    "of photosynthesis.",
    "Marcelis et al. (2004), Flower and fruit abortion "
    "in sweet pepper in relation to source and sink strength."
]

RULES = [
    ("S01", "برگ بالغ معمولاً منبع کربن است."),
    ("S02", "برگ جوان ابتدا مصرف‌کننده کربن است."),
    ("S03", "نقش اندام با مرحله رشد تغییر می‌کند."),
    ("S04", "میوه و ریشه برای کربن رقابت می‌کنند."),
    ("S05", "قدرت مخزن تابع تعداد و ظرفیت رشد اندام است."),
    ("S06", "بار میوه به تنهایی قدرت مخزن را تعیین نمی‌کند."),
    ("S07", "سن میوه بر ظرفیت مصرف کربن اثر دارد."),
    ("S08", "دمای اندام مصرف‌کننده بر رشد آن اثر دارد."),
    ("S09", "دمای برگ و میوه ممکن است متفاوت باشد."),
    ("S10", "افزایش CO2 در محدودیت مخزن ممکن است سود کمتری داشته باشد."),
    ("S11", "نور بیشتر الزاماً افزایش متناسب عملکرد ایجاد نمی‌کند."),
    ("S12", "تجمع قند ممکن است فتوسنتز را محدود کند."),
    ("S13", "تجمع قند به تنهایی اثبات محدودیت مخزن نیست."),
    ("S14", "محدودیت انتقال با محدودیت مصرف متفاوت است."),
    ("S15", "انتقال آبکش به روابط فشار اسمزی وابسته است."),
    ("S16", "وضعیت آبی گیاه بر انتقال کربن اثر دارد."),
    ("S17", "هدایت روزنه‌ای معادل هدایت آبکش نیست."),
    ("S18", "کاهش رشد ریشه ممکن است جذب آب را محدود کند."),
    ("S19", "بار میوه بالا ممکن است رقابت اندام‌ها را تشدید کند."),
    ("S20", "سقط گل و میوه علل متعدد دارد."),
    ("S21", "گرده‌افشانی ناموفق الزاماً ناشی از کمبود کربن نیست."),
    ("S22", "تغییر دمای شب همزمان بر تنفس و رشد اثر دارد."),
    ("S23", "حذف برگ هم منبع و هم ریزاقلیم را تغییر می‌دهد."),
    ("S24", "حذف میوه ممکن است تقاضای کربن را کاهش دهد."),
    ("S25", "تخصیص کربن ثابت جهانی ندارد."),
    ("S26", "تخصیص کربن با مرحله فنولوژیک تغییر می‌کند."),
    ("S27", "ذخیره موقت کربوهیدرات می‌تواند عدم تعادل را تعدیل کند."),
    ("S28", "عرضه و تقاضا باید در مبنای سطح یکسان باشند."),
    ("S29", "شار خالص برگ معادل کربن قابل تخصیص کل گیاه نیست."),
    ("S30", "تنفس نباید دوباره از کربن خالص کسر شود."),
    ("S31", "محدودیت منبع و مخزن می‌توانند همزمان رخ دهند."),
    ("S32", "تراز کربن بدون داده ذخیره ناقص است."),
    ("S33", "محدودیت مخزن با اندازه‌گیری مستقل بررسی می‌شود."),
    ("S34", "ضرایب تخصیص باید کالیبره شوند."),
    ("S35", "تخصیص بالقوه معادل عملکرد برداشت‌شده نیست."),
    ("S36", "مدل نباید دستور خودکار هرس یا حذف میوه صادر کند.")
]

CROP_PROFILES = {
    "pepper": [
        "رقابت میان میوه‌های در حال رشد و گل‌های جدید.",
        "احتمال نوسان تشکیل میوه در اثر تغییر عرضه و تقاضا.",
        "لزوم تفکیک محدودیت کربن از تنش گرده‌افشانی."
    ],
    "tomato": [
        "رقابت خوشه‌های میوه با رأس رویشی و ریشه.",
        "اهمیت سن خوشه و مرحله رشد میوه.",
        "تعداد میوه بدون نرخ رشد برای برآورد تقاضا کافی نیست."
    ],
    "cucumber": [
        "تغییر سریع تقاضای میوه در دوره رشد.",
        "حساسیت توازن منبع و مخزن به سطح برگ فعال.",
        "برداشت میوه ساختار تقاضا را تغییر می‌دهد."
    ],
    "eggplant": [
        "رقابت رشد رویشی و رشد میوه.",
        "لزوم ثبت تعداد و مرحله رشد میوه‌ها."
    ],
    "lettuce": [
        "برگ‌های جوان مخزن اصلی رشد رویشی هستند.",
        "مدل بار میوه برای کاهوی رویشی کاربرد ندارد."
    ]
}

def num(x):
    if isinstance(x,bool):
        return None
    try:
        v = float(x)
        return v if math.isfinite(v) else None
    except (TypeError,ValueError):
        return None

def nonnegative(x):
    v = num(x)
    return v if v is not None and v >= 0 else None

def provenance(x):
    return isinstance(x,str) and bool(x.strip())

def sink_demand(organs):
    if not isinstance(organs,list) or not organs:
        return None

    rows = []
    names = set()

    for item in organs:
        if not isinstance(item,dict):
            return None

        name = item.get("organ")
        count = nonnegative(item.get("count"))
        rate = nonnegative(
            item.get("potential_g_c_per_organ_day")
        )

        if not provenance(name):
            return None

        if name in names:
            return None

        if count is None or rate is None:
            return None

        if not provenance(item.get("source")):
            return None

        demand = count * rate

        if not math.isfinite(demand):
            return None

        names.add(name)

        rows.append({
            "organ": name,
            "count": count,
            "potential_g_c_plant_day": demand,
            "source": item["source"]
        })

    return rows

def allocate(supply, organs, transport=None):
    total = sum(
        x["potential_g_c_plant_day"]
        for x in organs
    )

    if not math.isfinite(total):
        return None

    delivered = supply

    if transport is not None:
        delivered = min(supply,transport)

    allocated = min(delivered,total)
    rows = []

    for item in organs:
        demand = item["potential_g_c_plant_day"]
        fraction = demand/total if total > 0 else 0
        actual = allocated*fraction

        rows.append({
            **item,
            "conditional_allocation_g_c_day": actual,
            "unmet_demand_g_c_day": max(0,demand-actual)
        })

    return {
        "available_g_c_plant_day": supply,
        "potential_demand_g_c_plant_day": total,
        "delivered_g_c_plant_day": delivered,
        "allocated_g_c_plant_day": allocated,
        "unallocated_g_c_plant_day": supply-allocated,
        "unmet_demand_g_c_plant_day": total-allocated,
        "transport_limited_g_c_day": supply-delivered,
        "source_sink_ratio": (
            supply/total if total > 0 else None
        ),
        "mass_residual_g_c_day": (
            supply-sum(
                x["conditional_allocation_g_c_day"]
                for x in rows
            )-(supply-allocated)
        ),
        "organs": rows,
        "allocation_model": "proportional_potential_demand"
    }

def analyze(data):
    data = data if isinstance(data,dict) else {}
    cfg = data.get("source_sink_inputs")

    if not isinstance(cfg,dict):
        cfg = {}

    crop = str(cfg.get("crop",data.get("crop",""))).lower()

    result = {
        "status": "insufficient_data",
        "references": REFERENCES,
        "crop_profile_fa": CROP_PROFILES.get(crop,[]),
        "findings_fa": [],
        "missing_fa": [],
        "hypotheses": [],
        "allocation": None,
        "automatic_control": False
    }

    supply = nonnegative(
        cfg.get("available_g_c_plant_day")
    )

    if (
        cfg.get("carbon_basis") != "allocatable_plant_carbon"
        or not provenance(cfg.get("carbon_source"))
    ):
        supply = None

    organs = sink_demand(cfg.get("organs"))

    transport = nonnegative(
        cfg.get("transport_capacity_g_c_plant_day")
    )

    if not provenance(cfg.get("transport_source")):
        transport = None

    if supply is None:
        result["missing_fa"].append(
            "کربن قابل تخصیص کل گیاه در شبانه‌روز "
            "با منبع معتبر لازم است."
        )

    if organs is None:
        result["missing_fa"].append(
            "تعداد اندام‌ها و ظرفیت بالقوه مصرف کربن "
            "هر گروه همراه منبع لازم است."
        )

    if transport is None:
        result["missing_fa"].append(
            "ظرفیت انتقال آبکش مشخص نیست؛ "
            "محدودیت انتقال قابل رد یا تایید نیست."
        )

    if supply is not None and organs is not None:
        a = allocate(supply,organs,transport)
        result["allocation"] = a

        if a is not None:
            result["status"] = "conditional_estimate"

            demand = a["potential_demand_g_c_plant_day"]

            if supply < demand:
                result["hypotheses"].append({
                    "id": "source_shortfall",
                    "status": "model_supported",
                    "text_fa": (
                        "عرضه کربن برای تامین کل تقاضای "
                        "بالقوه اندام‌ها کافی نیست."
                    )
                })

            if supply > demand:
                result["hypotheses"].append({
                    "id": "sink_capacity",
                    "status": "model_supported",
                    "text_fa": (
                        "عرضه از ظرفیت بالقوه مصرف "
                        "اندام‌های ثبت‌شده بیشتر است؛ "
                        "ذخیره یا محدودیت مخزن بررسی شود."
                    )
                })

            if (
                transport is not None
                and transport < min(supply,demand)
            ):
                result["hypotheses"].append({
                    "id": "transport_bottleneck",
                    "status": "model_supported",
                    "text_fa": (
                        "ظرفیت انتقال مفروض، تخصیص "
                        "کربن را محدود می‌کند."
                    )
                })

    sugar = num(cfg.get("leaf_sugar_change"))
    growth = num(cfg.get("sink_growth_change"))

    if (
        sugar is not None and growth is not None
        and provenance(cfg.get("trend_source"))
        and sugar > 0 and growth < 0
    ):
        result["hypotheses"].append({
            "id": "sink_feedback",
            "status": "candidate",
            "text_fa": (
                "افزایش قند برگ همراه کاهش رشد مخزن "
                "با محدودیت مصرف یا انتقال سازگار است؛ "
                "اما رابطه علّی اثبات نشده است."
            )
        })

    result["findings_fa"].append(
        "محدودیت تولید، انتقال و مصرف کربن "
        "سه مکانیسم متفاوت و قابل هم‌وقوع هستند."
    )

    return result

def report_lines(result):
    lines = ["تحلیل فیزیولوژیک منبع و مخزن"]

    a = result.get("allocation")

    if a is not None:
        lines.extend([
            "مبنای محاسبه: گرم کربن بر گیاه در روز.",
            f"عرضه: {a['available_g_c_plant_day']:.3f}",
            f"تقاضای بالقوه: {a['potential_demand_g_c_plant_day']:.3f}",
            f"تقاضای تامین‌نشده: {a['unmet_demand_g_c_plant_day']:.3f}",
            f"کربن تخصیص‌نیافته: {a['unallocated_g_c_plant_day']:.3f}"
        ])

        ratio = a["source_sink_ratio"]

        if ratio is not None:
            lines.append(
                f"نسبت عرضه به تقاضا: {ratio:.3f}"
            )

        for row in a["organs"]:
            lines.append(
                f"{row['organ']}: تخصیص بالقوه "
                f"{row['conditional_allocation_g_c_day']:.3f}"
            )

        lines.append(
            "تخصیص بر اساس سهم نسبی تقاضای بالقوه "
            "محاسبه شده، نه اولویت واقعی کالیبره‌شده اندام‌ها."
        )

    lines.extend(
        x["text_fa"] for x in result.get("hypotheses",[])
    )

    lines.extend(result.get("crop_profile_fa",[]))
    lines.extend(result.get("findings_fa",[]))
    lines.extend(result.get("missing_fa",[]))

    return list(dict.fromkeys(lines))

def answer(question,result):
    q = str(question).lower()
    q = q.replace("ي","ی").replace("ك","ک")

    terms = (
        "منبع","مخزن","بار میوه","قند","آبکش",
        "تخصیص","سقط","ریزش گل","رقابت",
        "source","sink","phloem","partition"
    )

    if not any(t in q for t in terms):
        return None

    lines = report_lines(result)

    if "میوه" in q or "سقط" in q or "گل" in q:
        lines.append(
            "برای تفکیک محدودیت کربن از سایر علل، "
            "بار میوه، سن میوه، سطح برگ فعال، "
            "دما، نور و وضعیت گرده‌افشانی بررسی شوند."
        )

    if "قند" in q or "آبکش" in q:
        lines.append(
            "قند زیاد برگ ممکن است حاصل کاهش مصرف، "
            "اختلال انتقال یا تغییر تولید و ذخیره باشد."
        )

    return chr(10).join(dict.fromkeys(lines))
