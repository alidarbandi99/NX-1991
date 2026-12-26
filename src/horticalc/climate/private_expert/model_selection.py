"""Private evidence routing. A screening replay never outranks a scoped solve."""
from .cross_model_reasoning import get, BASE, DYNAMIC, numeric
from .scenario_review import A, T, QUESTIONS

NAMES = {
    "physics": "فیزیک هوا و نقطه شبنم",
    "dynamic": "پویایی روزنه، آب و کربن از تاریخچه",
    "energy": "توازن انرژی و تبادل گاز برگ",
    "leaf": "تبادل گاز در دمای اندازه‌گیری‌شده برگ",
    "screening": "غربالگری تخمینی C3",
    "hydraulics": "هیدرولیک و هدایت روزنه",
    "morphology": "ریخت‌شناسی و سطح برگ",
    "canopy_light": "توزیع نور تاج گیاه",
    "canopy_physiology": "فیزیولوژی لایه‌های تاج",
    "carbon_budget": "بودجه روزانه کربن",
    "mesophyll": "انتشار کربن در مزوفیل",
    "photoprotection": "حفاظت نوری و بازیابی",
    "plant_air": "بازخورد گیاه و هوای گلخانه",
    "air_mass": "موازنه جرم هوا",
    "air_thermal": "تراز حرارتی گلخانه",
    "observed_history": "تاریخچه مشاهدات",
    "uncertainty": "انتشار عدم قطعیت",

}



# Model contracts: output path, upstream model(s), time basis. The registry
# discovers available outputs of the existing private pipeline, not new solvers.
MODEL_CONTRACTS = {
    "physics": ("physics", (), "snapshot"),
    "leaf": (BASE+".coupled_solution", ("physics",), "snapshot"),
    "energy": (BASE+".coupled_energy.solution", ("physics",), "snapshot"),
    "dynamic": (DYNAMIC, ("physics",), "history"),
    "morphology": (DYNAMIC+".plant_morphology", (), "structure"),
    "canopy_light": (DYNAMIC+".canopy_light_layers", ("morphology",), "snapshot"),
    "carbon_budget": (DYNAMIC+".canopy_carbon_budget", ("canopy_light",), "day"),
    "mesophyll": (DYNAMIC+".mesophyll", (), "parameter"),
    "photoprotection": (DYNAMIC+".photoprotection", (), "parameter"),
    "plant_air": (BASE+".plant_air_projection", ("dynamic",), "forecast"),
    "hydraulics": (BASE+".hydraulic_stomatal_coupling", ("physics",), "snapshot"),
    "canopy_physiology": (BASE+".canopy_physiology.solution", ("physics",), "snapshot"),
    "air_mass": (BASE+".greenhouse_mass_balance.solution", (), "forecast"),
    "air_thermal": (BASE+".greenhouse_thermodynamics.solution", (), "forecast"),
    "observed_history": ("temporal_analysis", (), "history"),
    "uncertainty": ("physiology_uncertainty", (), "conditional"),
    "screening": ("scenario_review.baseline", ("physics",), "conditional"),
}

def plan(report, eligible):
    from graphlib import TopologicalSorter
    order = list(TopologicalSorter({k:v[1] for k,v in MODEL_CONTRACTS.items()}).static_order())
    discovered = {}
    for key in order:
        path, dependencies, basis = MODEL_CONTRACTS[key]
        item = get(report,path)
        status = item.get("status") if isinstance(item,dict) else None
        available = False
        if key in eligible:
            available = eligible[key]
        elif key in ("plant_air","air_mass","air_thermal"):
            available = isinstance(item,dict) and item.get("forecast_valid") is True
        elif key == "morphology":
            available = isinstance(item,dict) and numeric(item.get("lai"))
        elif key == "canopy_light":
            available = isinstance(item,dict) and bool(item.get("model_result"))
        elif key == "carbon_budget":
            available = isinstance(item,dict) and bool(item.get("balance"))
        elif key == "mesophyll":
            available = isinstance(item,dict) and (status=="conditional_model" or bool(item.get("observed_transport_estimate")) or bool(item.get("variable_j_estimate")))
        elif key == "photoprotection":
            available = isinstance(item,dict) and status not in (None,"knowledge_available","provenance_required","insufficient_data") and not str(status).startswith(("invalid","missing"))
        elif key == "hydraulics":
            available = isinstance(item,dict) and bool(item.get("computed"))
        elif key == "canopy_physiology":
            available = status=="converged"
        elif key == "observed_history":
            available = isinstance(item,list) and bool(item)
        elif key == "uncertainty":
            available = isinstance(item,dict) and bool((item.get("measurement_intervals") or {}).get("intervals") or (item.get("nonlinear_sensitivity") or {}).get("ranges"))
        discovered[key] = dict(path=path,status=status,time_basis=basis,
            eligible=available,dependencies=list(dependencies),
            unavailable_dependencies=[d for d in dependencies if not discovered[d]["eligible"]])
    return {"dependency_order":order,"models":discovered,
            "available":[k for k,e in discovered.items() if e["eligible"]],
            "deferred":[k for k,e in discovered.items() if not e["eligible"]],
            "fallback_chain":[k for k in ("dynamic","energy","leaf","screening","physics") if eligible[k]]}

def reconcile(leaf,energy,measured,eligible,data):
    # A modeled leaf solve and a measured-temperature solve are alternative
    # hypotheses for the same instant, not interchangeable observations.
    result = {"status":"not_comparable","comparisons":[]}
    if not (eligible["leaf"] and eligible["energy"] and numeric(measured)):
        return result
    e = energy.get("physiology") or {}
    for key,unit in ((A,"umol CO2/m2 leaf/s"),("transpiration_mmol_m2_s","mmol H2O/m2 leaf/s")):
        x,y = leaf.get(key),e.get(key)
        if numeric(x) and numeric(y):
            result["comparisons"].append(dict(metric=key,unit=unit,measured_temperature_model=x,
                     energy_temperature_model=y,delta=y-x))
    result.update(status="conditional_alternatives",measured_leaf_temp_c=measured,
                  predicted_leaf_temp_c=energy.get(T),
                  temperature_error_bound=(data.get("sensor_error_bounds") or {}).get(T))
    return result


def select(data, report):
    review = report["scenario_review"]
    profile = review["profile"]
    trace = report["scientific_trace"]
    energy = get(report, BASE+".coupled_energy.solution") or {}
    leaf = get(report, BASE+".coupled_solution") or {}
    history = get(report, DYNAMIC) or {}
    calibrated = history.get("crop_physiology") or {}
    reasons = list(review["conflicts"])
    if (report.get("physiology_input_audit") or {}).get("conflicts"):
        reasons.append("ورودی‌های صریح با مقادیر مشتق‌شده سازگار نیستند.")
    field = review["environment"] == "field"
    crop = profile["crop"].removeprefix("field_")
    c4 = crop in {"maize","millet","sweetcorn","sorghum","sugarcane","corn"}
    if c4 and data.get("photosynthetic_pathway") == "C3":
        reasons.append("مسیر C3 با محصول ثبت‌شده سازگار نیست.")
    # A history end point and a current observation need not describe the same
    # instant. Never splice the last forcing into a measured snapshot.
    measured = data.get(T)
    if energy.get("status") == "converged" and numeric(measured):
        error = (data.get("sensor_error_bounds") or {}).get(T)
        if numeric(error) and abs(energy[T]-measured) > error:
            reasons.append("دمای حل‌شده بیرون دامنه خطای حسگر برگ است. هم‌زمانی سنجش و تابش را کنترل کنید.")
    hazard = any(h["id"] == "condensation" for h in review["hypotheses"])
    eligible = {
        "dynamic": history.get("status") == "converged" and bool(history.get("rows")),
        "energy": energy.get("status") == "converged" and
                  (energy.get("numerical_validation") or {}).get("valid") is True,
        "leaf": leaf.get("status") == "converged" and numeric(measured),
        "screening": review["mode"].startswith("estimated") and bool(review.get("baseline")),
        "physics": True,
    }
    blocked = bool(reasons or hazard or c4)
    if blocked:
        selected = "physics"
    else:
        selected = next(k for k, ok in eligible.items() if ok)
    # Use the same humidity and temperature hypotheses in both physical and
    # energy comparisons. A sign reversal is a sensitivity, not a sensor error.
    coupled = get(report, "joint_decision.coupled_scenarios") or {}
    comparisons = []
    for row in coupled.get("options", []):
        if not row.get("numerical_validation") or not eligible["energy"]:
            continue
        if field and row["key"] in ("warming","cooling","exchange","drying","warming_drying","cooling_drying"):
            continue
        comparisons.append(dict(key=row["key"], carbon_delta=row[A]-energy["physiology"][A],
            leaf_delta_c=row[T]-energy[T],vpd_kpa=row["leaf_vpd_kpa"],
            water_delta_mmol=row["transpiration_mmol_m2_s"]-energy["physiology"]["transpiration_mmol_m2_s"]))
    candidates = [h for h in review["hypotheses"] if h["source"] != "conditional_replay"]
    if reasons:
        candidates = [h for h in candidates if h["source"] not in ("hydraulic_decision", "canopy_carbon_budget")]
    if candidates:
        candidates = [h for h in candidates if h["level"] == candidates[0]["level"]]
    fruit = profile["stage"] in ("fruiting","باردهی","زایشی","harvest","برداشت") or bool(data.get("fruit_count"))
    if not field and profile["crop"].startswith("field_"):
        reasons.append("محصول فضای باز با محیط گلخانه ثبت شده است.")
        selected = "physics"
    gaps = [k for k in review["missing"] if k != "fruit_count" or fruit]
    if data.get("period") == "night" and not data.get("ppfd_umol_m2_s"):
        gaps = [k for k in gaps if k != "co2_ppm"]
    if fruit and "fruit_count" in gaps and get(report,DYNAMIC+".canopy_carbon_budget.balance"):
        gaps.insert(0,gaps.pop(gaps.index("fruit_count")))
    question = QUESTIONS[gaps[0]] if gaps else None
    if not data.get("crop"):
        question = "محصول و نوع محیط کشت چیست؟"
    elif not data.get("growth_stage") and not hazard:
        question = "گیاه در کدام مرحله رشد است؟"
    if reasons:
        question = "آیا مقادیر ناسازگار از یک زمان، نقطه و مبنای اندازه‌گیری هستند؟"
    if hazard:
        question = "روی سردترین برگ‌ها قطره آب دیده می‌شود؟"
    review["joint_blocked"] |= bool(reasons or hazard or c4 or len(candidates)>1)
    review["conflicts"] = list(dict.fromkeys(reasons))
    if review["joint_blocked"]:
        report["report_review"]["joint_recommendation_blocked"] = True
        trace["joint_recommendation_blocked"] = True
    if reasons:
        review["priority"] = candidates[0] if candidates else None
    if selected in ("energy","leaf","physics") and not candidates:
        review["priority"] = None
    if eligible["energy"]:
        from .coupled_energy import FIELDS
        from .coupled_physiology import BASE_FIELDS, HYD_FIELDS
        keys = (*FIELDS,*BASE_FIELDS,*HYD_FIELDS,"temperature_parameter_bank","energy_area_basis",
                "photosynthetic_pathway","parameter_reference","mesophyll_parameters")
        review["energy_inputs"] = {k:data[k] for k in keys if k in data}
    if eligible["leaf"]:
        from .coupled_physiology import BASE_FIELDS, HYD_FIELDS
        keys = (*BASE_FIELDS,*HYD_FIELDS,"photosynthetic_pathway","parameter_reference","mesophyll_parameters","tpu_at_leaf_temp_umol_m2_s","temperature_parameter_bank")
        review["leaf_inputs"] = {k:data[k] for k in keys if k in data}
    lines = ["مدل منتخب برای تفسیر این قرائت، "+NAMES[selected]+" است."]
    if len(candidates)>1:
        lines.append("چند محدودیت شواهد هم‌سطح دارند؛ تعیین علت یگانه ممکن نیست.")
    elif not candidates:
        lines.append("عامل محدودکننده با این شواهد مشخص نیست. پاسخ به تغییر فرضی، علت را اثبات نمی‌کند.")
    if selected == "energy" and comparisons:
        for item in comparisons:
            label = next((o["title_fa"] for o in report["alternatives"] if o["key"]==item["key"]),item["key"])
            lines.append(f"{label} با حل دوباره برگ، تغییر جذب {item['carbon_delta']:+.3g} µmol/m²/s و تغییر تعرق {item['water_delta_mmol']:+.3g} mmol/m²/s.")
    trials = get(report, BASE+".plant_air_projection.exchange_trials") or []
    for trial in trials:
        if "delta" in trial:
            delta = trial["delta"]
            lines.append(f"با تغییر فرضی جریان تهویه {trial['relative_flow']-1:+.0%} طی {trial['duration_s']:g} ثانیه و بازخورد گیاه و هوا، تغییر دمای برگ {delta[T]:+.3g} °C، جذب کل {delta['net_co2_mol']:+.3g} mol CO₂ و تعرق کل {delta['transpiration_kg']:+.3g} kg است.")
    lines.extend(review["conflicts"])
    if question:
        lines.append(question)
    execution = plan(report,eligible)
    reconciliation = reconcile(leaf,energy,measured,eligible,data)
    execution["preexecution"] = get(report, BASE+".preexecution") or {}
    execution["primary"] = selected
    execution["combined_evidence"] = [k for k in execution["available"] if k != selected]
    execution["blocked_by_conflicts"] = bool(reasons or hazard or c4)
    return dict(selected=selected, eligible=eligible, execution_plan=execution,
        reconciliation=reconciliation, scope=review["environment"],
        cultivar=data.get("cultivar"), stage=profile["stage"], crop=crop,
        calibration=calibrated.get("status"), co_limitations=candidates,
        energy_comparisons=comparisons, question_fa=question, lines_fa=lines,
        blocked=review["joint_blocked"], automatic_control=False,field_validated=False)

# Problem-specific retrieval and model combination. This complements the
# numerical scenario route: no unsafe promotion of screening or historical
# endpoints into a current observation.
PROBLEM_MODELS = {
    "water": ("dynamic","hydraulics","energy","leaf","physics"),
    "carbon": ("dynamic","carbon_budget","canopy_physiology","mesophyll","energy","leaf","screening"),
    "canopy": ("canopy_light","canopy_physiology","morphology","dynamic","carbon_budget"),
    "energy": ("energy","leaf","dynamic","air_thermal","physics"),
    "stress": ("dynamic","photoprotection","hydraulics","physics"),
    "projection": ("plant_air","air_thermal","air_mass","observed_history","dynamic"),
    "trend": ("observed_history","dynamic"),
    "uncertainty": ("uncertainty","energy","dynamic"),
    "options": ("energy","dynamic","plant_air","screening","physics"),
    "calibration": ("dynamic","mesophyll","energy","leaf"),
    "temperature": ("energy","physics","observed_history"),
    "humidity": ("physics","energy","air_mass","observed_history"),
    "root": ("dynamic","hydraulics","physics"),
    "condensation": ("physics","energy"),
    "light": ("canopy_light","canopy_physiology","dynamic","screening"),
    "vpd": ("physics","energy","dynamic","hydraulics"),
}

def select_problem(report, topics):
    selection=report.get("model_selection") or {}
    execution=selection.get("execution_plan") or {}
    models=execution.get("models") or {}
    topics=list(dict.fromkeys(t for t in topics if t in PROBLEM_MODELS))
    requested=list(dict.fromkeys(k for t in topics for k in PROBLEM_MODELS[t]))
    if not requested:
        requested=[selection.get("selected","physics")]
    available=[k for k in requested if (models.get(k) or {}).get("eligible")]
    # Rank by coverage count, then preferred order for the actual problem.
    available.sort(key=lambda k:(-sum(k in PROBLEM_MODELS[t] for t in topics),requested.index(k)))
    conflict=bool(execution.get("blocked_by_conflicts"))
    primary="physics" if conflict else next(iter(available),selection.get("selected","physics"))
    return dict(primary=primary,selected_models=available,missing_models=[k for k in requested if k not in available],
                topics=topics,conflicts_block_recommendation=conflict,
                time_bases={k:models[k]["time_basis"] for k in available if k in models},
                safety_fallback=conflict,automatic_control=False)


# Execution-time contracts are independent of post-execution evidence ranking.
def execution_request(data, topics=()):
    from .coupled_energy import FIELDS as energy_fields
    from .coupled_physiology import BASE_FIELDS
    from .greenhouse_thermodynamics import FIELDS as thermal_fields
    from .greenhouse_mass_balance import FIELDS as mass_fields
    from .coupled_dynamic import PARAMETERS
    from .crop_physiology import crop_id, applicability
    scope = applicability(data)
    crop = crop_id(data.get("crop"))
    c4 = crop.removeprefix("field_") in {"maize","millet","sweetcorn","sorghum","sugarcane","corn"}
    field = data.get("cultivation_environment") == "field" or crop.startswith("field_")
    c3 = data.get("photosynthetic_pathway") == "C3" and not c4
    params = data.get("coupled_dynamic_parameters") or {}
    history = data.get("coupled_dynamic_history") or []
    def missing(fields, values=data):
        return [k for k in fields if not numeric(values.get(k))]
    leaf_missing = missing(BASE_FIELDS)
    energy_missing = missing(energy_fields)
    if not data.get("temperature_parameter_bank"):
        energy_missing.append("temperature_parameter_bank")
    if data.get("energy_area_basis") != "one_sided_leaf":
        energy_missing.append("energy_area_basis")
    dynamic_missing = missing(PARAMETERS,params)
    if not history:
        dynamic_missing.append("coupled_dynamic_history")
    if not params.get("parameter_reference"):
        dynamic_missing.append("parameter_reference")
    # Greenhouse fluxes may be supplied by a canopy or dynamic execution.
    derived = {"crop_net_co2_uptake_mol_s","crop_transpiration_kg_h"}
    mass_missing = [k for k in missing(mass_fields) if k not in derived]
    thermal_missing = [k for k in missing(thermal_fields) if k not in derived]
    nodes = {
        "leaf": ((),leaf_missing,c3 and bool(data.get("parameter_reference"))),
        "energy": ((),energy_missing,c3),
        "dynamic": ((),dynamic_missing,not c4 and data.get("photosynthetic_pathway") in (None,"C3")),
        "canopy": ((),[],not (c4 and data.get("photosynthetic_pathway")=="C3") and bool(data.get("canopy_profile_reference") or data.get("leaf_area_index"))),
        "stomatal": ((),[],True),
        "hydraulic": ((),[],True),
        "mass": (("canopy","dynamic"),mass_missing,not field),
        "thermal": (("canopy","dynamic"),thermal_missing,not field),
        "feedback": (("dynamic","thermal"),[],not field and bool(data.get("represented_plants"))),
    }
    # Keep alternative same-time hypotheses (measured and energy-predicted leaf)
    # distinct. Historical trajectories are not substitute current observations.
    preferred = [k for t in topics for k in PROBLEM_MODELS.get(t,())]
    aliases = {"canopy_physiology":"canopy","air_mass":"mass","air_thermal":"thermal","plant_air":"feedback","hydraulics":"hydraulic"}
    preferred = [aliases.get(k,k) for k in preferred]
    goal = data.get("analysis_goal")
    goal_order = {"water":["dynamic","hydraulic","energy"],"carbon":["canopy","dynamic","leaf","energy"],
                  "balanced":["energy","leaf","dynamic","canopy"]}.get(goal,["energy","leaf","dynamic","canopy"])
    requested = list(dict.fromkeys([*preferred,*(scope["preferred_models"] if goal=="balanced" else ()),*goal_order,*scope["preferred_models"],*nodes]))
    return {"requested":[k for k in requested if k in nodes],
            "nodes":{k:{"dependencies":list(v[0]),"missing":v[1],"applicable":bool(v[2])} for k,v in nodes.items()},
            "crop":crop,"cultivar":data.get("cultivar"),"stage":data.get("growth_stage"),"field":field,
            "knowledge_scope":scope,
            "automatic_control":False}

def execute_request(request, handlers, deferred):
    """Dependency-directed execution; missing numerical inputs do not erase
    independently available knowledge or measured-temperature alternatives."""
    values,trace,visiting = {},[],set()
    def activate(name):
        if name in values:
            return values[name]
        if name in visiting:
            raise ValueError("cyclic climate execution dependency")
        visiting.add(name)
        node = request["nodes"][name]
        upstream = {k:activate(k) for k in node["dependencies"]}
        run = node["applicable"] and not node["missing"]
        value = handlers[name](upstream) if run else deferred(name,node)
        values[name]=value
        visiting.remove(name)
        result = value.get("solution",value) if isinstance(value,dict) else {}
        trace.append({"model":name,"executed":run,"status":result.get("status","evaluated"),
                      **node})
        return value
    for name in request["requested"]:
        activate(name)
    return values,trace
