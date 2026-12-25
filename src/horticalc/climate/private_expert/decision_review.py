"""Compare conditional scenarios without treating engineering scores as biological risk."""
from math import isfinite


def evaluate_options(result, report, options):
    rows = {r['metric']: r for r in report['numeric_interpretation']}
    baseline = {**result['reading'], **result['physics']}
    def deviations(values):
        out = {}
        for k in ('air_temp_c', 'rh_percent', 'leaf_vpd_kpa'):
            row = rows.get(k, {})
            lo, hi, v = row.get('minimum'), row.get('maximum'), values.get(k)
            if all(isinstance(x, (int,float)) and isfinite(x) for x in (lo,hi,v)) and hi > lo:
                out[k] = max(lo-v, v-hi, 0)/(hi-lo)
        return out
    base = deviations(baseline)
    for o in options:
        after = deviations(o)
        delta = {k: after[k]-v for k,v in base.items() if k in after}
        o['improved_metrics'] = [k for k,v in delta.items() if v < -1e-9]
        o['worsened_metrics'] = [k for k,v in delta.items() if v > 1e-9]
        o['deviation_changes'] = delta
        before_wet = baseline.get('leaf_condensation_possible')
        after_wet = o.get('condensation')
        o['condensation_change'] = None if None in (before_wet,after_wet) else int(after_wet)-int(before_wet)
        o['tradeoff_status'] = ('mixed' if o['improved_metrics'] and o['worsened_metrics'] else 'improves' if o['improved_metrics'] else 'worsens' if o['worsened_metrics'] else 'unchanged_or_unknown')
    from .joint_decision import compare
    comparisons={x['key']:x for x in compare(options)}
    for o in options:
        o['dominated_by']=comparisons[o['key']]['dominated_by']
    options.sort(key=lambda o:(o['condensation'] is True,bool(o['dominated_by']),o['key']))
    return options


def review_decision(result, report, options):
    plans=report['management_resolution']['management_plan']
    findings={f['key']:f for f in report['physiological_interactions']}
    reviewed=[]
    for p in plans:
        evidence=p.get('evidence',{})
        related=p.get('related_findings',[])
        reviewed.append({'key':p['key'],'evidence_metrics':list(evidence),'related_findings':related,'trace_complete':bool(evidence) and all(k in findings for k in related),'recommendation_fa':p['recommendation_fa']})
    from .joint_decision import portfolio
    preferred=set(portfolio(options)['improves_without_tradeoff'])
    return {'plan_reviews':reviewed,'conditional_options':[o['key'] for o in options if o['key'] in preferred and o['condensation'] is False], 'unresolved_tradeoffs':[o['key'] for o in options if o['tradeoff_status']=='mixed'],'validation_required':True,'automatic_control':False}
