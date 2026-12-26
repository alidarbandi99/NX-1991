"""Compare only commensurate objectives; no fabricated weights."""
from math import isfinite

def finite(v):
    return isinstance(v,(int,float)) and not isinstance(v,bool) and isfinite(v)

def compare(options):
    """Minimize same-unit objective deltas; missing objectives are never zeros."""
    rows=[]
    for o in options:
        d={k:v for k,v in o.get('deviation_changes',{}).items() if finite(v)}
        if finite(o.get('condensation_change')) and o['condensation_change'] in (-1,0,1): d['condensation']=o['condensation_change']
        rows.append(dict(key=o['key'],objectives=d,dominated_by=[], comparable=False))
    for b in rows:
        for a in rows:
            x,y=a['objectives'],b['objectives']
            if a is b or not x or x.keys()!=y.keys(): continue
            b['comparable']=True
            if all(x[k]<=y[k]+1e-9 for k in x) and any(x[k]<y[k]-1e-9 for k in x): b['dominated_by'].append(a['key'])
    return rows

def portfolio(options):
    # Compare against inaction with identical objective support.
    all_keys = set().union(*(set(row['objectives']) for row in compare(options)))
    base = dict(key='no_change',deviation_changes={k:0.0 for k in sorted(all_keys-{'condensation'})})
    if 'condensation' in all_keys:
        base['condensation_change']=0
    rows = compare([base,*options])
    for row in rows:
        row['missing_objectives']=sorted(all_keys-set(row['objectives']))
        row['complete']=bool(all_keys) and not row['missing_objectives']
    front = [r['key'] for r in rows if r['complete'] and not r['dominated_by']]
    return {'objectives':sorted(all_keys),'rows':rows,'front':front,
            'improves_without_tradeoff':[r['key'] for r in rows if r['complete']
             and r['key']!='no_change' and not r['dominated_by']
             and all(v<=1e-9 for v in r['objectives'].values())
             and any(v< -1e-9 for v in r['objectives'].values())],
            'automatic_control':False}


def coupled_scenarios(result,report):
    """Re-solve the existing leaf model at each conditional climate state."""
    from .cross_model_reasoning import get, BASE
    from .physiology_input_bridge import prepare
    from .coupled_energy import solve_energy
    from ..climate_monitor import climate_reading
    baseline = get(report,BASE+'.coupled_energy.solution') or {}
    if baseline.get('status')!='converged':
        return {'status':'baseline_unavailable','options':[],'automatic_control':False}
    data,audit=prepare(result['reading'],result.get('light_snapshot'))
    if audit['conflicts']:
        return {'status':'conflicting_inputs','options':[],'automatic_control':False}
    p=baseline['physiology']
    rows=[]; objectives=[]
    # These are hypothetical indoor-air changes from the existing conditional alternatives.
    # Leaf temperature and gas exchange are solved again, rather than held constant.
    for o in report.get('alternatives',[]):
        d=dict(data,air_temp_c=o['air_temp_c'],rh_percent=o['rh_percent'])
        solved=solve_energy(d)
        row={'key':o['key'],'status':solved.get('status'),'assumption_fa':'تابش، CO2، کالیبراسیون و سایر ورودی‌ها ثابت؛ دمای برگ مجدداً حل شده است.'}
        if solved.get('status')=='converged':
            q=solved['physiology']
            changes={'carbon_assimilation_loss':p['assimilation_umol_m2_s']-q['assimilation_umol_m2_s']}
            # Lower water use is not itself a biological improvement. Use measured/calibrated
            # limit only when supplied; otherwise show water potential as a tradeoff.
            limit=(data.get('hydraulic_stomatal_inputs') or {}).get('minimum_leaf_water_potential_mpa')
            if finite(limit) and finite(p.get('leaf_water_potential_mpa')) and finite(q.get('leaf_water_potential_mpa')):
                changes['hydraulic_limit_excess']=max(0,limit-q['leaf_water_potential_mpa'])-max(0,limit-p['leaf_water_potential_mpa'])
            state=climate_reading(d['air_temp_c'],d['rh_percent'],solved['leaf_temp_c'])
            base_state=climate_reading(data['air_temp_c'],data['rh_percent'],baseline['leaf_temp_c'])
            for k in ('air_temp_c','rh_percent','leaf_vpd_kpa'):
                match=next((x for x in report.get('numeric_interpretation',[]) if x['metric']==k),{})
                lo,hi=match.get('minimum'),match.get('maximum')
                v=state.get(k,d.get(k)); b=base_state.get(k,data.get(k))
                if all(finite(x) for x in (lo,hi,v,b)) and hi>lo:
                    distance=lambda x:max(lo-x,x-hi,0)/(hi-lo)
                    changes[k]=distance(v)-distance(b)
            wet=int(state['leaf_condensation_possible'])-int(base_state['leaf_condensation_possible'])
            objectives.append(dict(key=o['key'],deviation_changes=changes,condensation_change=wet))
            row.update(leaf_temp_c=solved['leaf_temp_c'],assimilation_umol_m2_s=q['assimilation_umol_m2_s'],
                transpiration_mmol_m2_s=q['transpiration_mmol_m2_s'],leaf_water_potential_mpa=q['leaf_water_potential_mpa'],
                leaf_vpd_kpa=q['leaf_vpd_kpa'],numerical_validation=solved['numerical_validation']['valid'])
        rows.append(row)
    return {'status':'conditional_comparison' if objectives else 'no_valid_scenario',
            'options':rows,'portfolio':portfolio(objectives),'automatic_control':False,
            'hydraulic_limit_in_objectives':any('hydraulic_limit_excess' in o['deviation_changes'] for o in objectives),
            'field_validated':False}



# CL168.6: physiological evidence-driven decisions.

def physiological_priorities(network):

    e = network.get("evidence") or {}

    def value(key):
        item = e.get(key) or {}
        v = item.get("value")
        return v if finite(v) else None

    routes = []

    def add(key, severity, evidence, actions, text):
        if not finite(severity) or severity <= 0:
            return

        routes.append({
            "key": key,
            "severity": severity,
            "evidence": [
                dict(e[k], metric=k)
                for k in evidence if k in e
            ],
            "preferred_analysis": actions,
            "recommendation_fa": text,
            "conditional": True,
        })

    water = value("hydraulic_deficit_fraction")
    carbon = value("carbon_demand_deficit_fraction")

    add(
        "hydraulic_limitation",
        water,
        (
            "hydraulic_deficit_fraction",
            "hydraulic_supply_fraction",
            "dynamic_hydraulic_potential_gradient",
        ),
        ["hydraulics","dynamic","energy"],
        "ظرفیت جذب ریشه و انتقال آب را با تقاضای تعرق هماهنگ کنید."
    )

    add(
        "carbon_limitation",
        carbon,
        (
            "carbon_demand_deficit_fraction",
            "carbon_balance_per_fruit",
            "carbon_coverage",
        ),
        ["carbon_budget","canopy_physiology","dynamic"],
        "نور، تامین دی‌اکسید کربن، تنفس و بار میوه را به صورت مشترک بررسی کنید."
    )

    interactions = []

    if water is not None and carbon is not None:
        if water > 0 and carbon > 0:

            interactions.append({
                "key": "water_carbon_colimitation",
                "domains": ["hydraulic","carbon"],
                "severity": min(water,carbon),
                "causality_established": False,
                "recommendation_fa":
                    "افزایش نور یا بار میوه بدون بررسی ظرفیت هیدرولیکی می‌تواند محدودیت آب را تشدید کند."
            })

    efficiency = {
        key: e[key]
        for key in (
            "derived_wue",
            "dynamic_water_use_efficiency",
            "dynamic_intrinsic_wue",
            "dynamic_integrated_carbon_water_ratio",
            "canopy_apparent_light_efficiency",
            "canopy_carbon_per_leaf_area",
        )
        if key in e
    }

    source_sink = {
        key: e[key]
        for key in (
            "carbon_supply_per_fruit",
            "carbon_demand_per_fruit",
            "carbon_balance_per_fruit",
            "dynamic_nonstructural_carbon_pool",
            "dynamic_sugar_fraction",
            "dynamic_carbon_pool_per_leaf_area",
        )
        if key in e
    }

    routes.sort(
        key=lambda item:item["severity"],
        reverse=True
    )

    return {
        "routes": routes,
        "interactions": interactions,
        "efficiency": efficiency,
        "source_sink": source_sink,
        "preferred_models": list(dict.fromkeys(
            model
            for route in routes
            for model in route["preferred_analysis"]
        )),
        "primary_constraint": (
            routes[0]["key"] if routes else None
        ),
        "network_conflicts": network.get("conflicts_fa",[]),
        "priority_basis": "relative_model_deficit",
        "automatic_control": False,
    }


def adaptive_management(network, coupled):

    priorities = physiological_priorities(network)

    options = coupled.get("options") or []
    portfolio_data = coupled.get("portfolio") or {}

    valid = {
        row["key"]: row
        for row in options
        if row.get("status") == "converged"
        and row.get("numerical_validation") is True
    }

    preferred = set(
        portfolio_data.get("improves_without_tradeoff") or []
    )

    front = set(
        portfolio_data.get("front") or []
    )

    objectives = {
        row["key"]: row.get("objectives",{})
        for row in portfolio_data.get("rows",[])
        if row.get("complete")
    }

    active = {
        route["key"]
        for route in priorities["routes"]
    }

    ranked = []

    for key, row in valid.items():

        obj = objectives.get(key)

        if obj is None:
            continue

        reasons = []
        risks = []
        support = 0

        if key in preferred:
            support += 2
            reasons.append("pareto_improvement")

        if key in front:
            support += 1
            reasons.append("pareto_front")

        if "carbon_limitation" in active:

            change = obj.get("carbon_assimilation_loss")

            if finite(change):
                if change < 0:
                    support += 1
                    reasons.append("carbon_gain")
                elif change > 0:
                    risks.append("carbon_loss")

        if "hydraulic_limitation" in active:

            change = obj.get("hydraulic_limit_excess")

            if finite(change):
                if change < 0:
                    support += 1
                    reasons.append("hydraulic_relief")
                elif change > 0:
                    risks.append("hydraulic_deterioration")
            else:
                risks.append("hydraulic_response_unknown")

        if obj.get("condensation",0) > 0:
            risks.append("increased_condensation")

        ranked.append({
            "key": key,
            "support_count": support,
            "reasons": reasons,
            "tradeoffs": risks,
            "objectives": obj,
            "model_result": row,
            "conditional": True,
        })

    ranked.sort(
        key=lambda item:(
            len(item["tradeoffs"]),
            -item["support_count"],
            item["key"]
        )
    )

    selected = next((
        row["key"]
        for row in ranked
        if row["key"] in preferred
        and not row["tradeoffs"]
        and not priorities["network_conflicts"]
    ),None)

    return {
        "physiological_priorities": priorities,
        "ranked_options": ranked,
        "preferred_option": selected,
        "status": (
            "conditional_preference"
            if selected else
            "comparative_expert_guidance"
        ),
        "automatic_control": False,
    }


def enrich(report,result=None):
    network=report.get('cross_model_reasoning',{}).get('network',{})
    e=network.get('evidence',{})
    keys=('derived_water_deficit','carbon_shortfall')
    from .evidence_network import W,C
    units=dict(zip(keys,(W,C)))
    usable={k for k in keys if k in e and e[k].get('unit')==units[k] and finite(e[k].get('value')) and e[k]['value']>=0}
    active=[k for k in keys if k in usable and e[k]['value']>0]
    missing=[k for k in keys if k not in usable]
    options=report.get('alternatives',[])
    rows=compare(options)
    selection=portfolio(options)
    coupled=coupled_scenarios(result,report) if result is not None else {'status':'not_requested','options':[]}
    lines=['محدودیت‌های هم‌زمان مدل: '+('، '.join(active) or 'محدودیت مثبت در شواهد موجود ثبت نشده است.')]
    if missing: lines.append('شواهد ناکافی: '+ '، '.join(missing))
    if network.get('conflicts_fa'): lines.append('ناسازگاری مدل؛ انتخاب راهکار نهایی نیازمند رفع تعارض است.')
    lines.append('مقایسه پارتو فقط برای اهداف مشترک محاسبه‌شده؛ اثر زیستی راهکارها هنوز اثبات نشده است.')
    if coupled['status']=='conditional_comparison':
        for row in coupled['options']:
            if row['status']=='converged':
                lines.append(f"{row['key']}: دمای برگ {row['leaf_temp_c']:.2f} °C، جذب کربن {row['assimilation_umol_m2_s']:.2f} µmol/m²/s، تعرق {row['transpiration_mmol_m2_s']:.2f} mmol/m²/s؛ حل مشروط.")
    report['joint_decision']=dict(portfolio=selection,coupled_scenarios=coupled,active=active,missing=missing,options=rows,blocked=bool(missing or network.get('conflicts_fa')),automatic_control=False,findings_fa=lines)
    adaptive = adaptive_management(network,coupled)

    report["joint_decision"]["adaptive_management"] = adaptive

    priorities = adaptive["physiological_priorities"]

    for route in priorities["routes"]:
        lines.append(route["recommendation_fa"])

    for interaction in priorities["interactions"]:
        lines.append(interaction["recommendation_fa"])

    if adaptive["preferred_option"]:
        lines.append(
            "راهکار ترجیحی مشروط بر خروجی مدل‌ها: "
            + adaptive["preferred_option"]
        )

    pdf=report.setdefault('pdf_lines_fa',[])
    pdf.extend(line for line in lines if line not in pdf)
    return report
