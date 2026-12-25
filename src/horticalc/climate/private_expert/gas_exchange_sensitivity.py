
import math
import itertools
from copy import deepcopy

VARIABLES = {
    "air_temp_c": ("دمای هوا", 2.0),
    "rh_percent": ("رطوبت نسبی", 5.0),
    "co2_ppm": ("دی اکسید کربن", 100.0),
}

OUTPUTS = {
    "assimilation_umol_m2_s",
    "net_assimilation_umol_m2_s",
    "net_photosynthesis_umol_m2_s",
    "photosynthesis_umol_m2_s",
    "net_co2_umol_m2_s",
    "net_canopy_co2_umol_m2_s",
    "transpiration_mmol_m2_s",
    "stomatal_conductance_mol_m2_s",
    "gs_mol_m2_s",
    "ci_ppm",
    "leaf_vpd_kpa",
    "air_vpd_kpa",
}

def number(x):
    if isinstance(x,bool):
        return None

    if not isinstance(x,(int,float)):
        return None

    x = float(x)

    return x if math.isfinite(x) else None

def metrics(obj,path=()):
    result = {}

    if not isinstance(obj,dict):
        return result

    for key,value in obj.items():
        name = path+(str(key),)

        if isinstance(value,dict):
            result.update(metrics(value,name))

        elif key in OUTPUTS:
            v = number(value)

            if v is not None:
                result[".".join(name)] = v

    return result

def saturation_pressure(t):
    return 0.6108*math.exp(
        17.27*t/(t+237.3)
    )

def vapor_state(t,rh,leaf=None):
    ea = saturation_pressure(t)*rh/100

    result = {
        "air_vpd_kpa":
            saturation_pressure(t)-ea,
        "actual_vapor_pressure_kpa":ea,
    }

    if leaf is not None:
        result["leaf_vpd_kpa"] = (
            saturation_pressure(leaf)-ea
        )

    return result

def valid(t,rh,co2):
    return (
        -10<=t<=60
        and 0<=rh<=100
        and 0<co2<=5000
    )

def analyze(data,solver):
    result = {
        "status":"insufficient_evidence",
        "baseline":{},
        "scenarios":[],
        "sensitivities":[],
        "interactions":[],
        "findings_fa":[],
        "rejected_scenarios":[],
        "automatic_control":False,
        "causality_proven":False,
    }

    lines = result["findings_fa"]

    if not isinstance(data,dict):
        return result

    keys = list(VARIABLES)

    base = tuple(
        number(data.get(k)) for k in keys
    )

    if None in base or not valid(*base):
        lines.append(
            "برای تحلیل حساسیت تبادل گازی، "
            "دمای هوا، رطوبت و CO2 معتبر لازم است."
        )
        return result

    leaf = number(data.get("leaf_temp_c"))

    if leaf is not None and not -10<=leaf<=70:
        leaf = None

    cache = {}

    def evaluate(offsets):
        offsets = tuple(offsets)

        if offsets in cache:
            return cache[offsets]

        values = tuple(
            base[i]+offsets[i]*VARIABLES[k][1]
            for i,k in enumerate(keys)
        )

        if not valid(*values):
            result["rejected_scenarios"].append({
                "offsets":list(offsets),
                "reason":"outside_computational_domain",
            })
            cache[offsets] = None
            return None

        d = deepcopy(data)
        d.update(dict(zip(keys,values)))

        try:
            solved = solver(d)
        except (ValueError,ArithmeticError) as exc:
            result["rejected_scenarios"].append({
                "offsets":list(offsets),
                "reason":type(exc).__name__,
            })
            cache[offsets] = None
            return None

        output = metrics(solved)

        state = vapor_state(
            values[0],values[1],leaf
        )

        for k,v in state.items():
            output["physical."+k] = v

        cache[offsets] = output

        return output

    center = evaluate((0,0,0))

    if center is None:
        return result

    result["baseline"] = center

    for offsets in itertools.product(
        (-1,0,1),repeat=3
    ):
        output = evaluate(offsets)

        if output is None:
            continue

        result["scenarios"].append({
            "offsets":dict(zip(keys,offsets)),
            "inputs":{
                k:base[i]+offsets[i]*VARIABLES[k][1]
                for i,k in enumerate(keys)
            },
            "outputs":output,
            "changes":{
                k:output[k]-center[k]
                for k in output.keys() & center.keys()
            },
            "hypothetical":True,
        })

    for i,key in enumerate(keys):
        lo = [0]*3
        hi = [0]*3

        lo[i] = -1
        hi[i] = 1

        a = evaluate(lo)
        b = evaluate(hi)

        if a is None or b is None:
            continue

        step = VARIABLES[key][1]

        for metric in (
            a.keys() & b.keys() & center.keys()
        ):
            result["sensitivities"].append({
                "input":key,
                "output":metric,
                "input_step":step,
                "decrease_effect":a[metric]-center[metric],
                "increase_effect":b[metric]-center[metric],
                "derivative_per_input_unit":
                    (b[metric]-a[metric])/(2*step),
                "curvature":
                    (b[metric]-2*center[metric]+a[metric])
                    /step**2,
            })

    for i,j in itertools.combinations(range(3),2):
        outputs = []

        for a,b in (
            (1,1),(1,-1),(-1,1),(-1,-1)
        ):
            offsets = [0]*3
            offsets[i] = a
            offsets[j] = b

            outputs.append(evaluate(offsets))

        if any(x is None for x in outputs):
            continue

        pp,pm,mp,mm = outputs

        common = (
            pp.keys() & pm.keys()
            & mp.keys() & mm.keys()
        )

        denominator = (
            4*VARIABLES[keys[i]][1]
            *VARIABLES[keys[j]][1]
        )

        for metric in common:
            result["interactions"].append({
                "inputs":[keys[i],keys[j]],
                "output":metric,
                "mixed_derivative":(
                    pp[metric]-pm[metric]
                    -mp[metric]+mm[metric]
                )/denominator,
            })

    biological = [
        k for k in center
        if not k.startswith("physical.")
    ]

    result["status"] = (
        "conditional_model_analysis"
        if biological
        else "physical_analysis_only"
    )

    result["biological_outputs"] = biological
    result["model_evaluations"] = len(cache)

    lines.append(
        f"{len(result['scenarios'])} سناریوی معتبر "
        "فرضی دما، رطوبت و CO2 بررسی شد."
    )

    for row in result["sensitivities"]:
        label = VARIABLES[row["input"]][0]

        lines.append(
            f"تغییر فرضی {label} به اندازه "
            f"{row['input_step']}: "
            f"{row['output']}، "
            f"تغییر {row['increase_effect']:+.4f}."
        )

    if not biological:
        lines.append(
            "خروجی معتبر تبادل گازی شناسایی نشد؛ "
            "نتیجه فقط به محاسبات فیزیکی محدود است."
        )

    lines.append(
        "دمای برگ، نور و سایر ورودی ها در "
        "سناریوها ثابت نگه داشته شده اند."
    )

    lines.append(
        "نتایج شرطی هستند و پیش بینی قطعی "
        "رشد یا توصیه اجرایی محسوب نمی شوند."
    )

    return result

def report_lines(result):
    return list(result.get("findings_fa",[]))

def answer(question,result):
    q = str(question).lower()

    terms = (
        "حساسیت","دی اکسید","دی‌اکسید",
        "فتوسنتز","تبادل گازی","رطوبت",
        "co2","photosynthesis","sensitivity"
    )

    if not any(t in q for t in terms):
        return None

    return chr(10).join(
        report_lines(result)
    ) or None
