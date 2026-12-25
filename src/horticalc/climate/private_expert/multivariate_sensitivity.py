
import math
import itertools

from .canopy_carbon_budget import (
    daily_supply,demand,balance
)

from .physiological_reasoning import num,mapping

VARIABLES = {
    "light":"شدت نور",
    "lai":"شاخص سطح برگ",
    "fruit":"بار میوه",
}

def sensitivity(evaluate,baseline,step=0.1):
    if not 0<step<1:
        raise ValueError("Invalid sensitivity step")

    center = evaluate(1,1,1)

    if center is None:
        return None

    center = num(center)

    if center is None:
        return None

    if abs(center-baseline)>1e-7*max(1,abs(baseline)):
        return None

    rows = []

    for i,name in enumerate(VARIABLES):
        low = [1.0]*3
        high = [1.0]*3

        low[i] -= step
        high[i] += step

        a = num(evaluate(*low))
        b = num(evaluate(*high))

        if a is None or b is None:
            continue

        rows.append({
            "variable":name,
            "label_fa":VARIABLES[name],
            "baseline":center,
            "low":a,
            "high":b,
            "change_at_increase":b-center,
            "change_at_decrease":a-center,
            "central_sensitivity":
                (b-a)/(2*step),
            "curvature":
                (b-2*center+a)/(step**2),
            "relative_step":step,
        })

    return sorted(
        rows,
        key=lambda r:abs(r["central_sensitivity"]),
        reverse=True
    )

def interactions(evaluate,step=0.1):
    rows = []
    names = list(VARIABLES)

    for i,j in itertools.combinations(range(3),2):
        values = []

        for a,b in (
            (1,1),(1,-1),(-1,1),(-1,-1)
        ):
            x = [1.0]*3
            x[i] += a*step
            x[j] += b*step

            values.append(num(evaluate(*x)))

        if None in values:
            continue

        pp,pm,mp,mm = values

        rows.append({
            "variables":[names[i],names[j]],
            "mixed_sensitivity":
                (pp-pm-mp+mm)/(4*step**2),
            "relative_step":step,
        })

    return rows

def analyze(data,models):
    data = mapping(data)
    models = mapping(models)

    result = {
        "status":"insufficient_evidence",
        "sensitivity":[],
        "interactions":[],
        "scenarios":[],
        "findings_fa":[],
        "automatic_control":False,
        "causality_proven":False,
    }

    lines = result["findings_fa"]

    budget = mapping(
        models.get("canopy_carbon_budget")
    )

    base = mapping(budget.get("balance"))
    baseline = num(base.get("balance_g_c_m2_day"))

    if baseline is None:
        lines.append(
            "تحلیل حساسیت روزانه به بودجه معتبر کربن نیاز دارد."
        )
        return result

    canopy = mapping(
        models.get("canopy_light_layers")
    )

    model = mapping(canopy.get("model_result"))

    if not model.get("photosynthesis_calibrated"):
        return result

    c = mapping(data.get("canopy_light_inputs"))
    b = mapping(data.get("canopy_carbon_inputs"))
    m = mapping(data.get("plant_morphology"))

    lai = num(model.get("lai"))
    k = num(model.get("extinction_coefficient"))

    plants = num(m.get("plants_per_m2"))
    fruits = num(m.get("fruits_per_plant"))

    if None in (lai,k,plants,fruits):
        return result

    history = b.get("daily_light_history")
    params = c.get("photosynthesis_parameters")
    gap = b.get("maximum_gap_seconds")

    if not isinstance(history,list):
        return result

    args = (
        b.get("fruit_dry_growth_g_per_fruit_day"),
        b.get("fruit_carbon_fraction"),
        b.get("vegetative_dry_growth_g_per_plant_day"),
        b.get("vegetative_carbon_fraction"),
        b.get("additional_carbon_cost_g_m2_day"),
    )

    cache = {}

    def evaluate(light_factor,lai_factor,fruit_factor):
        key = tuple(round(x,8) for x in (
            light_factor,lai_factor,fruit_factor
        ))

        if key in cache:
            return cache[key]

        if min(key)<0:
            return None

        h = []

        for row in history:
            if not isinstance(row,dict):
                return None

            ppfd = num(row.get("ppfd_umol_m2_s"))

            if ppfd is None or ppfd<0:
                return None

            h.append({
                **row,
                "ppfd_umol_m2_s":
                    ppfd*light_factor,
            })

        s = daily_supply(
            h,lai*lai_factor,k,params,gap
        )

        d = demand(
            plants,fruits*fruit_factor,*args
        )

        if s is None or d is None:
            return None

        value = num(
            balance(s,d)["balance_g_c_m2_day"]
        )

        cache[key] = value

        return value

    rows = sensitivity(evaluate,baseline)

    if rows is None:
        lines.append(
            "بازسازی مدل پایه با بودجه قبلی سازگار نیست؛ "
            "رتبه بندی حساسیت متوقف شد."
        )
        return result

    result["sensitivity"] = rows
    result["interactions"] = interactions(evaluate)

    for lf,af,ff in itertools.product(
        (0.9,1.0,1.1),repeat=3
    ):
        value = evaluate(lf,af,ff)

        if value is None:
            continue

        result["scenarios"].append({
            "light_factor":lf,
            "lai_factor":af,
            "fruit_factor":ff,
            "balance_g_c_m2_day":value,
            "change_from_baseline":value-baseline,
            "hypothetical":True,
        })

    result["scenarios"].sort(
        key=lambda x:x["balance_g_c_m2_day"],
        reverse=True
    )

    result["model_evaluations"] = len(cache)

    result["status"] = (
        "conditional_sensitivity"
        if rows else "insufficient_evidence"
    )

    for row in rows:
        lines.append(
            f"{row['label_fa']}: افزایش فرضی ده درصدی، "
            f"تغییر تراز کربن "
            f"{row['change_at_increase']:+.3f} "
            "گرم کربن بر متر مربع در روز."
        )

    for row in result["interactions"]:
        a,b = row["variables"]

        lines.append(
            f"اثر متقابل {VARIABLES[a]} و "
            f"{VARIABLES[b]} در مدل: "
            f"{row['mixed_sensitivity']:+.4f}."
        )

    if rows:
        lines.append(
            "بیشترین حساسیت محلی تراز کربن در میان "
            "متغیرهای بررسی شده مربوط به "
            +rows[0]["label_fa"]+" است."
        )

    lines.append(
        "حساسیت محلی با عامل محدودکننده قطعی "
        "فیزیولوژیک یکسان نیست."
    )

    lines.append(
        "تغییرات ده درصدی صرفا برای تحلیل عددی هستند "
        "و توصیه اجرایی محسوب نمی شوند."
    )

    lines.append(
        "دما، CO2، هدایت روزنه ای، ظرفیت هیدرولیکی "
        "و ضرایب رشد در این تحلیل ثابت فرض شده اند."
    )

    return result

def report_lines(result):
    lines = list(result.get("findings_fa",[]))

    scenarios = result.get("scenarios",[])

    if scenarios:
        lines.append(
            "مقایسه سناریوهای شرطی نور، سطح برگ و بار میوه"
        )

    for row in scenarios:
        lines.append(
            f"نور {row['light_factor']:.2f}؛ "
            f"سطح برگ {row['lai_factor']:.2f}؛ "
            f"بار میوه {row['fruit_factor']:.2f}؛ "
            f"تراز کربن {row['balance_g_c_m2_day']:+.3f}."
        )

    return lines

def answer(question,result):
    q = str(question).lower()

    terms = (
        "حساسیت","محدودکننده","سناریو",
        "اگر","تغییر","اثر متقابل",
        "sensitivity","scenario","interaction"
    )

    if not any(t in q for t in terms):
        return None

    return chr(10).join(
        result.get("findings_fa",[])
    ) or None
