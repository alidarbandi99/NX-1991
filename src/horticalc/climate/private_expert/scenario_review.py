"""Controlled paired replays of the existing coupled solver, advisory only."""
from .coupled_dynamic import _solve_dynamic, es, SIGMA
from .crop_physiology import screening
from .cross_model_reasoning import BASE,DYNAMIC,get

A="assimilation_umol_m2_s"
E="e_mol_m2_s"
T="leaf_temp_c"
LABELS={
    "shade":"کاهش ۲۰٪ نور و تابش کوتاه‌موج",
    "cool":"کاهش یک درجه‌ای دمای هوا با بخار آب ثابت",
    "humidity":"افزایش سه واحد درصد رطوبت نسبی",
    "carbon":"افزایش فرضی ۵۰ ppm دی‌اکسید کربن",
    "root":"بهبود فرضی ۰٫۰۵ مگاپاسکالی پتانسیل آب بستر",
    "combined":"سایه و خنک‌سازی هم‌زمان",
    "exchange":"تغییر هوای پیش‌بینی‌شده با موازنه گلخانه",
    "hold":"ثابت ماندن شرایط",
}
CHAINS={
    "shade":"تابش ← دمای برگ ← تقاضای تبخیری و جذب کربن",
    "cool":"دمای هوا ← انتقال گرمای محسوس ← دمای برگ و تعرق",
    "humidity":"بخار آب ← VPD برگ ← روزنه و مصرف آب",
    "carbon":"CO₂ محیط ← انتشار تا کلروپلاست ← تثبیت کربن",
    "root":"پتانسیل بستر ← پتانسیل برگ ← روزنه و فتوسنتز",
    "combined":"تابش و دمای هوا ← توازن انرژی برگ ← تبادل گاز",
    "exchange":"تبادل جرم و گرما ← هوای گلخانه ← تبادل برگ",
    "hold":"پویایی روزنه و ذخیره آب در شرایط ثابت",
}

def snapshot(d):
    t=d["air_temp_c"]
    light=d.get("ppfd_umol_m2_s")
    if light is None or not 5<=t<=42:
        return None
    return dict(forcing_reference="hypothetical snapshot energy closure",
        start_time_s=0,duration_s=60,air_temp_c=t,rh_percent=d["rh_percent"],
        co2_ppm=d.get("co2_ppm") if d.get("co2_ppm") is not None else 420,
        ppfd=light,pressure_kpa=d.get("air_pressure_kpa") or 101.325,
        gbw=d.get("boundary_conductance_water_mol_m2_s") or 1,
        soil_psi_mpa=-.2,emissivity=d.get("leaf_emissivity") or .96,
        heat_transfer_w_m2_k=15,absorbed_shortwave_w_m2=.22*light,
        incident_longwave_w_m2=SIGMA*(t+273.15)**4)

def variants(f,environment,air):
    yield "hold",f
    if f["ppfd"]>0:
        yield "shade",dict(f,ppfd=f["ppfd"]*.8,absorbed_shortwave_w_m2=f["absorbed_shortwave_w_m2"]*.8)
    if environment!="field":
        rh=f["rh_percent"]*es(f["air_temp_c"])/es(f["air_temp_c"]-1)
        if rh<100:
            cold=dict(f,air_temp_c=f["air_temp_c"]-1,rh_percent=rh)
            yield "cool",cold
            if f["ppfd"]>0:
                yield "combined",dict(cold,ppfd=f["ppfd"]*.8,absorbed_shortwave_w_m2=f["absorbed_shortwave_w_m2"]*.8)
        if f["rh_percent"]<97:
            yield "humidity",dict(f,rh_percent=f["rh_percent"]+3)
        if f["ppfd"]>0:
            yield "carbon",dict(f,co2_ppm=f["co2_ppm"]+50)
        if air:
            yield "exchange",{**f,**{k:air[k] for k in ("air_temp_c","rh_percent","co2_ppm")}}
    if f.get("soil_psi_mpa") is not None and f["soil_psi_mpa"]<=-.05:
        yield "root",dict(f,soil_psi_mpa=f["soil_psi_mpa"]+.05)

def review(d,report):
    dynamic=get(report,DYNAMIC) or {}
    trace=report.get("scientific_trace") or {}
    bank=screening(d)
    environment=d.get("cultivation_environment") or ("field" if bank["crop"].startswith("field_") else "unspecified")
    out=dict(environment=environment,profile=bank,mode="physical_only",scenarios=[],
             conflicts=list(trace.get("conflicts_fa",[])),automatic_control=False,
             missing=[k for k in (T,"ppfd_umol_m2_s","co2_ppm","rootzone_temp_c","fruit_count") if d.get(k) is None],
             joint_blocked=trace.get("joint_recommendation_blocked",True),failed={})
    out["observations"]={k:d.get(k) for k in ("air_temp_c","rh_percent",T,"co2_ppm","ppfd_umol_m2_s","rootzone_temp_c")}
    out["goal"]=d.get("analysis_goal") or "balanced"
    p=bank["params"]
    history=d.get("coupled_dynamic_history")
    if (history and bank["c3_eligible"] and dynamic.get("status") in
            ("missing_parameters","calibration_required","initial_gs_required") and not out["conflicts"]):
        from math import ceil
        step=p["max_step_s"]
        if step>0 and all(0<r["duration_s"]<=step*500 for r in history) and sum(
                ceil(r["duration_s"]/step) for r in history)<=500:
            trial=_solve_dynamic(dict(d,coupled_dynamic_parameters=p))
            out["history_screening_status"]=trial["status"]
            if trial["status"]=="converged":
                dynamic=trial
                d=dict(d,coupled_dynamic_parameters=p)
                out["estimated_history"]=True
    if dynamic.get("status")=="converged":
        prev=dynamic["rows"][-1]
        f=dict(d["coupled_dynamic_history"][-1],start_time_s=prev["time_s"],duration_s=prev["duration_s"])
        if f.get("soil_psi_mpa") is None:
            f["soil_psi_mpa"]=prev.get("soil_psi_mpa")
        p=dict(d["coupled_dynamic_parameters"],initial_gs=prev["gs_mol_m2_s"],
               initial_psi=prev["hydraulic"]["potentials"])
        d=dict(d,_continued_state=prev)
        out["mode"]="estimated_history" if out.get("estimated_history") else "continued_dynamic"
    elif (bank["c3_eligible"] or d.get("photosynthetic_pathway")=="C3") and not d.get("coupled_dynamic_history"):
        f=snapshot(d)
        if not f:
            return out
        out.update(mode="estimated_C3",assumed_forcing=f)
    else:
        return out
    thermal=get(report,BASE+".greenhouse_thermodynamics.solution") or {}
    mass=get(report,BASE+".greenhouse_mass_balance.solution") or {}
    air=None
    loop=get(report,BASE+".plant_air_projection") or {}
    if loop.get("forecast_valid"):
        out["exchange_source"]="plant_air_projection"
        air=loop["final"]
    elif thermal.get("forecast_valid"):
        out["exchange_source"]="thermal_balance"
        air=thermal["final"]
    elif mass.get("forecast_valid"):
        out["exchange_source"]="fixed_temperature_mass_balance"
        air=dict(air_temp_c=d["air_temp_c"],rh_percent=mass["forecast_rh_percent"],co2_ppm=mass["forecast_co2_ppm"])
    out["duration_s"]=f["duration_s"]
    cases={}
    if p.get("max_step_s",0)<=0 or f["duration_s"]>10*p["max_step_s"]:
        out["failed"]["hold"]="invalid_or_excessive_step_count"
        return out
    out["replay_input"]=dict(forcing=f,parameters=p,
        context={k:d[k] for k in ("fruit_count","radiation_basis","rootzone_temp_c","leaf_area_index",
            "initial_starch_g_c","initial_sugar_g_c","_continued_state","mesophyll_parameters",
            "photoprotection_parameters") if d.get(k) is not None})
    for name,forcing in variants(f,environment,air):
        result=_solve_dynamic(dict(d,coupled_dynamic_parameters=p,coupled_dynamic_history=[forcing]))
        if result["status"]!="converged":
            out["failed"][name]=result.get("errors") or result["status"]
            continue
        row=result["rows"][-1]
        cases[name]={k:row[k] for k in (A,E,T,"leaf_vpd_kpa","hydraulic_factor","gs_mol_m2_s","cc_ppm","damage","stress_memory")}
    if "hold" not in cases:
        return out
    base=out["baseline"]=cases["hold"]
    if out["mode"]=="estimated_C3" and d.get(T) is not None:
        out["leaf_residual_c"]=base[T]-d[T]
        if abs(out["leaf_residual_c"])>2:
            out["conflicts"].append("اختلاف برآورد سناریو و دمای ثبت‌شده برگ بیش از دو درجه است.")
    if out["conflicts"]:
        out["joint_blocked"]=True
    for name,row in cases.items():
        delta={k:row[k]-base[k] for k in base}
        # Explicit preference function, not a crop threshold or probability.
        objectives=(delta[A]/max(1,abs(base[A])),-delta[E]/max(.001,base[E]),delta["hydraulic_factor"])
        weights={"balanced":(1,.25,.5),"carbon":(1,0,0),"water":(.25,1,.5),"stress":(.25,.25,2)}
        score=sum(w*v for w,v in zip(weights[out["goal"]],objectives))
        out["scenarios"].append(dict(id=name,label=LABELS[name],chain=CHAINS[name],
            score=score,delta=delta,values=row,objectives=objectives))
    for row in out["scenarios"]:
        row["dominated_by"]=[other["id"] for other in out["scenarios"]
            if other["objectives"]!=row["objectives"] and
            all(a>=b for a,b in zip(other["objectives"],row["objectives"]))]
    out["pareto_front"]=[r["id"] for r in out["scenarios"] if not r["dominated_by"]]
    out["scenarios"].sort(key=lambda s:-s["score"])
    if "combined" in cases:
        if all(k in cases for k in ("shade","cool")):
            out["interaction"]={k:cases["combined"][k]-cases["shade"][k]-cases["cool"][k]+base[k] for k in base}
    gains=[s["id"] for s in out["scenarios"] if s["score"]>1e-6 and s["id"] not in ("exchange","combined")]
    out.update(primary=gains[0] if gains else None,secondary=gains[1:],ranking_basis=dict(zip(("carbon_gain","water_saving","hydraulic_relief"),weights[out["goal"]])))
    return out

TOPICS={"shade":("سایه","تابش","نور","shade"),"cool":("خنک","دما","سرمایش","cool"),
        "humidity":("رطوبت","مه پاش","vpd","تعرق"),"carbon":("co2","دی اکسید","کربن"),
        "root":("ریشه","بستر","آبیاری","هیدرولیک"),"exchange":("تهویه","تبادل هوا")}
QUESTIONS={T:"دمای هم‌زمان برگ چند درجه است؟","ppfd_umol_m2_s":"PPFD روی تاج چند است؟",
           "co2_ppm":"غلظت CO₂ هم‌زمان چند ppm است؟","rootzone_temp_c":"دمای بستر چند درجه است؟",
           "fruit_count":"تعداد میوه روی هر بوته چقدر است؟"}

def explain(out,selected=(),limit=2):
    rows=[r for r in out["scenarios"] if not selected or r["id"] in selected]
    lines=[]
    if not selected and out.get("priority"):
        lines.extend([out["priority"]["finding"],out["priority"]["verify"]])
    if rows:
        mode="با فرض پارامترهای تخمینی" if out["mode"].startswith("estimated") else "با ادامهٔ تاریخچهٔ حل‌شده"
        lines.append(f"مقایسهٔ مشروط در {out['duration_s']:g} ثانیه {mode}، نسبت به ثابت ماندن شرایط")
        for r in rows[:limit]:
            v=r["delta"]
            lines.append(f"{r['label']}؛ {r['chain']}. تغییر جذب خالص {v[A]:+.2f} µmol/m²/s، تعرق {1000*v[E]:+.3f} mmol/m²/s و دمای برگ {v[T]:+.2f} °C.")
        if out.get("interaction") and (not selected or {"cool","shade"}<=set(selected)):
            lines.append(f"اثر هم‌زمان سایه و سرمایش بر جذب، نسبت به جمع دو اثر جداگانه {out['interaction'][A]:+.3f} µmol/m²/s است.")
        if not selected and not out["joint_blocked"] and rows[0]["id"]!="hold":
            lines.append("در این شبیه‌سازی، اولویت بررسی با "+rows[0]["label"]+" است.")
        if out["joint_blocked"]:
            lines.append("برای انتخاب اقدام، ابتدا تعارض یا عدم قطعیت شواهد را بررسی کنید.")
    elif selected:
        lines.append("برای این مقایسه حل عددی معتبر در دسترس نیست.")
    lines.extend(out["conflicts"][:2])
    if out["missing"]:
        lines.append(QUESTIONS[out["missing"][0]])
    return lines

def conversation(text,report,state):
    out=report.get("scenario_review")
    if not out:
        return None
    if any(w in text for w in ("برازش","rmse","کالیبراسیون")) and report.get("dynamic_fit"):
        fit=report["dynamic_fit"]
        lines=[f"وضعیت برازش {fit['status']}، پارامترها خودکار اعمال نشده‌اند."]
        for key,m in (fit.get("holdout") or {}).items():
            lines.append(f"{key} — RMSE {m['rmse']:.4g}، MAE {m['mae']:.4g}، Bias {m['bias']:+.4g}")
        return lines,[]
    selected=[k for k,words in TOPICS.items() if any(w in text for w in words)]
    follow=any(w in text for w in ("چرا","دومی","اولی","بعدی","راهکار دوم","جایگزین","اگر این","همون"))
    if not selected and follow:
        selected=[k for k in state.get("scenario_ids",[]) if k in LABELS]
        if "دوم" in text:
            selected=selected[1:2]
        elif "اولی" in text:
            selected=selected[:1]
    if not selected and not any(w in text for w in ("اولویت","سناریو","محدودکننده","محدود کننده","مقایسه","اگر","جایگزین","what if")):
        return None
    ids=selected or [r["id"] for r in out["scenarios"][:3]]
    lines=explain(out,selected,3)
    if not selected and len(out.get("hypotheses",[]))>1:
        lines.append("عامل دیگر برای بررسی، "+out["hypotheses"][1]["finding"])
    return lines,ids

# Distinguish evidence supporting a constraint from response to an intervention.
# Levels are ordinal evidence classes, not calibrated occurrence probabilities.
def diagnose(d,report,out):
    evidence=(report.get("cross_model_reasoning") or {}).get("evidence",{})
    candidates=[]
    def add(key,level,finding,check,source):
        candidates.append(dict(id=key,level=level,finding=finding,verify=check,source=source))
    t=d.get(T)
    if t is not None and es(t)<=es(d["air_temp_c"])*d["rh_percent"]/100:
        add("condensation",4,"دمای برگ در محدودهٔ تشکیل شبنم است.",
            "ابتدا خیس بودن برگ و اختلاف نقطه شبنم داخل و بیرون را بررسی کنید.","leaf_vpd")
    water=get(report,BASE+".hydraulic_decision.water_deficit_mmol_m2_s")
    if water is not None and water>0:
        add("water",3,f"تقاضای تعرق به اندازهٔ {water:.3g} mmol/m²/s از عرضهٔ مدل بیشتر است.",
            "پیش از تغییر آبیاری، رطوبت بستر و پتانسیل آب برگ را هم‌زمان بررسی کنید.","hydraulic_decision")
    carbon=get(report,DYNAMIC+".canopy_carbon_budget.balance.balance_g_c_m2_day")
    if carbon is not None and carbon<0:
        add("source_sink",3,f"کسری روزانهٔ کربن تاج {abs(carbon):.3g} g C/m² است.",
            "نور تجمعی روز، تعداد میوه و تقاضای رشد را برای همان روز مقایسه کنید.","canopy_carbon_budget")
    crop=get(report,DYNAMIC+".crop_physiology") or {}
    climate=crop.get("documented_climate_profile") or {}
    context=crop.get("documented_crop_context") or {}
    bounds=d.get("reference_limits") or {}
    if d.get("period")=="day" and d.get("ppfd_umol_m2_s")==0:
        add("light",3,"در قرائت روز، شار فوتون صفر است و جذب نوری محدود می‌شود.",
            "زمان ثبت و پوشیده نبودن حسگر را پیش از تغییر نور بررسی کنید.","ppfd_umol_m2_s")
    for key,label,band,check in (
        ("air_temp_c","دمای هوا",climate.get(str(d.get("period"))+"_air_temp_c"),"دمای برگ و روند تهویه را بررسی کنید."),
        ("rh_percent","رطوبت هوا",climate.get("rh_percent"),"VPD برگ و خطر شبنم را هم‌زمان بررسی کنید."),
        ("rootzone_temp_c","دمای بستر",context.get("rootzone_temperature_profiles"),"دمای محل ریشه و رطوبت بستر را کنترل کنید."),
        ("co2_ppm","غلظت CO₂",None,"نور و اتلاف ناشی از تهویه را بررسی کنید.")):
        band=bounds.get(key) or (band if out["environment"]!="field" else None)
        v=d.get(key)
        if not band or v is None or not all(k in band for k in ("min","max")):
            continue
        error=(d.get("sensor_error_bounds") or {}).get(key,0)
        if not band["min"]<=v<=band["max"]:
            certain=v+error<band["min"] or v-error>band["max"]
            add(key,2 if certain else 1,f"{label} با مقدار {v:g} بیرون بازهٔ مرجع {band['min']:g} تا {band['max']:g} است.",
                check if certain else "بازهٔ خطای حسگر با مرجع هم‌پوشانی دارد. قرائت را تکرار کنید.",key)
    if out.get("primary"):
        k=out["primary"]
        add(k,1,"در مقایسهٔ مدل، بیشترین بهبود تک‌عاملی مربوط به "+LABELS[k]+" است.",
            "پاسخ مدل را با اندازه‌گیری هم‌زمان دمای برگ، نور و CO₂ مقابله کنید.", "conditional_replay")
    candidates.sort(key=lambda c:-c["level"])
    out["hypotheses"]=candidates
    out["priority"]=candidates[0] if candidates else None
    out["evidence_keys"]=sorted(evidence)
    out["causality_proven"]=False
    if candidates and candidates[0]["id"]=="condensation":
        out["joint_blocked"]=True
    return out

# Only bounded numeric overrides survive across turns. The original report
# and sensor data are immutable, and no free-form expression is evaluated.
QUESTION_FIELDS={
    "rootzone_temp_c":("دمای ریشه|دمای بستر|root temperature",-20,65,"دمای بستر","°C"),
    "leaf_temp_c":("دمای برگ|leaf temperature",-40,70,"دمای برگ","°C"),
    "air_temp_c":("دمای هوا|دمای گلخانه|دما|air temperature|temperature",-40,70,"دمای هوا","°C"),
    "rh_percent":("رطوبت نسبی|رطوبت هوا|رطوبت|rh|humidity",0,100,"رطوبت نسبی","٪"),
    "ppfd_umol_m2_s":("نور|ppfd",0,10000,"PPFD","µmol/m²/s"),
    "co2_ppm":("دی اکسید کربن|co2|co₂",0,10000,"CO₂","ppm"),
}

def numeric_question(text,report,state):
    import re
    from ..climate_monitor import climate_reading
    from math import isfinite
    out=report.get("scenario_review") or {}
    original=out.get("observations")
    if not original:
        return None
    text=text.translate(str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩٫−","01234567890123456789.-"))
    previous=state.get("conditions",{})
    if not isinstance(previous,dict):
        previous={}
    previous={k:v for k,v in previous.items() if k in QUESTION_FIELDS and
        type(v) in (int,float) and QUESTION_FIELDS[k][1]<=v<=QUESTION_FIELDS[k][2] and isfinite(v)}
    if any(w in text for w in ("شرایط اولیه","بازنشانی سناریو","reset scenario")):
        previous={}
        state["conditions"]={}
    def response(line,**details):
        return dict(answer_fa=line,intent="numeric_scenario",evidence_source="scenario_review",
                    automatic_execution=False,actuator_commands=[],**details)
    changes={}
    occupied=[]
    for key,(terms,low,high,label,unit) in QUESTION_FIELDS.items():
        pattern=r"(?<!\w)(?:"+terms+r")(?![a-z])\s*(?:(?:رو|را|از|روی|برابر|به|تا|بشه|شود|بذار|at|to|is|=|:)\s*){0,3}([+-]?\d+(?:\.\d+)?)"
        for match in re.finditer(pattern,text):
            if any(a<=match.start()<b for a,b in occupied):
                continue
            occupied.append(match.span())
            value=float(match.group(1))
            tail=text[match.end():].lstrip()
            if key=="ppfd_umol_m2_s" and re.match("لوکس|lux",tail):
                return response("برای تبدیل لوکس به PPFD، طیف نور را مشخص کنید یا PPFD را بنویسید.")
            interval=re.match(r"(?:درجه|درصد|٪|%|ppm|°c)?\s*(?:به|تا|to)\s*([+-]?\d+(?:\.\d+)?)",tail)
            direction=re.match(r"(?:درجه|درصد|٪|%|ppm|°c)?\s*(کمتر|بیشتر|زیاد|کم|بالا|پایین|کاهش|افزایش)",tail)
            if interval:
                value=float(interval.group(1))
            elif direction:
                base=previous.get(key,original.get(key))
                if base is None:
                    return response(f"مقدار اولیهٔ {label} چند {unit} است؟")
                if key!="rh_percent" and any(w in direction.group() for w in ("درصد","٪","%")):
                    value*=base/100
                value=base+(-value if direction[1] in ("کمتر","کم","پایین","کاهش") else value)
            if key in changes or not low<=value<=high:
                return response(f"برای {label} یک مقدار بین {low:g} و {high:g} {unit} وارد کنید.")
            changes[key]=value
    if not changes and not (previous and any(w in text for w in ("همین","قبلی","چرا","چقدر","تعرق","فتوسنتز","vpd"))):
        return None
    values={**previous,**changes}
    state["conditions"]=values
    scenario={**original,**values}
    def physics(s):
        return climate_reading(s["air_temp_c"],s["rh_percent"],s.get(T))
    current,before=physics(scenario),physics(original)
    lines=["سناریوی فرضی با "+"، ".join(f"{QUESTION_FIELDS[k][3]} {v:g} {QUESTION_FIELDS[k][4]}" for k,v in values.items())]
    lines.append(f"VPD هوا از {before['air_vpd_kpa']:.3f} به {current['air_vpd_kpa']:.3f} kPa می‌رسد.")
    if current["leaf_vpd_kpa"] is not None:
        lines.append(f"با فرض دمای برگ {scenario[T]:g} درجه، VPD برگ {current['leaf_vpd_kpa']:.3f} kPa است.")
    if current["leaf_condensation_possible"]:
        lines.append("در این دمای برگ احتمال میعان وجود دارد. دمای سطح و رطوبت را هم‌زمان بررسی کنید.")
    result=dict(conditions=values,air_vpd_kpa=current["air_vpd_kpa"],leaf_vpd_kpa=current["leaf_vpd_kpa"],
                condensation=current["leaf_condensation_possible"],mode=out["mode"])
    replay=out.get("replay_input")
    route=state.get("_active_model_route") or report.get("model_selection",{}).get("selected")
    if report.get("model_selection",{}).get("execution_plan",{}).get("blocked_by_conflicts"):
        route="physics"
    elif T in values and out.get("leaf_inputs"):
        route="leaf"
    elif route not in ("energy","leaf","dynamic","screening","physics"):
        route="energy" if out.get("energy_inputs") and T not in values else "dynamic" if replay else "physics"
    if route=="energy" and out.get("energy_inputs") and T not in values and not result["condensation"]:
        from .coupled_energy import solve_energy
        parameters=dict(out["energy_inputs"])
        if "rootzone_temp_c" in values:
            lines.append("اثر دمای ریشه در این حل ایستای برگ برآورد نمی‌شود.")
        if "ppfd_umol_m2_s" in values:
            old=parameters["ppfd_umol_m2_s"]
            if not old:
                lines.append("برای تغییر نور از صفر، تابش جذب‌شده متناظر لازم است.")
                return response("\n".join(lines),numeric_scenario=result)
            parameters["absorbed_shortwave_w_m2"]*=values["ppfd_umol_m2_s"]/old
            lines.append("تابش جذب‌شده متناسب با PPFD فرض شد.")
        parameters.update({k:v for k,v in values.items() if k in parameters})
        solved=solve_energy(parameters)
        result.update(mode="energy",solver_status=solved["status"])
        if solved["status"]=="converged":
            base=get(report,BASE+".coupled_energy.solution")
            change=solved["physiology"][A]-base["physiology"][A]
            result["delta"]={T:solved[T]-base[T],A:change,E:(solved["physiology"]["transpiration_mmol_m2_s"]-base["physiology"]["transpiration_mmol_m2_s"])/1000}
            lines.append(f"با حل مجدد انرژی، دمای برگ {solved[T]:.2f} °C و تغییر جذب خالص {change:+.3g} µmol/m²/s است.")
        else:
            lines.append("در فرض جدید توازن معتبر برگ به دست نیامد.")
    elif route=="leaf" and out.get("leaf_inputs") and not result["condensation"]:
        from .coupled_physiology import solve
        parameters = dict(out["leaf_inputs"])
        if T in values and values[T] != original.get(T):
            # Leaf-temperature-specific kinetic coefficients cannot be reused
            # at another temperature without a documented temperature bank.
            from .coupled_energy import temperature_parameters
            temperature_bank = parameters.get("temperature_parameter_bank") or (out.get("energy_inputs") or {}).get("temperature_parameter_bank")
            adjusted = temperature_parameters(dict(parameters,temperature_parameter_bank=temperature_bank), values[T]) if temperature_bank else None
            if adjusted is None:
                lines.append("برای محاسبه فتوسنتز در دمای جدید برگ، پارامترهای وابسته به دما لازم است.")
                return response("\n".join(lines),numeric_scenario=result)
            parameters = adjusted
        parameters.update({k:v for k,v in values.items() if k in parameters})
        solved = solve(parameters)
        result.update(mode="measured_temperature_leaf",solver_status=solved["status"])
        base = get(report,BASE+".coupled_solution") or {}
        if solved["status"]=="converged" and base.get("status")=="converged":
            result["delta"] = {A:solved[A]-base[A],E:(solved["transpiration_mmol_m2_s"]-base["transpiration_mmol_m2_s"])/1000}
            lines.append(f"با حل مجدد تبادل گاز، تغییر جذب خالص {result['delta'][A]:+.3g} µmol/m²/s و تغییر تعرق {1000*result['delta'][E]:+.3g} mmol/m²/s است.")
        else:
            lines.append("حل معتبر تبادل گاز برای این فرض در دسترس نیست.")
    elif route=="physics" and out.get("conflicts"):
        lines.extend(out["conflicts"][:2])
    elif route in ("dynamic","screening") and replay and out.get("baseline") and T not in values and not result["condensation"]:
        f=dict(replay["forcing"])
        context=dict(replay["context"])
        if "rootzone_temp_c" in values:
            context["rootzone_temp_c"]=values["rootzone_temp_c"]
            f["rootzone_temp_c"]=values["rootzone_temp_c"]
        for key in ("air_temp_c","rh_percent","co2_ppm"):
            if key in values:
                f[key]=values[key]
        if "ppfd_umol_m2_s" in values:
            light=values["ppfd_umol_m2_s"]
            if not f["ppfd"] and light:
                lines.append("برای شروع نور از صفر، تابش کوتاه‌موج جذب‌شده متناظر لازم است.")
                return response("\n".join(lines),numeric_scenario=result)
            if f["ppfd"]:
                f["absorbed_shortwave_w_m2"] *= light/f["ppfd"]
            f["ppfd"]=light
            lines.append("تابش کوتاه‌موج متناسب با تغییر نور فرض شده است.")
        r=_solve_dynamic(dict(context,coupled_dynamic_parameters=replay["parameters"],coupled_dynamic_history=[f]))
        result["solver_status"]=r["status"]
        if r["status"]=="converged":
            row=r["rows"][-1]
            result["delta"]={k:row[k]-out["baseline"][k] for k in (A,E,T,"leaf_vpd_kpa")}
            change=result["delta"]
            mode="ضرایب تخمینی" if out["mode"].startswith("estimated") else "آخرین گام تاریخچه"
            lines.append(f"برآورد نسبت به ادامهٔ شرایط مبنا با {mode} در {f['duration_s']:g} ثانیه، تغییر فتوسنتز خالص {change[A]:+.2f} µmol/m²/s، تعرق {1000*change[E]:+.3f} mmol/m²/s و دمای برگ {change[T]:+.2f} °C است.")
            lines.append(f"در حل توازن انرژی، دمای برگ {row[T]:.2f} °C و VPD آن {row['leaf_vpd_kpa']:.3f} kPa می‌شود.")
            if out["mode"]=="estimated_C3" and scenario.get("co2_ppm") is None:
                lines.append(f"CO₂ فرضی مدل {f['co2_ppm']:g} ppm است.")
        else:
            lines.append("حل‌گر برگ در این شرایط به جواب معتبر نرسید. فقط محاسبهٔ فیزیکی قابل گزارش است.")
    elif current["leaf_vpd_kpa"] is None:
        lines.append(QUESTIONS[T])
    return response("\n".join(lines),numeric_scenario=result)

