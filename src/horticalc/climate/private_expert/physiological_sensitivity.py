"""Local physiological sensitivity and
conditional uncertainty propagation."""

from copy import deepcopy
from math import isfinite, sqrt

REFERENCES = [
    "Saltelli et al. (2008), Global Sensitivity Analysis.",
    "JCGM 100:2008, Guide to the Expression of Uncertainty in Measurement.",
]

FACTORS = {
    "air_temp_c":"دمای هوا",
    "rh_percent":"رطوبت نسبی",
    "co2_ppm":"غلظت دی اکسید کربن",
    "ppfd":"نور فتوسنتزی",
    "soil_psi_mpa":"پتانسیل آب محیط ریشه",
    "rootzone_temp_c":"دمای محیط ریشه",
    "rootzone_vwc_percent":"رطوبت حجمی محیط ریشه",
    "gbw":"هدایت لایه مرزی",
    "pressure_kpa":"فشار هوا",
    "absorbed_shortwave_w_m2":"تابش کوتاه موج جذب شده",
    "incident_longwave_w_m2":"تابش بلند موج",
    "heat_transfer_w_m2_k":"انتقال حرارت محسوس",
}

OUTPUTS = {
    "net_carbon_g_plant":"جذب خالص کربن",
    "transpiration_g_plant":"تعرق تجمعی",
    "root_uptake_g_plant":"جذب آب ریشه",
    "storage_change_g_plant":"تغییر ذخیره آب",
    "leaf_temp_c":"دمای برگ",
    "leaf_vpd_kpa":"VPD برگ",
    "assimilation_umol_m2_s":"فتوسنتز خالص",
    "gs_mol_m2_s":"هدایت روزنه ای",
    "leaf_psi_mpa":"پتانسیل آب برگ",
    "stress_memory":"حافظه تنش",
    "damage":"آسیب نوری",
    "growth_g_c":"رشد تجمعی کربن",
    "area_gain_m2":"افزایش سطح برگ",
    "reserve_sugar_g_c":"ذخیره قند",
    "reserve_starch_g_c":"ذخیره نشاسته",
}

def numeric(x):
    return (
        isinstance(x,(int,float))
        and not isinstance(x,bool)
        and isfinite(x)
    )

def metrics(result):
    if result.get("status")!="converged":
        return None

    summary = result.get("summary")
    rows = result.get("rows")

    if not summary or not rows:
        return None

    last = rows[-1]

    out = {
        k:summary[k]
        for k in (
            "net_carbon_g_plant",
            "transpiration_g_plant",
            "root_uptake_g_plant",
            "storage_change_g_plant",
        )
    }

    for k in (
        "leaf_temp_c",
        "leaf_vpd_kpa",
        "assimilation_umol_m2_s",
        "gs_mol_m2_s",
    ):
        out[k] = last[k]

    out["leaf_psi_mpa"] = (
        summary["final_psi_mpa"][2]
    )

    for key in ("stress_memory","damage","growth_g_c","area_gain_m2"):
        if numeric(last.get(key)):
            out[key] = last[key]
    for key in ("sugar_g_c","starch_g_c"):
        if numeric((last.get("reserve") or {}).get(key)):
            out["reserve_"+key] = last["reserve"][key]
    if not all(numeric(v) for v in out.values()):
        return None

    return out

def perturb(data,changes):
    d = deepcopy(data)
    d.pop("sensitivity_config",None)

    for row in d["coupled_dynamic_history"]:
        for key,delta in changes.items():
            if row.get(key) is None:
                raise ValueError("unavailable forcing: "+key)
            row[key] += delta

    return d

def analyze(data,baseline,solver):
    result = {
        "status":"configuration_required",
        "automatic_control":False,
        "references":REFERENCES,
        "sensitivities":[],
        "interactions":[],
        "uncertainty":{},
        "limitations_fa":[],
    }

    config = data.get("sensitivity_config")

    if not isinstance(config,dict):
        return result

    base = metrics(baseline)

    if base is None:
        result["status"] = "baseline_not_converged"
        return result

    steps = config.get("perturbations",{})
    uncertainties = config.get("standard_uncertainties",{})

    if not isinstance(steps,dict):
        result["status"] = "invalid_perturbations"
        return result

    if not isinstance(uncertainties,dict):
        result["status"] = "invalid_uncertainties"
        return result

    history = data.get("coupled_dynamic_history",[])
    params = data.get("coupled_dynamic_parameters",{})

    from math import ceil

    try:
        workload = sum(
            ceil(
                r["duration_s"]/params["max_step_s"]
            )
            for r in history
        )
    except (KeyError,ValueError,TypeError,ZeroDivisionError):
        result["status"] = "invalid_history"
        return result

    if workload>1000:
        result["status"] = "workload_limit"
        return result

    budget = 32
    derivatives = {}
    valid_steps = {}

    def evaluate(changes):
        nonlocal budget

        if budget<=0:
            return None

        budget -= 1

        try:
            scenario = perturb(data,changes)
            return metrics(solver(scenario))
        except (
            ArithmeticError,ValueError,
            TypeError,KeyError,IndexError
        ):
            return None

    for key,h in steps.items():
        if key not in FACTORS:
            continue

        if not numeric(h) or h<=0:
            continue

        if not all(
            numeric(row.get(key))
            for row in history
        ):
            continue

        low = evaluate({key:-h})
        high = evaluate({key:h})

        if low is None or high is None:
            result["limitations_fa"].append(
                FACTORS[key]+
                ": حل دوطرفه معتبر در دسترس نیست."
            )
            continue

        valid_steps[key] = h
        derivatives[key] = {}

        for metric in (m for m in OUTPUTS if m in base and m in low and m in high):
            slope = (
                high[metric]-low[metric]
            )/(2*h)

            curvature = (
                high[metric]-2*base[metric]
                +low[metric]
            )/(h*h)

            derivatives[key][metric] = slope

            result["sensitivities"].append({
                "factor":key,
                "output":metric,
                "baseline":base[metric],
                "perturbation":h,
                "low":low[metric],
                "high":high[metric],
                "derivative":slope,
                "curvature":curvature,
                "effect_for_step":
                    slope*h,
            })

    # Mixed finite differences.
    pairs = config.get("interaction_pairs",[])

    if isinstance(pairs,list):
        for pair in pairs[:5]:
            if not (
                isinstance(pair,(tuple,list))
                and len(pair)==2
                and all(isinstance(k,str) for k in pair)
            ):
                continue

            x,y = pair

            if (
                x==y
                or x not in valid_steps
                or y not in valid_steps
                or budget<4
            ):
                continue

            hx,hy = valid_steps[x],valid_steps[y]

            pp = evaluate({x:hx,y:hy})
            pm = evaluate({x:hx,y:-hy})
            mp = evaluate({x:-hx,y:hy})
            mm = evaluate({x:-hx,y:-hy})

            if any(
                r is None
                for r in (pp,pm,mp,mm)
            ):
                continue

            for metric in (m for m in OUTPUTS if all(m in r for r in (pp,pm,mp,mm))):
                mixed = (
                    pp[metric]-pm[metric]
                    -mp[metric]+mm[metric]
                )/(4*hx*hy)

                result["interactions"].append({
                    "factors":[x,y],
                    "output":metric,
                    "mixed_derivative":mixed,
                    "interaction_for_steps":
                        mixed*hx*hy,
                })

    # First-order uncertainty propagation.
    # Independence must be explicitly declared.
    if config.get("independent_errors") is True:
        for metric in (m for m in OUTPUTS if m in base):
            components = {}
            missing = []

            for key,u in uncertainties.items():
                if (
                    key not in derivatives
                    or metric not in derivatives[key]
                    or not numeric(u)
                    or u<0
                ):
                    missing.append(key)
                    continue

                components[key] = (
                    derivatives[key][metric]*u
                )**2

            if not components:
                continue

            variance = sum(components.values())

            result["uncertainty"][metric] = {
                "baseline":base[metric],
                "combined_standard_uncertainty":
                    sqrt(variance),
                "variance_components":components,
                "missing_components":missing,
                "scope":"supplied_inputs_only",
                "method":"first_order_independent",
            }

    else:
        result["limitations_fa"].append(
            "استقلال خطاها تایید نشده؛ "
            "عدم قطعیت ترکیبی محاسبه نشد."
        )

    result["status"] = (
        "local_sensitivity_available"
        if derivatives else
        "no_valid_perturbations"
    )

    result["evaluations"] = 32-budget

    result["limitations_fa"].extend([
        "حساسیت ها موضعی و وابسته به سناریو هستند.",
        "تغییر هر ورودی در کل تاریخچه اعمال شده است.",
        "رتبه بندی به اندازه تغییر انتخاب شده وابسته است.",
        "عدم قطعیت ساختاری مدل محاسبه نشده است.",
        "همبستگی خطاها در این نسخه مدل نشده است.",
        "حساسیت بالا به معنی اثبات علت محدودیت نیست.",
        "عدم قطعیت استاندارد معادل فاصله اطمینان نیست.",
    ])

    return result

def report_lines(result):
    lines = [
        "تحلیل حساسیت و عدم قطعیت فیزیولوژیک",
        "وضعیت: "+result["status"],
    ]

    for metric in (
        "assimilation_umol_m2_s",
        "transpiration_g_plant",
        "leaf_temp_c",
        "leaf_psi_mpa",
    ):
        rows = [
            r for r in result["sensitivities"]
            if r["output"]==metric
        ]

        rows.sort(
            key=lambda r:abs(r["effect_for_step"]),
            reverse=True
        )

        if not rows:
            continue

        lines.append(
            "حساسیت "+OUTPUTS[metric]+":"
        )

        for r in rows[:3]:
            lines.append(
                FACTORS[r["factor"]]+
                f": تغییر ورودی {r['perturbation']:.4g}"
                f"، اثر موضعی {r['effect_for_step']:+.5g}"
            )

    for r in result["interactions"]:
        if r["output"]!="assimilation_umol_m2_s":
            continue

        x,y = r["factors"]

        lines.append(
            "برهم کنش "+FACTORS[x]+
            " و "+FACTORS[y]+
            f": {r['interaction_for_steps']:+.5g}"
        )

    for metric,u in result["uncertainty"].items():
        lines.append(
            "عدم قطعیت استاندارد "+OUTPUTS[metric]+
            f": {u['combined_standard_uncertainty']:.5g}"
        )

        if u["missing_components"]:
            lines.append(
                "برخی مولفه های عدم قطعیت ناقص هستند."
            )

    lines.extend(result["limitations_fa"])

    return lines

def answer(question,result):
    q = question.lower().translate(
        str.maketrans("يك","یک")
    )

    terms = (
        "حساسیت","عدم قطعیت","خطای حسگر",
        "محدودکننده","محدود کننده",
        "بیشترین تاثیر","بیشترین تأثیر",
        "برهم کنش","برهم‌کنش",
        "sensitivity","uncertainty",
    )

    if not any(t in q for t in terms):
        return None

    return "\n".join(report_lines(result))
