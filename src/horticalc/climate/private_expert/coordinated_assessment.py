"""Cooperate across the *existing* climate model results.

There is one numerical engine. This layer ranks, joins and explains its
evidence by physical quantity, time basis and applicability. It does not
replace a failed solver with another model's result or fabricate an input.
"""
from math import isfinite
from .cross_model_reasoning import BASE, DYNAMIC, get
from .model_selection import MODEL_CONTRACTS, NAMES, PROBLEM_MODELS

# Secondary models previously absent from the problem-level registry.
ADDITIONAL = {
    "stomatal_dynamics": (BASE+".stomatal_dynamics", ("physics",), "history"),
    "dynamic_hydraulics": (BASE+".dynamic_hydraulics", ("hydraulics",), "history"),
    "carbon_capacity": (DYNAMIC+".carbon_capacity", ("morphology",), "day"),
    "crop_physiology": (DYNAMIC+".crop_physiology", (), "parameter"),
    "physiological_reasoning": (DYNAMIC+".physiological_reasoning", ("hydraulics","carbon_capacity","mesophyll"), "conditional"),
    "multivariate_sensitivity": (DYNAMIC+".multivariate_sensitivity", ("physiological_reasoning",), "conditional"),
    "sensitivity": (DYNAMIC+".sensitivity", ("dynamic",), "conditional"),
    "joint_decision": ("joint_decision", ("physics","energy","hydraulics","carbon_budget"), "conditional"),
    "causal": ("model_selection.causal", ("physics",), "conditional"),
    "observed_light": ("observed_light_history", ("observed_history",), "history"),
}
LABELS = {
    **NAMES, "stomatal_dynamics":"پویایی روزنه", "dynamic_hydraulics":"پویایی جذب و انتقال آب",
    "carbon_capacity":"ظرفیت تأمین کربن", "crop_physiology":"فیزیولوژی محصول",
    "physiological_reasoning":"استنتاج فیزیولوژیک", "multivariate_sensitivity":"حساسیت چندمتغیره",
    "sensitivity":"حساسیت پویایی گیاه", "joint_decision":"تصمیم چندهدفه",
    "causal":"مقایسه علّی مشروط", "observed_light":"انتگرال نور در بازه‌های ثبت‌شده"
}
MODEL_DOMAINS = {
    "physics": ("temperature","humidity","vpd","condensation"),
    "leaf": ("photosynthesis","transpiration","vpd","co2","stomata"),
    "energy": ("temperature","light","vpd","transpiration","energy"),
    "dynamic": ("trend","root","stomata","carbon","transpiration"),
    "hydraulics": ("root","transpiration","stomata","vpd"),
    "morphology": ("growth","light","carbon"),
    "canopy_light": ("light","photosynthesis","carbon"),
    "canopy_physiology": ("light","photosynthesis","carbon","transpiration"),
    "carbon_budget": ("carbon","growth","photosynthesis"),
    "mesophyll": ("photosynthesis","co2","carbon"),
    "photoprotection": ("light","stress","photosynthesis"),
    "plant_air": ("temperature","humidity","co2","options"),
    "air_mass": ("humidity","co2","ventilation"),
    "air_thermal": ("temperature","energy","ventilation"),
    "observed_history": ("trend","temperature","humidity"),
    "uncertainty": ("uncertainty",),
    "screening": ("photosynthesis","carbon","options"),
    "stomatal_dynamics": ("stomata","transpiration","vpd"),
    "dynamic_hydraulics": ("root","transpiration","trend"),
    "carbon_capacity": ("carbon","growth","light"),
    "crop_physiology": ("growth","calibration"),
    "physiological_reasoning": ("root","carbon","stress","light","vpd"),
    "multivariate_sensitivity": ("uncertainty","options","stress"),
    "sensitivity": ("uncertainty","options","trend"),
    "joint_decision": ("options","stress","root","carbon"),
    "causal": ("options","temperature","humidity","co2"),
    "observed_light": ("light","trend","carbon"),
}
STATUS_OK = {"converged","conditional_estimate","conditional_model",
             "conditional_carbon_shortfall","partial_balance_nonnegative",
             "conditional_comparison","available","ok","partial_solution"}

# Only actual model-specific prerequisites. These are not synthetic values.
PREREQUISITES = {
    "morphology": ["plant_morphology"],
    "stomatal_dynamics": ["stomatal_parameters", "time_series"],
    "dynamic_hydraulics": ["hydraulic_parameters", "time_series"],
    "observed_history": ["same_station_observation_history"],
    "observed_light": ["timestamped_light_observations"],
    "sensitivity": ["sensitivity_config", "converged_dynamic_baseline"],
    "canopy_light": ["canopy_structure", "optical_parameters", "incident_light"],
    "carbon_budget": ["canopy_light", "carbon_flux", "respiration_parameters"],
    "carbon_capacity": ["plant_morphology", "carbon_capacity_inputs"],
    "air_mass": ["greenhouse_air_volume", "ventilation_and_flux_inputs"],
    "air_thermal": ["greenhouse_energy_balance_inputs"],
    "uncertainty": ["measurement_error_bounds_or_model_uncertainty"],
    "causal": ["paired_interventions_with_comparable_evidence"],
}

def number(x):
    return isinstance(x,(int,float)) and not isinstance(x,bool) and isfinite(x)

def mapping(x):
    return x if isinstance(x,dict) else {}

def rows(x):
    return [v for v in x if isinstance(v,dict)] if isinstance(x,list) else []

def option_terms(value):
    # Sensitivity decisions expose counts, while scenario decisions expose
    # named reasons. Preserve both contracts instead of iterating an integer.
    if isinstance(value, (list, tuple)):
        return [str(item) for item in value]
    if isinstance(value, int) and not isinstance(value, bool):
        return [f"{value} هدف"] if value else []
    if isinstance(value, str):
        return [value] if value else []
    return []

def evidence_inventory(report):
    plan=mapping(mapping(report.get("model_selection")).get("execution_plan"))
    registered=mapping(plan.get("models"))
    network=mapping(mapping(report.get("cross_model_reasoning")).get("network"))
    evidence={k:v for k,v in mapping(network.get("evidence")).items()
              if isinstance(v,dict) and number(v.get("value")) and isinstance(v.get("unit"),str)}
    output={}
    for name,(path,dependencies,basis) in {**MODEL_CONTRACTS,**ADDITIONAL}.items():
        value=get(report,path)
        item=mapping(value)
        contract=mapping(registered.get(name))
        status=item.get("status",contract.get("status"))
        if name=="physics" and number(item.get("air_vpd_kpa")): status="available"
        supported=bool(contract.get("eligible")) if name in registered else status in STATUS_OK
        if name=="observed_light": supported=number(item.get("observed_light_integral_mol_m2"))
        if name=="joint_decision": supported=bool(item.get("options") or mapping(item.get("coupled_scenarios")).get("options"))
        if name=="physiological_reasoning": supported=bool(item.get("findings"))
        if name=="multivariate_sensitivity": supported=bool(item.get("ranked_factors") or item.get("effects") or item.get("groups"))
        if name=="causal": supported=bool(item.get("interventions") or item.get("comparisons"))
        if name=="crop_physiology": supported=bool(item.get("knowledge") or item.get("applicability")) or supported
        keys=[]
        for key,row in evidence.items():
            sources=row.get("source_paths") or [row.get("source")]
            if any(isinstance(source,str) and (source==path or source.startswith(path+".")) for source in sources):
                keys.append(key)
        missing=item.get("missing") or contract.get("missing") or []
        if not supported and not missing and (value is None or status is None or
                str(status).startswith(("insufficient", "missing", "configuration_required", "not_applicable"))):
            missing=PREREQUISITES.get(name, [])
        if not supported and name in ("stomatal_dynamics","dynamic_hydraulics") and status=="partial_solution":
            supported=bool(item.get("rows"))
        if supported and status=="partial_solution" and not missing:
            missing=["unresolved_intervals"]
        if supported:
            availability="partial" if missing else "ready"
        elif missing or str(status).startswith(("insufficient","missing","calibration_required","knowledge_available","provenance_required","configuration_required")):
            availability="missing_inputs"
        elif str(status).startswith(("invalid","failed","nonconverg")):
            availability="failed"
        elif value is None:
            availability="not_produced"
        else:
            availability="not_applicable"
        output[name]={"availability":availability,"label_fa":LABELS.get(name,name),"path":path,"time_basis":basis,
                      "domains":list(MODEL_DOMAINS.get(name,())),"dependencies":list(dependencies),
                      "status":status or ("present" if value is not None else "unavailable"),
                      "eligible":supported,"evidence_keys":keys,
                      "missing":missing,
                      "present":value is not None}
    # Direct evidence is still useful if an enclosing coupled model could not
    # converge; do not promote that model's status on account of the evidence.
    associations=[]
    for key,row in evidence.items():
        owners=[name for name,model in output.items() if key in model["evidence_keys"]]
        for i,source in enumerate(owners):
            for target in owners[i+1:]:
                associations.append({"source":source,"target":target,"evidence":key,
                    "time_basis":row.get("time_basis"),"relationship":"shared_provenance",
                    "independent_confirmation":False})
    edges=[{"source":dep,"target":name,"relationship":"declared_dependency",
            "usable":output.get(dep,{}).get("eligible",False) and model["eligible"]}
           for name,model in output.items() for dep in model["dependencies"] if dep in output]
    return output,evidence,edges,associations

def _finding(key,domains,text,evidence,kind,action=None):
    return {"key":key,"domains":list(domains),"text_fa":text,
            "evidence":evidence,"kind":kind,"recommendation_fa":action}

def physical_findings(result,report):
    r=mapping(result.get("reading")); p=mapping(result.get("physics"))
    out=[]
    def add(key,domains,text,values,kind="computed_snapshot",action=None):
        out.append(_finding(key,domains,text,values,kind,action))
    leaf,dew=r.get("leaf_temp_c"),p.get("dewpoint_c")
    if number(leaf) and number(dew):
        diff=leaf-dew
        add("dew_margin",("temperature","humidity","condensation","vpd"),
            f"فاصله دمای برگ تا نقطه شبنم {diff:+.2f} °C است؛ "+("شرایط تشکیل شبنم فراهم است." if diff<=0 else "دمای برگ فعلاً بالاتر از نقطه شبنم است."),
            {"leaf_temp_c":leaf,"dewpoint_c":dew,"margin_c":diff},
            action="قبل از تغییر هم‌زمان گرمایش و رطوبت‌زدایی، حاشیه شبنم برگ را دوباره بررسی کنید.")
    ven=mapping(report.get("ventilation_intelligence"))
    v=ven.get("vapor_pressure_difference")
    if ven.get("available") and number(v):
        add("vapor_exchange",("humidity","ventilation","temperature","vpd"),
            f"اختلاف فشار بخار محاسبه‌شده {v:+.3f} kPa است. تهویه باید با دمای بیرون، CO₂ و تبادل گرما ارزیابی شود، نه بر اساس درصد رطوبت تنها.",
            {"vapor_pressure_difference_kpa":v})
    a,b=r.get("co2_ppm"),r.get("outside_co2_ppm")
    if number(a) and number(b):
        add("co2_gradient",("co2","carbon","ventilation","photosynthesis"),
            f"اختلاف CO₂ داخل و بیرون {a-b:+.0f} ppm است؛ اختلاف غلظت به تنهایی نرخ جذب کربن یا ظرفیت تهویه نیست.",
            {"inside_ppm":a,"outside_ppm":b})
    for row in rows(report.get("temporal_analysis")):
        if number(row.get("delta")) and number(row.get("hours")) and row["hours"]>0:
            metric=row.get("metric","")
            add("trend_"+metric,("trend",metric),
                f"{metric}: تغییر {row['delta']:+.3g} در {row['hours']:.2f} ساعت، از {row.get('count')} مشاهده واقعی.",
                row,"observed_history")
    for row in rows(report.get("numeric_interpretation")):
        if row.get("status") in {"above","below"} and isinstance(row.get("interpretation_fa"),str):
            add("reference_"+str(row.get("metric")),("reference",str(row.get("metric"))),
                row["interpretation_fa"],{k:row.get(k) for k in ("metric","value","unit","minimum","maximum","reference")},"reference_deviation")
    return out

def assess(result,report):
    # Physics belongs to the outer reading result, not the nested expert report.
    models,evidence,edges,associations=evidence_inventory({**report, "physics": result.get("physics")})
    findings=physical_findings(result,report)
    synthesis=mapping(report.get("integrated_physiological_decision"))
    for route in rows(synthesis.get("active_constraints"))+rows(synthesis.get("cross_domain_interactions")):
        recommendation=route.get("recommendation_fa")
        phrase=route.get("mechanism_fa") or route.get("reason_fa") or recommendation
        if not isinstance(phrase,str): continue
        model_names=route.get("preferred_analysis") or []
        domains=list(dict.fromkeys([*(route.get("domains") or []),
                    *(domain for name in model_names for domain in MODEL_DOMAINS.get(name,()))]))
        findings.append(_finding(route.get("key","constraint"),domains,phrase,
                        route.get("evidence") or [],"conditional_model",recommendation))
    # Rank real alternatives from the existing joint decision and sensitivity
    # owners. No averaging of different units or incomparable time bases.
    candidates=[]
    for item in rows(synthesis.get("ranked_management_options")):
        candidates.append({"key":item.get("key"),"basis":"coupled_scenario",
            "positive":item.get("reasons") or [],"negative":item.get("tradeoffs") or [],
            "objectives":item.get("objectives") or {},"conditional":True})
    for item in rows(synthesis.get("sensitivity_ranked_options")):
        candidates.append({"key":item.get("label") or item.get("option"),"basis":"sensitivity",
            "positive":item.get("positive_objectives") or [],"negative":item.get("negative_objectives") or [],
            "objectives":item.get("effects") or {},"conditional":True})
    conflicts=list(dict.fromkeys(x for x in synthesis.get("evidence_conflicts",[]) if isinstance(x,str)))
    available=[k for k,m in models.items() if m["eligible"]]
    missing=[k for k,m in models.items() if not m["eligible"]]
    summary=[f"ارزیابی مشترک: {len(available)} خروجی قابل استفاده از {len(models)} مسیر مدل و تحلیل؛ شواهد مدل‌های دیگر در وضعیت ناقص یا غیرقابل اطلاق باقی می‌مانند."]
    summary.extend(f["text_fa"] for f in findings if f["kind"]!="observed_history")
    for name in missing:
        model=models[name]
        if model["missing"]:
            summary.append(f"{model['label_fa']}: داده یا پارامتر موردنیاز: " + "، ".join(map(str,model["missing"])))
    for option in candidates:
        if option.get("key"):
            positives="، ".join(option_terms(option["positive"])) or "ثبت نشده"
            negatives="، ".join(option_terms(option["negative"])) or "تعارض شناخته‌شده ثبت نشده"
            summary.append(f"گزینه {option['key']} ({option['basis']}): آثار مطلوب {positives}؛ ملاحظات {negatives}.")
    summary.extend("تعارض مدل‌ها: "+x for x in conflicts)
    return {"models":models,"available":available,"unavailable":missing,
            "dependency_edges":edges,"shared_evidence_edges":associations,
            "evidence":evidence,"findings":findings,"options":candidates,"conflicts":conflicts,
            "findings_fa":list(dict.fromkeys(summary)),"automatic_control":False}

def query(assessment,topics):
    assessment=mapping(assessment); topics=set(topics)
    models=mapping(assessment.get("models"))
    requested={m for topic in topics for m in PROBLEM_MODELS.get(topic,())}
    ranked=sorted(models,key=lambda m:(not models[m]["eligible"],
        -(len(topics.intersection(models[m]["domains"]))+int(m in requested)),
        -len(models[m]["evidence_keys"]),m))
    direct=[m for m in ranked if m in requested or topics.intersection(models[m]["domains"])]
    # Follow the real dependency and provenance chains to complementary models.
    connected=set(direct)
    while True:
        before=len(connected)
        for edge in assessment.get("dependency_edges",[])+assessment.get("shared_evidence_edges",[]):
            if edge["source"] in connected or edge["target"] in connected:
                connected.update((edge["source"],edge["target"]))
        if len(connected)==before: break
    chosen=[m for m in ranked if m in connected and models[m]["eligible"]]
    if not topics: chosen=[m for m in ranked if models[m]["eligible"]]
    findings=rows(assessment.get("findings"))
    matching=[f for f in findings if not topics or topics.intersection(f["domains"])]
    lines=[]
    if chosen:
        lines.append("مدل‌های مشارکت‌کننده در این تحلیل: "+"، ".join(models[m]["label_fa"] for m in chosen)+".")
    lines.extend(f["text_fa"] for f in matching)
    lines.extend(f["recommendation_fa"] for f in matching if f.get("recommendation_fa"))
    if "options" in topics or "stress" in topics or not topics:
        lines.extend(assessment.get("findings_fa",[])[1:] if not topics else [
            f"گزینه {o['key']}؛ آثار مثبت {o['positive']}؛ ملاحظات {o['negative']}." for o in rows(assessment.get("options")) if o.get("key")])
    lines.extend("تعارض شواهد: "+x for x in assessment.get("conflicts",[]))
    evidence=mapping(assessment.get("evidence"))
    keys=list(dict.fromkeys(k for m in chosen for k in models[m]["evidence_keys"]))
    return {"participating_models":chosen,"primary_model":chosen[0] if chosen else None,
            "direct_models":direct,"unavailable_relevant_models":[m for m in direct if not models[m]["eligible"]],
            "evidence":[{"key":k,**evidence[k]} for k in keys if k in evidence],
            "findings_fa":list(dict.fromkeys(lines)),"automatic_control":False}
