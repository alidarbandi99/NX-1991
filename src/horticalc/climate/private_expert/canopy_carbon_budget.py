
import math
from .canopy_light_layers import integrate,num

CARBON_MOLAR_MASS = 12.011

def daily_supply(history,lai,k,parameters,max_gap_s):
    lai,k,max_gap_s = map(num,(lai,k,max_gap_s))

    if None in (lai,k,max_gap_s):
        return None

    if max_gap_s <= 0:
        return None

    if not isinstance(history,list) or len(history)<2:
        return None

    points = []

    for row in history:
        if not isinstance(row,dict):
            return None

        t = num(row.get("elapsed_seconds"))
        ppfd = num(row.get("ppfd_umol_m2_s"))

        if t is None or ppfd is None:
            return None

        if not 0 <= t <= 86400:
            return None

        r = integrate(ppfd,lai,k,parameters)

        if r is None:
            return None

        a = r["net_canopy_co2_umol_m2_s"]

        if a is None:
            return None

        points.append((t,a))

    if points[0][0] != 0 or points[-1][0] != 86400:
        return None

    total = 0.0
    positive = 0.0
    negative = 0.0

    for (t1,a1),(t2,a2) in zip(points,points[1:]):
        dt = t2-t1

        if dt <= 0 or dt > max_gap_s:
            return None

        total += (a1+a2)*dt/2

        if a1*a2 < 0:
            fraction = abs(a1)/(abs(a1)+abs(a2))
            parts = (
                a1*dt*fraction/2,
                a2*dt*(1-fraction)/2,
            )
        else:
            parts = ((a1+a2)*dt/2,)

        for area in parts:
            positive += max(0,area)
            negative += max(0,-area)

    factor = CARBON_MOLAR_MASS/1e6

    return {
        "net_leaf_carbon_g_m2_day":total*factor,
        "positive_exchange_g_c_m2_day":positive*factor,
        "negative_exchange_g_c_m2_day":negative*factor,
        "duration_seconds":86400,
        "observations":len(points),
        "leaf_respiration_already_included":True,
    }

def demand(plants,fruits,fruit_growth,fruit_c,
           vegetative_growth,vegetative_c,other_cost):

    values = list(map(num,(
        plants,fruits,fruit_growth,fruit_c,
        vegetative_growth,vegetative_c,other_cost
    )))

    if None in values:
        return None

    plants,fruits,fg,fc,vg,vc,cost = values

    if min(values)<0 or fc>1 or vc>1:
        return None

    if plants<=0:
        return None

    fruit = plants*fruits*fg*fc
    vegetative = plants*vg*vc

    return {
        "fruit_carbon_g_m2_day":fruit,
        "vegetative_carbon_g_m2_day":vegetative,
        "additional_carbon_cost_g_m2_day":cost,
        "total_demand_g_c_m2_day":
            fruit+vegetative+cost,
    }

def balance(supply,d):
    net = supply["net_leaf_carbon_g_m2_day"]
    required = d["total_demand_g_c_m2_day"]
    residual = net-required

    return {
        "supply_g_c_m2_day":net,
        "demand_g_c_m2_day":required,
        "balance_g_c_m2_day":residual,
        "deficit_g_c_m2_day":max(0,-residual),
        "surplus_g_c_m2_day":max(0,residual),
        "coverage_ratio":
            net/required if required>0 else None,
        "status":
            "conditional_deficit" if residual<0
            else "conditional_sufficient",
    }

def analyze(data,canopy):
    result = {
        "status":"insufficient_evidence",
        "supply":None,
        "demand":None,
        "balance":None,
        "scenarios":[],
        "findings_fa":[],
        "automatic_control":False,
    }

    lines = result["findings_fa"]

    if not isinstance(data,dict):
        return result

    c = data.get("canopy_light_inputs") or {}
    m = data.get("plant_morphology") or {}
    b = data.get("canopy_carbon_inputs") or {}

    if not all(isinstance(x,dict) for x in (c,m,b)):
        return result

    row = canopy.get("model_result") or {}

    if not row.get("photosynthesis_calibrated"):
        lines.append(
            "برای بودجه کربن روزانه، مدل فتوسنتز "
            "تاج پوشش باید کالیبره شده باشد."
        )
        return result

    lai = row.get("lai")
    k = row.get("extinction_coefficient")

    params = c.get("photosynthesis_parameters")
    history = b.get("daily_light_history")

    if b.get("history_scope") != "complete_local_day":
        lines.append(
            "تاریخچه کامل یک شبانه روز لازم است."
        )
        return result

    if b.get("day_length_seconds") != 86400:
        lines.append(
            "این مدل فقط روزهای دارای 86400 ثانیه را پوشش می‌دهد."
        )
        return result

    supply = daily_supply(
        history,lai,k,params,
        b.get("maximum_gap_seconds")
    )

    if supply is None:
        lines.append(
            "پوشش زمانی یا داده نور برای انتگرال "
            "روزانه کافی نیست."
        )
        return result

    result["supply"] = supply
    result["history_local_date"] = b.get("history_local_date")
    result["history_reference"] = b.get("history_reference")
    result["photosynthesis_reference"] = canopy.get("photosynthesis_reference")
    result["extinction_reference"] = canopy.get("extinction_reference")

    if not isinstance(b.get("demand_reference"),str) or not b["demand_reference"].strip():
        lines.append(
            "پارامترهای رشد و تقاضای کربن "
            "به مرجع یا اندازه گیری نیاز دارند."
        )
        return result

    if b.get("additional_cost_excludes_leaf_respiration") is not True:
        lines.append(
            "برای جلوگیری از کسر دوباره تنفس برگ، "
            "تعریف هزینه کربنی باید مشخص شود."
        )
        return result

    plants = m.get("plants_per_m2")
    fruits = m.get("fruits_per_plant")

    args = (
        b.get("fruit_dry_growth_g_per_fruit_day"),
        b.get("fruit_carbon_fraction"),
        b.get("vegetative_dry_growth_g_per_plant_day"),
        b.get("vegetative_carbon_fraction"),
        b.get("additional_carbon_cost_g_m2_day"),
    )

    d = demand(plants,fruits,*args)

    if d is None:
        lines.append(
            "اطلاعات رشد ماده خشک، سهم کربن "
            "یا هزینه های غیر برگی ناقص است."
        )
        return result

    result["demand"] = d
    result["demand_reference"] = b["demand_reference"]
    result["balance"] = balance(supply,d)
    result["status"] = result["balance"]["status"]

    net = supply["net_leaf_carbon_g_m2_day"]
    required = d["total_demand_g_c_m2_day"]

    lines.append(
        f"تامین خالص کربن برگ: {net:.3f} "
        "گرم کربن بر متر مربع زمین در روز."
    )

    lines.append(
        f"تقاضای کل مدل شده: {required:.3f} "
        "گرم کربن بر متر مربع زمین در روز."
    )

    if net<required:
        lines.append(
            "مدل تحت فرضیات فعلی کسری کربن نشان می‌دهد. "
            "مشارکت ذخایر، محدودیت انتقال و تغییر "
            "سرعت رشد باید جداگانه بررسی شوند."
        )
    else:
        lines.append(
            "تامین مدل شده برای تقاضای واردشده کافی است؛ "
            "این نتیجه تضمین عملکرد واقعی نیست."
        )

    for lf in (0.8,1.0,1.2):
        alternative_supply = daily_supply(
            history,lai*lf,k,params,
            b.get("maximum_gap_seconds")
        )

        if alternative_supply is None:
            continue

        for ff in (0.8,1.0,1.2):
            alternative_demand = demand(
                plants,float(fruits)*ff,*args
            )

            if alternative_demand is None:
                continue

            result["scenarios"].append({
                "lai_factor":lf,
                "fruit_load_factor":ff,
                "hypothetical":True,
                **balance(
                    alternative_supply,
                    alternative_demand
                ),
            })

    lines.append(
        "سناریوها با فرض ثابت بودن رشد هر میوه، "
        "ضرایب فتوسنتز و سایر شرایط محاسبه شده‌اند."
    )

    lines.append(
        "این مدل بودجه شرطی کربن است؛ "
        "اثر تغییرات دما، CO2، هدایت روزنه ای، "
        "ذخایر و بازخورد رشد در طول روز "
        "به صورت پویا در آن حل نشده است."
    )

    return result

def report_lines(result):
    lines = list(result.get("findings_fa",[]))

    for row in result.get("scenarios",[]):
        lines.append(
            f"سطح برگ نسبی {row['lai_factor']:.2f}؛ "
            f"بار میوه نسبی {row['fruit_load_factor']:.2f}؛ "
            f"تراز کربن {row['balance_g_c_m2_day']:.3f} "
            "گرم کربن بر متر مربع در روز."
        )

    return lines

def answer(question,result):
    q = str(question).lower()

    terms = (
        "کربن","میوه","باردهی","بار میوه",
        "ماده خشک","فتوسنتز","رشد رویشی",
        "carbon","fruit","source","sink"
    )

    if not any(t in q for t in terms):
        return None

    return chr(10).join(report_lines(result)) or None
