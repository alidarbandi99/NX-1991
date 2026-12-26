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


def numerical_self_review(history):
    """Findings that disqualify a converged trajectory as primary evidence."""
    if history.get("status") != "converged":
        return []
    findings = []
    check = history.get("step_convergence") or {}
    if check and not check.get("converged"):
        findings.append("step_size_dependence")
    summary = history.get("summary") or {}
    residual = summary.get("water_balance_residual_mmol")
    water = summary.get("transpiration_g_plant")
    if numeric(residual) and numeric(water) and abs(residual)*0.01801528 > 0.01*max(abs(water),1e-3):
        findings.append("water_balance_not_closed")
    carbon = summary.get("carbon_pool_balance_residual_g_c")
    if numeric(carbon) and abs(carbon) > 1e-6:
        findings.append("carbon_balance_not_closed")
    return findings


def robustness(comparisons, report):
    """Mark whether each counterfactual change exceeds propagated input error."""
    energy = (get(report,"physiology_uncertainty.coupled_ensemble.combined_uncertainty.models") or {}).get("energy") or {}
    for item in comparisons:
        for delta,key in (("carbon_delta",A),("water_delta_mmol","transpiration_mmol_m2_s"),("leaf_delta_c",T)):
            half = (energy.get(key) or {}).get("half_width")
            # Compared with the absolute output error: deliberately conservative,
            # since shared errors largely cancel in a paired difference.
            item[delta+"_exceeds_uncertainty"] = abs(item[delta])>half if numeric(half) else None
    return comparisons


def adaptive_model_ranking(data, report, eligible):
    """Context-sensitive ranking of available numerical models."""

    history = get(report, DYNAMIC) or {}
    energy = get(report, BASE+".coupled_energy.solution") or {}
    leaf = get(report, BASE+".coupled_solution") or {}

    rows = history.get("rows") or []
    summary = history.get("summary") or {}

    memory = summary.get("growth_limitation_memory") or {}
    if not memory and rows:
        memory = rows[-1].get("growth_limitation_memory") or {}

    routing = memory.get("intelligent_route_selection") or {}
    primary_route = routing.get("primary_route")
    simultaneous = routing.get("simultaneous_routes") or []

    measured_leaf = numeric(data.get(T))
    scope_explicit = bool(data.get("analysis_scope"))

    requested_scope = str(
        data.get("analysis_scope") or "automatic"
    ).lower()

    temporal = requested_scope in (
        "history", "dynamic", "trend", "trajectory"
    )

    snapshot = requested_scope in (
        "snapshot", "current", "instant"
    )

    from math import isfinite

    def fraction(value):
        if (
            isinstance(value,(int,float))
            and not isinstance(value,bool)
            and isfinite(value)
        ):
            return max(0.,min(1.,value))
        return 0.

    route_evidence = {}

    for name, route in (
        routing.get("routes") or {}
    ).items():

        if not isinstance(route,dict):
            continue

        if not route.get("eligible"):
            continue

        severity = fraction(
            route.get("current_severity")
        )

        persistence = fraction(
            route.get("persistence")
        )

        historical = fraction(
            route.get("historical_severity")
        )

        coverage = fraction(
            route.get("signal_coverage")
        )

        relationships = []

        for edge in (
            route.get("supporting_relationships") or []
        ):
            if not isinstance(edge,dict):
                continue

            correlation = edge.get("correlation")
            samples = edge.get("samples",0)

            if not (
                isinstance(correlation,(int,float))
                and not isinstance(correlation,bool)
                and isfinite(correlation)
                and isinstance(samples,(int,float))
                and not isinstance(samples,bool)
                and isfinite(samples)
                and samples >= 3
            ):
                continue

            reliability = min(1.,samples/30.)

            relationships.append(
                min(1.,abs(correlation))*reliability
            )

        association = (
            sum(relationships)/len(relationships)
            if relationships else 0.
        )

        temporal_need = coverage*(
            0.50*persistence*historical
            +0.30*severity
            +0.20*historical
        )

        route_evidence[name] = {
            "constraint":route.get("constraint"),
            "temporal_analysis_priority":temporal_need,
            "association_strength":association,
            "relationship_count":len(relationships),
            "coverage":coverage,
            "severity":severity,
            "persistence":persistence,
            "causal_evidence":False,
        }

    temporal_need = max(
        (
            item["temporal_analysis_priority"]
            for item in route_evidence.values()
        ),
        default=0.
    )

    association_support = max(
        (
            item["association_strength"]
            *item["coverage"]
            *item["temporal_analysis_priority"]
            for item in route_evidence.values()
        ),
        default=0.
    )

    ranking = {}

    def add(model, score, reason):
        ranking[model]["score"] += score
        ranking[model]["reasons"].append(reason)

    bases = {
        "dynamic": 60.,
        "energy": 60.,
        "leaf": 60.,
        "screening": 20.,
        "physics": 10.,
    }

    for model, available in eligible.items():
        ranking[model] = {
            "eligible": bool(available),
            "score": bases.get(model, 0.),
            "reasons": [],
        }

    if eligible.get("dynamic"):
        if not scope_explicit and measured_leaf:
            add("dynamic", -12., "current_observation_available")
        if not snapshot and len(rows)>1:

            if temporal_need>0:
                add(
                    "dynamic",
                    18.*temporal_need,
                    "temporal_physiological_constraints"
                )

            if association_support>0:
                add(
                    "dynamic",
                    6.*association_support,
                    "adaptive_relationship_support"
                )

        if len(rows) > 1:
            add("dynamic", 12., "temporal_coverage")

        if temporal:
            add("dynamic", 30., "requested_temporal_scope")

        if snapshot:
            add("dynamic", -30., "historical_not_current_snapshot")

        if primary_route and not snapshot:
            add("dynamic", 5., "physiological_memory_available")

        if len(simultaneous) > 1 and not snapshot:
            add("dynamic", 5., "multiple_active_constraints")

        convergence = history.get("step_convergence") or {}

        if convergence.get("converged") is True:
            add("dynamic", 8., "step_convergence_confirmed")

    if eligible.get("energy"):
        if not measured_leaf:
            add("energy", 18., "leaf_temperature_prediction")

        if snapshot:
            add("energy", 15., "snapshot_scope")

        validation = energy.get("numerical_validation") or {}

        if validation.get("valid") is True:
            add("energy", 8., "numerical_validation")

        if temporal:
            add("energy", -15., "snapshot_not_trajectory")

    if eligible.get("leaf"):
        if measured_leaf:
            add("leaf", 22., "measured_leaf_temperature")

        if snapshot:
            add("leaf", 15., "snapshot_scope")

        if temporal:
            add("leaf", -15., "snapshot_not_trajectory")

    # Estimated screening cannot outrank a valid scoped solve.
    tiers = {
        "dynamic": 2,
        "energy": 2,
        "leaf": 2,
        "screening": 1,
        "physics": 0,
    }

    for model, item in ranking.items():
        item["evidence_tier"] = tiers.get(model, 0)
        item["time_basis"] = (
            MODEL_CONTRACTS.get(
                model, ("", (), "unknown")
            )[2]
        )

    for model, item in ranking.items():
        item["scope_priority"] = (
            2 if (snapshot and model in ("leaf", "energy")) or (temporal and model == "dynamic")
            else 0 if (snapshot and model == "dynamic") or (temporal and model in ("leaf", "energy"))
            else 1
        )
    ranked = sorted(
        (
            model for model, item in ranking.items()
            if item["eligible"]
        ),
        key=lambda model: (
            ranking[model]["evidence_tier"],
            ranking[model]["scope_priority"],
            ranking[model]["score"],
        ),
        reverse=True,
    )

    return {
        "mode": "adaptive_contextual_ranking",
        "requested_scope": requested_scope,
        "ranked_models": ranked,
        "selected": ranked[0] if ranked else "physics",
        "complementary_models": ranked[1:],
        "model_scores": ranking,
        "physiological_route": primary_route,
        "physiological_route_evidence":route_evidence,
        "temporal_analysis_priority":temporal_need,
        "adaptive_association_support":association_support,
        "association_is_causation":False,
        "simultaneous_constraints": simultaneous,
        "score_basis": "heuristic_contextual_priority",
        "scores_are_probabilities": False,
        "cross_time_state_merging": False,
    }



def sensitivity_decision_intelligence(report, selected):
    from math import isfinite

    def valid(v):
        return (
            isinstance(v, (int, float))
            and not isinstance(v, bool)
            and isfinite(v)
        )

    review = report.get("scenario_review") or {}
    rows = review.get("scenarios") or []
    candidates = []

    for row in rows:
        key = row.get("id")
        if not key or key == "hold":
            continue

        delta = row.get("delta") or {}
        objectives = row.get("objectives") or []
        score = row.get("score")

        if not valid(score) or len(objectives) != 3 or not all(valid(v) for v in objectives):
            continue

        effects = {
            k: v for k, v in delta.items()
            if valid(v)
        }

        gains = sum(
            v > 0 for v in objectives if valid(v)
        )

        losses = sum(
            v < 0 for v in objectives if valid(v)
        )

        candidates.append({
            "option": key,
            "label": row.get("label", key),
            "score": score,
            "effects": effects,
            "objectives": list(objectives),
            "positive_objectives": gains,
            "negative_objectives": losses,
            "tradeoff": gains > 0 and losses > 0,
            "pareto_optimal": not bool(
                row.get("dominated_by")
            ),
            "physiological_chain": row.get("chain"),
            "time_basis": "paired_conditional_replay",
            "duration_s": review.get("duration_s"),
            "model_mode": review.get("mode"),
        })

    candidates.sort(
        key=lambda r: (
            r["pareto_optimal"],
            r["score"],
            -r["negative_objectives"]
        ),
        reverse=True
    )

    uncertainty = (
        report.get("physiology_uncertainty") or {}
    )

    ensemble = (
        uncertainty.get("coupled_ensemble") or {}
    )

    combined = (
        ensemble.get("combined_uncertainty") or {}
    )

    sensitivity_groups = {}

    for model, metrics in (
        combined.get("models") or {}
    ).items():

        for metric, item in metrics.items():

            if not isinstance(item, dict):
                continue

            groups = item.get("group_effects") or {}

            ranked = sorted(
                (
                    {
                        "group": group,
                        "effect": value,
                        "absolute_effect": abs(value)
                    }
                    for group, value in groups.items()
                    if valid(value)
                ),
                key=lambda x: -x["absolute_effect"]
            )

            if ranked:
                sensitivity_groups.setdefault(
                    model, {}
                )[metric] = {
                    "ranked_groups": ranked,
                    "dominant_group": ranked[0]["group"],
                    "half_width": item.get("half_width")
                }

    blocked = bool(review.get("joint_blocked"))
    baseline = next((r for r in rows if r.get("id") == "hold"), None)
    for candidate in candidates:
        candidate["baseline_available"] = baseline is not None
        candidate["hydraulic_tradeoff"] = candidate["objectives"][2] < 0
        candidate["conditional_only"] = True

    preferred = next(
        (
            r for r in candidates
            if r["score"] > 0
            and r["pareto_optimal"]
            and r["baseline_available"]
        ),
        None
    )

    return {
        "version": "CL169.1",
        "selected_model": selected,
        "analysis_goal": review.get("goal"),
        "ranked_options": candidates,
        "preferred_conditional_option": preferred,
        "recommendation_blocked": blocked,
        "sensitivity_groups": sensitivity_groups,
        "uncertainty_status": ensemble.get("status"),
        "interaction_effects": review.get(
            "interaction", {}
        ),
        "independent_evidence_preserved": True,
        "scores_are_probabilities": False,
        "causality_proven": False,
        "automatic_control": False,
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
    # Model-versus-measurement contradiction in substrate water, judged only
    # against a declared sensor error.
    bound = (data.get("sensor_error_bounds") or {}).get("rootzone_vwc_percent")
    water_log = (history.get("summary") or {}).get("rootzone_water") or {}
    if numeric(bound) and any(abs(x["difference"]) > bound for x in water_log.get("discrepancies",[])):
        reasons.append("توازن آب بستر با سنجش رطوبت بیش از خطای حسگر اختلاف دارد؛ آبیاری، حجم بستر و منحنی نگهداشت را کنترل کنید.")
    hazard = any(h["id"] == "condensation" for h in review["hypotheses"])
    eligible = {
        "dynamic": history.get("status") == "converged" and bool(history.get("rows")),
        "energy": energy.get("status") == "converged" and
                  (energy.get("numerical_validation") or {}).get("valid") is True,
        "leaf": leaf.get("status") == "converged" and numeric(measured),
        "screening": review["mode"].startswith("estimated") and bool(review.get("baseline")),
        "physics": True,
    }
    findings = numerical_self_review(history)
    if findings:
        # Reconsider: fall back to the next independent numerical route.
        eligible["dynamic"] = False
    blocked = bool(reasons or hazard or c4)
    adaptive_selection = adaptive_model_ranking(
        data, report, eligible
    )

    if blocked:
        selected = "physics"
    else:
        selected = adaptive_selection["selected"]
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
    blocked = bool(reasons or hazard or c4)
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
    causal = {}
    if eligible["energy"] and not blocked:
        from .causal import interventions, intervention_lines
        causal = interventions(review["energy_inputs"])
    water = (history.get("summary") or {}).get("rootzone_water") or {}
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
    if causal:
        lines.extend(intervention_lines(causal))
    if water:
        lines.append(f"توازن آب بستر هر گیاه: آبیاری {water['irrigation_l']:.3g}، جذب ریشه {water['uptake_l']:.3g}، "
                     f"تبخیر {water['evaporation_l']:.3g} و زهکشی {water['drainage_l']:.3g} لیتر.")
        if water["evaporation_missing"]:
            lines.append("تبخیر سطح بستر برای بخشی از بازه‌ها ثبت نشده و در توازن وارد نشده است.")
        for item in water["discrepancies"]:
            lines.append(f"رطوبت بستر پیش‌بینی‌شده {item['predicted_vwc_percent']:.1f}٪ و اندازه‌گیری‌شده {item['measured_vwc_percent']:.1f}٪ بود.")
    xylem = (history.get("summary") or {}).get("xylem_loss")
    if xylem:
        root, stem, leaf_loss = (100*v for v in xylem["final_segments"])
        lines.append(f"افت مدل‌شده هدایت آوندی در پایان تاریخچه: ریشه {root:.1f}٪، ساقه {stem:.1f}٪، برگ {leaf_loss:.1f}٪.")
        if xylem["initial_assumed_intact"]:
            lines.append("وضعیت اولیه آوند ثبت نشده و بدون افت قبلی فرض شده است.")
    if findings:
        lines.append("حل پویا در بازبینی عددی رد شد و مسیر جایگزین بررسی شد: "+"، ".join(findings))
    lines.extend(review["conflicts"])
    if question:
        lines.append(question)
    execution = plan(report,eligible)
    reconciliation = reconcile(leaf,energy,measured,eligible,data)
    execution["preexecution"] = get(report, BASE+".preexecution") or {}
    adaptive_selection["effective_selected"] = selected
    adaptive_selection["fallback_applied"] = (
        selected != adaptive_selection["selected"]
    )

    execution["adaptive_selection"] = adaptive_selection
    execution["fallback_chain"] = [
        model
        for model in adaptive_selection["ranked_models"]
        if model != selected
        and not (
            selected == "physics"
            and (reasons or hazard or c4)
        )
    ]

    execution["complementary_evidence"] = [
        {
            "model": model,
            "time_basis": MODEL_CONTRACTS[model][2],
            "role": "independent_support",
            "merge_numeric_states": False,
        }
        for model in adaptive_selection["ranked_models"]
        if model != selected
        and not (
            selected == "physics"
            and (reasons or hazard or c4)
        )
    ]

    sensitivity = sensitivity_decision_intelligence(
        report, selected
    )

    report["sensitivity_decision_intelligence"] = (
        sensitivity
    )

    execution["sensitivity_decision_intelligence"] = (
        sensitivity
    )

    preferred = sensitivity.get(
        "preferred_conditional_option"
    )

    if preferred:
        prefix = (
            "گزینه مشروط برای بررسی: "
            if sensitivity["recommendation_blocked"]
            else "اولویت پیشنهادی مدل: "
        )

        lines.append(
            prefix + preferred["label"]
        )

        if preferred["tradeoff"]:
            lines.append(
                "این گزینه دارای اثرات فیزیولوژیک متضاد است."
            )

    for model, metrics in (
        sensitivity["sensitivity_groups"].items()
    ):
        for metric, item in metrics.items():
            lines.append(
                f"حساسیت {model} / {metric}: "
                f"{item['dominant_group']}"
            )

    execution["primary"] = selected
    execution["self_review"] = {"dynamic_findings":findings,"demoted":["dynamic"] if findings else []}
    execution["combined_evidence"] = [k for k in execution["available"] if k != selected]
    execution["blocked_by_conflicts"] = bool(reasons or hazard or c4)
    return dict(selected=selected, eligible=eligible, execution_plan=execution,
        reconciliation=reconciliation, scope=review["environment"],
        causal=causal, cultivar=data.get("cultivar"), stage=profile["stage"], crop=crop,
        calibration=calibrated.get("status"), co_limitations=candidates,
        energy_comparisons=robustness(comparisons,report), question_fa=question, lines_fa=lines,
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

def adaptive_execution_priority(
    data, nodes, requested, topics, aliases
):
    """Prioritize execution using available input evidence."""

    scope = str(
        data.get("analysis_scope") or "automatic"
    ).lower()

    temporal = scope in (
        "history", "dynamic", "trend", "trajectory"
    )

    snapshot = scope in (
        "snapshot", "current", "instant"
    )

    history = data.get(
        "coupled_dynamic_history"
    ) or []

    measured_leaf = numeric(data.get(T))

    scores = {}

    for name, node in nodes.items():
        score = 0.
        reasons = []

        def add(value, reason):
            nonlocal score
            score += value
            reasons.append(reason)

        dependencies, missing, applicable = node

        if name in requested:
            add(
                max(0., 20.-requested.index(name)),
                "requested_execution_order"
            )

        if applicable and not missing:
            add(40., "input_readiness")

        for topic in topics:
            preferred = [
                aliases.get(k,k)
                for k in PROBLEM_MODELS.get(topic,())
            ]

            if name in preferred:
                add(
                    max(2., 16.-2.*preferred.index(name)),
                    "problem_"+topic
                )

        if name == "dynamic":
            if temporal:
                add(35., "temporal_scope")

            if snapshot:
                add(-35., "snapshot_scope")

            if len(history)>1 and not snapshot:
                add(15., "historical_forcing")

        if name == "leaf" and measured_leaf:
            add(22., "measured_leaf_temperature")

        if name == "energy" and not measured_leaf:
            add(18., "leaf_temperature_prediction")

        if name in ("leaf","energy"):
            if snapshot:
                add(15., "instantaneous_analysis")

            if temporal:
                add(-15., "different_time_basis")

        if name == "hydraulic":
            if numeric(data.get("rootzone_vwc_percent")):
                add(8., "rootzone_observation")

        if name == "canopy":
            if numeric(data.get("leaf_area_index")):
                add(10., "canopy_structure_available")

        if name in ("mass","thermal","feedback"):
            if data.get("analysis_goal") == "projection":
                add(15., "projection_goal")

        scores[name] = {
            "score": score,
            "ready": bool(applicable and not missing),
            "reasons": reasons,
            "dependencies": list(dependencies),
            "missing": list(missing),
        }

    ranked = sorted(
        requested,
        key=lambda name: (
            scores[name]["ready"],
            scores[name]["score"]
        ),
        reverse=True
    )

    return {
        "ranked_models": ranked,
        "scores": scores,
        "scope": scope,
        "score_basis": "heuristic_execution_priority",
        "scores_are_probabilities": False,
        "preserve_requested_models": True,
    }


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
    # CL165.3: measured fluxes satisfy greenhouse dependencies.
    # Otherwise preserve the existing physiological derivation routes.
    measured_fluxes = all(
        numeric(data.get(k)) for k in derived
    )

    if measured_fluxes:
        for name in ("mass", "thermal"):
            _, missing_fields, applicable = nodes[name]
            nodes[name] = ((), missing_fields, applicable)

    # Keep alternative same-time hypotheses (measured and energy-predicted leaf)
    # distinct. Historical trajectories are not substitute current observations.
    if isinstance(topics, str):
        topics = (topics,)
    preferred = [k for t in topics for k in PROBLEM_MODELS.get(t,())]
    aliases = {"canopy_physiology":"canopy","air_mass":"mass","air_thermal":"thermal","plant_air":"feedback","hydraulics":"hydraulic"}
    preferred = [aliases.get(k,k) for k in preferred]
    goal = data.get("analysis_goal")
    goal_order = {"water":["dynamic","hydraulic","energy"],"carbon":["canopy","dynamic","leaf","energy"],
                  "balanced":["energy","leaf","dynamic","canopy"]}.get(goal,["energy","leaf","dynamic","canopy"])
    # CL165: select execution roots by explicit analytical intent.
    # Comprehensive analysis retains all existing model surfaces.
    raw_topics = topics or data.get("analysis_topics") or ()
    if isinstance(raw_topics, str):
        raw_topics = (raw_topics,)
    topic_models = [
        aliases.get(k, k)
        for t in raw_topics
        for k in PROBLEM_MODELS.get(t, ())
    ]
    topic_models = [k for k in topic_models if k in nodes]
    if data.get("joint_evaluation") is True:
        # Goal and question affect the order, never suppress an independently
        # applicable model in the authoritative greenhouse assessment.
        requested = list(dict.fromkeys([*topic_models, *goal_order,
                                       *scope["preferred_models"], *nodes]))
        execution_mode = "comprehensive"
    elif topic_models:
        requested = list(dict.fromkeys(topic_models))
        execution_mode = "topic_selective"
    elif goal in ("water", "carbon"):
        requested = list(dict.fromkeys(goal_order))
        execution_mode = "goal_selective"
    else:
        requested = list(dict.fromkeys([
            *goal_order, *scope["preferred_models"], *nodes
        ]))
        execution_mode = "comprehensive"
    if isinstance(data.get("physiology_scenarios"), list) and data["physiology_scenarios"]:
        if "leaf" not in requested:
            requested.append("leaf")

    priority = adaptive_execution_priority(
        data,
        nodes,
        [k for k in requested if k in nodes],
        raw_topics,
        aliases
    )

    requested = priority["ranked_models"]

    return {"execution_mode": execution_mode,
            "adaptive_preexecution": priority,
            "requested":[k for k in requested if k in nodes],
            "nodes":{k:{"dependencies":list(v[0]),"missing":v[1],"applicable":bool(v[2])} for k,v in nodes.items()},
            "crop":crop,"cultivar":data.get("cultivar"),"stage":data.get("growth_stage"),"field":field,
            "knowledge_scope":scope,
            "measured_greenhouse_fluxes": measured_fluxes,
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
        # CL165.5: do not activate dependencies of unavailable nodes.
        run = node["applicable"] and not node["missing"]
        upstream = (
            {k: activate(k) for k in node["dependencies"]}
            if run else {}
        )
        error = None
        if run:
            try:
                value = handlers[name](upstream)
                if not isinstance(value, dict):
                    raise TypeError("Invalid model result contract")
                result = value.get("solution", value)
                if not isinstance(result, dict):
                    raise TypeError("Invalid model solution contract")
            except (ArithmeticError,ValueError,TypeError,KeyError,IndexError) as exc:
                # One failed model must not erase independent evidence.
                error = f"{type(exc).__name__}: {exc}"
                value = deferred(name,node)
                target = value.get("solution",value)
                target["status"] = "solver_error"
                target["error"] = error
        else:
            value = deferred(name,node)
        values[name]=value
        visiting.remove(name)
        result = value.get("solution",value) if isinstance(value,dict) else {}
        trace.append({"model":name,"executed":run and error is None,"attempted":run,
                      "status":result.get("status","evaluated"),"error":error,
                      "upstream_status":{k:(v.get("solution",v) if isinstance(v,dict) else {}).get("status")
                                         for k,v in upstream.items()},
                      **node})
        return value
    # CL165.2: adaptive alternative execution.
    # Alternative evidence retains its original time and physical basis.
    alternatives = {
        "dynamic": ("hydraulic", "energy", "leaf"),
        "energy": ("leaf",),
        "leaf": ("energy",),
        "canopy": ("energy", "leaf"),
        "hydraulic": ("dynamic", "energy"),
        "stomatal": ("energy", "leaf"),
        "feedback": ("thermal", "mass"),
        "thermal": ("mass",),
        "mass": ("thermal",),
    }

    def model_status(value):
        if not isinstance(value, dict):
            return "invalid_output"
        result = value.get("solution", value)
        if not isinstance(result, dict):
            return "invalid_output"
        return result.get("status", "evaluated")

    failures = {
        "solver_error", "insufficient_data",
        "not_applicable", "not_requested",
        "invalid_output", "not_converged",
        "invalid_input", "invalid_parameters",
        "numerical_failure", "balance_failed",
        "infeasible", "missing_inputs",
        "nonconverged", "failed",
        "photosynthetic_pathway_not_applicable",
    }

    fallback_trace = []

    for name in request["requested"]:
        value = activate(name)
        status = model_status(value)

        if status not in failures:
            continue

        priorities = (
            request.get("adaptive_preexecution")
            or {}
        ).get("scores") or {}

        candidates = sorted(
            alternatives.get(name, ()),
            key=lambda k: (
                priorities.get(k, {}).get("ready", False),
                priorities.get(k, {}).get("score", 0.)
            ),
            reverse=True
        )

        for candidate in candidates:
            node = request["nodes"].get(candidate)

            if not node or not node["applicable"] or node["missing"]:
                continue

            already_available = candidate in values
            alternative = activate(candidate)
            alternative_status = model_status(alternative)

            fallback_trace.append({
                "failed_model": name,
                "original_status": status,
                "alternative_model": candidate,
                "alternative_status": alternative_status,
                "adaptive_priority": priorities.get(
                    candidate, {}
                ),
                "reused_existing_result": already_available,
                "same_physical_quantity_assumed": False,
                "same_time_basis_assumed": False,
            })

            if alternative_status in ("converged", "evaluated", "available", "ok"):
                break

    request["adaptive_fallback"] = fallback_trace

    request["execution_summary"] = {
        "requested_order": list(request["requested"]),
        "actual_execution_order": [
            item["model"] for item in trace
            if item.get("attempted")
        ],
        "successful_alternatives": [
            item for item in fallback_trace
            if item["alternative_status"] in (
                "converged", "evaluated",
                "available", "ok"
            )
        ],
        "independent_evidence_preserved": True,
        "automatic_control": False,
    }
    # Preserve the output contract without running unselected solvers.
    for name, node in request["nodes"].items():
        if name in values:
            continue
        value = deferred(name, {**node, "not_requested": True})
        target = value.get("solution", value)
        target["status"] = "not_requested"
        values[name] = value
        trace.append({
            "model": name,
            "selection_reason": "outside_requested_dependency_graph",
            "executed": False,
            "attempted": False,
            "status": "not_requested",
            "error": None,
            "upstream_status": {},
            **node,
        })
    return values,trace
