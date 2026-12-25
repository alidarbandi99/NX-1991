"""Private climate energy and transpiration science."""

from math import exp, isfinite

REFERENCES = [
    "Monteith and Unsworth. Principles of Environmental Physics. 4th ed.",
    "Jones. Plants and Microclimate. 3rd ed.",
    "Allen et al. (1998). FAO Irrigation and Drainage Paper 56.",
    "Grossiord et al. (2020). New Phytologist. DOI:10.1111/nph.16485",
]

def num(x):
    return (
        isinstance(x,(int,float))
        and not isinstance(x,bool)
        and isfinite(x)
    )

def es(t):
    return 0.6108*exp(17.27*t/(t+237.3))

def slope(t):
    return 4098*es(t)/(t+237.3)**2

def latent_heat(t):
    return (2.501-0.002361*t)*1e6

def penman_monteith(
    t, pressure, vpd, rn, storage,
    ra, rs, air_density
):
    values = (
        t,pressure,vpd,rn,storage,
        ra,rs,air_density
    )

    if not all(num(x) for x in values):
        return None

    if not -40 <= t <= 70:
        return None

    if (
        pressure <= 0 or vpd < 0
        or vpd >= pressure
        or ra <= 0 or rs < 0
        or air_density <= 0
    ):
        return None

    cp = 1004.0
    lam = latent_heat(t)
    delta = slope(t)
    gamma = cp*pressure/(0.622*lam)

    energy = rn-storage

    radiative = delta*energy
    aerodynamic = air_density*cp*vpd/ra

    denominator = (
        delta+gamma*(1+rs/ra)
    )

    le = (
        radiative+aerodynamic
    )/denominator

    return {
        "latent_heat_w_m2": le,
        "signed_water_flux_kg_m2_s": le/lam,
        "evaporative_flux_kg_m2_h":
            le/lam*3600 if le >= 0 else None,
        "available_energy_w_m2": energy,
        "saturation_slope_kpa_c": delta,
        "psychrometric_constant_kpa_c": gamma,
        "radiative_numerator": radiative,
        "aerodynamic_numerator": aerodynamic,
        "scope": "steady_state_bulk_surface",
        "negative_flux_requires_review": le < 0,
    }

RULES = [
    (
        "ENERGY01",
        "تعادل انرژی",
        "تابش خالص میان گرمای محسوس، گرمای نهان و ذخیره انرژی تقسیم می‌شود.",
        "تابش خالص با PPFD یا لوکس یکسان نیست."
    ),
    (
        "ENERGY02",
        "گرمای محسوس",
        "انتقال گرمای محسوس به اختلاف دمای سطح و هوا و مقاومت انتقال حرارت وابسته است.",
        "اختلاف دما بدون مقاومت انتقال برای محاسبه شار کافی نیست."
    ),
    (
        "ENERGY03",
        "گرمای نهان",
        "تبخیر آب انرژی مصرف می‌کند و می‌تواند موجب خنک شدن برگ شود.",
        "برگ سرد الزاماً تعرق زیاد ندارد."
    ),
    (
        "ENERGY04",
        "مقاومت آیرودینامیکی",
        "گردش هوا می‌تواند مقاومت لایه مرزی را تغییر دهد.",
        "افزایش سرعت هوا الزاماً موجب افزایش خالص تعرق نمی‌شود."
    ),
    (
        "ENERGY05",
        "مقاومت سطحی",
        "مقاومت روزنه‌ای و کوتیکولی انتقال بخار از سطح گیاه را محدود می‌کنند.",
        "مقاومت تاج گیاه با مقاومت یک برگ یکسان نیست."
    ),
    (
        "ENERGY06",
        "پنمن مانتیث",
        "مدل پنمن مانتیث تقاضای تبخیری، انرژی و مقاومت انتقال را ترکیب می‌کند.",
        "پارامترهای چمن مرجع FAO56 نباید مستقیماً به برگ فلفل یا گوجه تعمیم داده شوند."
    ),
    (
        "ENERGY07",
        "تنش هیدرولیکی",
        "اگر تقاضای آب از ظرفیت تأمین ریشه بیشتر شود، وضعیت آبی برگ ممکن است افت کند.",
        "VPD بالا به تنهایی اثبات تنش هیدرولیکی نیست."
    ),
    (
        "ENERGY08",
        "بسته شدن روزنه",
        "افزایش مقاومت روزنه‌ای می‌تواند پاسخ تعرق به افزایش VPD را محدود کند.",
        "رابطه تعرق و VPD الزاماً خطی نیست."
    ),
    (
        "ENERGY09",
        "سرد شدن شبانه",
        "تبادل تابشی با سطوح سرد می‌تواند دمای برگ را کاهش دهد.",
        "دمای هوای گلخانه به تنهایی خطر میعان را مشخص نمی‌کند."
    ),
    (
        "ENERGY10",
        "اثر سایه اندازی",
        "سایه اندازی می‌تواند بار تابشی و دمای برگ را کاهش دهد.",
        "سایه بیش از نیاز ممکن است فتوسنتز را محدود کند."
    ),
    (
        "ENERGY11",
        "مه پاشی",
        "تبخیر قطرات می‌تواند دمای هوا را کاهش و فشار بخار را افزایش دهد.",
        "خطر خیسی برگ و ظرفیت تبخیر باید بررسی شود."
    ),
    (
        "ENERGY12",
        "گرمایش",
        "گرمایش می‌تواند فشار بخار اشباع را افزایش دهد و شرایط میعان را تغییر دهد.",
        "گرمایش بدون خروج بخار آب الزاماً رطوبت مطلق را کاهش نمی‌دهد."
    ),
    (
        "ENERGY13",
        "تهویه",
        "تهویه می‌تواند گرما، رطوبت و CO2 را هم‌زمان تغییر دهد.",
        "اثر تهویه به شرایط داخل و خارج وابسته است."
    ),
    (
        "ENERGY14",
        "سطح برگ",
        "توزیع نور، جریان هوا و هدایت روزنه‌ای در تاج گیاه ناهمگن است.",
        "ضرب ساده شار یک برگ در LAI ممکن است برآورد نادرست ایجاد کند."
    ),
    (
        "ENERGY15",
        "فشار اتمسفر",
        "فشار اتمسفر بر تبدیل اختلاف فشار بخار به اختلاف کسر مولی اثر دارد.",
        "فشار ثابت سطح دریا نباید به همه ارتفاعات تعمیم داده شود."
    ),
    (
        "ENERGY16",
        "عدم تعادل زمانی",
        "تغییر سریع تابش و تهویه می‌تواند تعادل پایدار انرژی را مختل کند.",
        "مدل پایدار برای همه تغییرات گذرا معتبر نیست."
    ),
]

FIELDS = (
    "air_temp_c",
    "air_pressure_kpa",
    "net_radiation_w_m2",
    "energy_storage_w_m2",
    "aerodynamic_resistance_s_m",
    "surface_resistance_s_m",
    "air_density_kg_m3",
)

def analyze(data, vapor):
    missing = [
        k for k in FIELDS
        if not num(data.get(k))
    ]

    vpd = vapor.get("air_vpd_kpa")

    if not num(vpd):
        missing.append("air_vpd_kpa")

    scope = data.get("energy_surface_scope")

    if scope not in ("leaf","canopy"):
        missing.append("energy_surface_scope")

    result = {
        "model": None,
        "missing": missing,
        "findings": [],
        "references": REFERENCES,
        "automatic_control": False,
    }

    if not missing:
        result["model"] = penman_monteith(
            data["air_temp_c"],
            data["air_pressure_kpa"],
            vpd,
            data["net_radiation_w_m2"],
            data["energy_storage_w_m2"],
            data["aerodynamic_resistance_s_m"],
            data["surface_resistance_s_m"],
            data["air_density_kg_m3"],
        )

    leaf_delta = vapor.get("leaf_air_delta_c")
    leaf_vpd = vapor.get("leaf_vpd_kpa")

    if num(leaf_delta):
        if leaf_delta > 0:
            result["findings"].append(
                "برگ گرم‌تر از هوا است؛ بار تابشی، مقاومت انتقال گرما و محدودیت خنک‌کنندگی تبخیری باید تفکیک شوند."
            )
        elif leaf_delta < 0:
            result["findings"].append(
                "برگ سردتر از هوا است؛ تبخیر و سردشدن تابشی از توضیحات ممکن هستند."
            )

    if num(leaf_vpd) and leaf_vpd <= 0:
        result["findings"].append(
            "اولویت بررسی با خطر اشباع و میعان سطح برگ است؛ افزایش تعرق نباید از این وضعیت استنباط شود."
        )

    result["findings"].append(
        "برای تفکیک محدودیت انرژی، روزنه و ریشه، داده‌های مستقل هر سه مسیر لازم است."
    )

    return result

def report_lines(result):
    lines = ["تحلیل تعادل انرژی و انتقال آب"]

    lines.extend(result["findings"])

    model = result["model"]

    if model is not None:
        le = model["latent_heat_w_m2"]
        lines.append(
            f"شار گرمای نهان مدل: {le:.3f} W/m²"
        )

        flux = model["evaporative_flux_kg_m2_h"]

        if flux is not None:
            lines.append(
                f"شار تبخیری مدل: {flux:.4f} kg/m²/h"
            )
        else:
            lines.append(
                "شار منفی مدل نیازمند بررسی شرایط میعان و اعتبار فرضیات است."
            )

        lines.append(
            "این خروجی برآورد مدل است، نه اندازه‌گیری مستقیم تعرق."
        )
    else:
        lines.append(
            "داده کافی یا معتبر برای حل عددی تعادل انرژی وجود ندارد."
        )

    return lines

def answer(question,result):
    q = question.lower().translate(
        str.maketrans("يك","یک")
    )

    groups = [
        (("انرژی","پنمن","مانتیث"),
         ("ENERGY01","ENERGY03","ENERGY06")),
        (("روزنه","مقاومت"),
         ("ENERGY04","ENERGY05","ENERGY08")),
        (("ریشه","هیدرولیک"),
         ("ENERGY07",)),
        (("شب","شبنم","میعان"),
         ("ENERGY09","ENERGY12")),
        (("سایه","شید","تابش"),
         ("ENERGY01","ENERGY10")),
        (("مه پاش","مه‌پاش","فوگر"),
         ("ENERGY11",)),
        (("تهویه","فن","باد"),
         ("ENERGY04","ENERGY13")),
        (("گرمایش","هیتر"),
         ("ENERGY12",)),
        (("فشار","ارتفاع"),
         ("ENERGY15",)),
        (("تاج","سطح برگ","lai"),
         ("ENERGY14",)),
        (("زمان","روند"),
         ("ENERGY16",)),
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

    if "ENERGY06" in ids and result["missing"]:
        lines.append(
            "برای محاسبه دقیق، داده تابش خالص، فشار هوا و مقاومت‌های انتقال لازم است."
        )

    return "\n".join(dict.fromkeys(lines))
