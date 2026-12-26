"""Private evidence routing. A screening replay never outranks a scoped solve."""
from .cross_model_reasoning import get, BASE, DYNAMIC, numeric
from .scenario_review import A, T, QUESTIONS

NAMES = {
    "physics": "فیزیک هوا و نقطه شبنم",
    "dynamic": "پویایی روزنه، آب و کربن از تاریخچه",
    "energy": "توازن انرژی و تبادل گاز برگ",
    "leaf": "تبادل گاز در دمای اندازه‌گیری‌شده برگ",
    "screening": "غربالگری تخمینی C3",
}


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
    if selected == "energy":
        from .coupled_energy import FIELDS
        from .coupled_physiology import BASE_FIELDS, HYD_FIELDS
        keys = (*FIELDS,*BASE_FIELDS,*HYD_FIELDS,"temperature_parameter_bank","energy_area_basis",
                "photosynthetic_pathway","parameter_reference","mesophyll_parameters")
        review["energy_inputs"] = {k:data[k] for k in keys if k in data}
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
    return dict(selected=selected, eligible=eligible, scope=review["environment"],
        cultivar=data.get("cultivar"), stage=profile["stage"], crop=crop,
        calibration=calibrated.get("status"), co_limitations=candidates,
        energy_comparisons=comparisons, question_fa=question, lines_fa=lines,
        blocked=review["joint_blocked"], automatic_control=False,field_validated=False)
