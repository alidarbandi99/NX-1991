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
    pdf=report.setdefault('pdf_lines_fa',[])
    pdf.extend(line for line in lines if line not in pdf)
    return report
