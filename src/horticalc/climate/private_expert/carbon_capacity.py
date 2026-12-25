
import math

CARBON_MOLAR_MASS = 12.011

REFERENCES = [
    "Marcelis, 1996. Sink strength as a determinant of dry matter partitioning in the whole plant.",
    "Farquhar, von Caemmerer and Berry, 1980. A biochemical model of photosynthetic CO2 assimilation.",
]

def num(x):
    if isinstance(x, bool):
        return None
    try:
        x = float(x)
        return x if math.isfinite(x) else None
    except (TypeError, ValueError, OverflowError):
        return None

def nonnegative(x):
    x = num(x)
    return x if x is not None and x >= 0 else None

def fraction(x):
    x = num(x)
    return x if x is not None and 0 <= x <= 1 else None

def leaf_area(plants, leaves, area):
    values = [nonnegative(x) for x in (plants, leaves, area)]
    if None in values:
        return None
    return math.prod(values) / 10000

def carbon_supply(history, max_gap_s):
    gap = nonnegative(max_gap_s)
    if not isinstance(history, list) or len(history) < 2:
        return None
    if gap is None or gap <= 0:
        return None

    rows = []
    for row in history:
        if not isinstance(row, dict):
            return None
        t = num(row.get("time_s"))
        a = num(row.get("net_canopy_co2_umol_m2_s"))
        if t is None or a is None:
            return None
        rows.append((t,a))

    total = 0.0
    for (t0,a0),(t1,a1) in zip(rows,rows[1:]):
        dt = t1-t0
        if dt <= 0 or dt > gap:
            return None
        total += (a0+a1)*0.5*dt

    duration = rows[-1][0]-rows[0][0]
    return {
        "net_carbon_g_m2": total*CARBON_MOLAR_MASS/1e6,
        "duration_s": duration,
        "start_s": rows[0][0],
        "end_s": rows[-1][0],
        "basis": "ground_area",
    }

def fruit_demand(data, duration_days):
    n = nonnegative(data.get("fruits_per_plant"))
    density = nonnegative(data.get("plants_per_m2"))
    growth = nonnegative(data.get("fruit_fresh_growth_g_day"))
    dm = fraction(data.get("fruit_dry_matter_fraction"))
    carbon = fraction(data.get("fruit_dry_carbon_fraction"))

    if None in (n,density,growth,dm,carbon):
        return None

    return n*density*growth*dm*carbon*duration_days

def vegetative_demand(data, duration_days):
    density = nonnegative(data.get("plants_per_m2"))
    growth = nonnegative(data.get("vegetative_dry_growth_g_plant_day"))
    carbon = fraction(data.get("vegetative_dry_carbon_fraction"))

    if None in (density,growth,carbon):
        return None

    return density*growth*carbon*duration_days

def analyze(data):
    data = data if isinstance(data,dict) else {}
    m = data.get("plant_morphology") or {}
    c = data.get("carbon_capacity_inputs") or {}

    if not isinstance(m,dict):
        m = {}
    if not isinstance(c,dict):
        c = {}

    d = dict(c)
    for key in ("plants_per_m2","leaves_per_plant",
                "mean_leaf_area_cm2","measured_leaf_area_m2_per_plant",
                "fruits_per_plant"):
        if m.get(key) is not None:
            d[key] = m[key]

    from .plant_morphology import analyze as morphology
    area = morphology(d)
    lai = area["lai"]

    density = nonnegative(d.get("plants_per_m2"))
    fruits = nonnegative(d.get("fruits_per_plant"))

    fruit_load = (
        density*fruits
        if density is not None and fruits is not None
        else None
    )

    supply = carbon_supply(
        c.get("canopy_net_co2_history"),
        c.get("max_gap_s"),
    )

    result = {
        "lai": lai,
        "leaf_area_method": area["leaf_area_method"],
        "fruits_per_m2": fruit_load,
        "supply": supply,
        "fruit_carbon_demand_g_m2": None,
        "vegetative_carbon_demand_g_m2": None,
        "remaining_carbon_g_m2": None,
        "status": "insufficient_evidence",
        "findings_fa": [],
        "references": REFERENCES,
        "automatic_control": False,
    }

    lines = result["findings_fa"]

    if lai is not None:
        lines.append(f"شاخص سطح برگ: {lai:.3f}")

    if fruit_load is not None:
        lines.append(f"بار میوه: {fruit_load:.2f} عدد در متر مربع")

    if supply is None:
        lines.append(
            "برای تراز کربن، تاریخچه معتبر جذب خالص CO2 تاج پوشش لازم است."
        )
        return result

    days = supply["duration_s"]/86400

    fruit = fruit_demand(d,days)
    veg = vegetative_demand(d,days)

    result["fruit_carbon_demand_g_m2"] = fruit
    result["vegetative_carbon_demand_g_m2"] = veg

    available = supply["net_carbon_g_m2"]

    lines.append(
        f"جذب خالص کربن تاج پوشش در بازه مشاهده: {available:.3f} گرم کربن بر متر مربع."
    )

    if fruit is None or veg is None:
        lines.append(
            "داده رشد و ترکیب ماده خشک برای برآورد کامل تقاضای کربن کافی نیست."
        )
        return result

    # Growth rates must describe the same interval.
    if c.get("growth_rates_match_interval") is not True:
        lines.append(
            "هم‌زمانی داده‌های رشد و جذب کربن تأیید نشده است."
        )
        return result

    remaining = available-fruit-veg
    result["remaining_carbon_g_m2"] = remaining

    lines.append(f"تقاضای کربن میوه: {fruit:.3f} گرم بر متر مربع.")
    lines.append(f"تقاضای کربن رشد رویشی: {veg:.3f} گرم بر متر مربع.")
    lines.append(f"مانده جزئی کربن: {remaining:.3f} گرم بر متر مربع.")

    if remaining < 0:
        result["status"] = "conditional_carbon_shortfall"
        lines.append(
            "جذب خالص مشاهده‌شده برای پوشش تقاضای برآوردشده کافی نیست؛ "
            "مصرف ذخایر، خطای اندازه‌گیری و محدودیت فتوسنتز باید بررسی شوند."
        )
    else:
        result["status"] = "partial_balance_nonnegative"
        lines.append(
            "مانده جزئی نامنفی است؛ این نتیجه کفایت کل کربن گیاه را اثبات نمی‌کند."
        )

    lines.append(
        "تنفس اندام‌های خارج از تاج پوشش، تغییر ذخایر و سایر مصارف "
        "در این تراز جزئی محاسبه نشده‌اند."
    )

    return result

def report_lines(result):
    return list(result.get("findings_fa",[]))

def answer(question,result):
    q = str(question).lower()
    terms = (
        "کربن","بار میوه","سطح برگ","رشد میوه",
        "ماده خشک","تولید","carbon","fruit","lai",
        "source","sink"
    )
    if not any(term in q for term in terms):
        return None
    return chr(10).join(report_lines(result)) or None
