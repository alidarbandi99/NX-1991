"""Bounded measurement interpretation and comparative scenario analysis."""
from .uncertainty import vpd_sensor_bounds
from .dynamic_intelligence import valid
from .expert_report import METRICS


def assess_bounds(result, report):
    r = result.get('reading', {})
    errors = r.get('sensor_error_bounds') or {}
    try:
        bounds = vpd_sensor_bounds(r.get('air_temp_c'), r.get('rh_percent'), r.get('leaf_temp_c'), errors.get('air_temp_c'), errors.get('rh_percent'), errors.get('leaf_temp_c'))
    except (ValueError, TypeError):
        return {'status': 'invalid_bounds', 'metrics': {}}
    if bounds is None:
        return {'status': 'unknown_sensor_accuracy', 'metrics': {}}
    metrics = {}
    for row in report.get('numeric_interpretation', []):
        key = row['metric']; b = bounds.get(key)
        lo, hi = row.get('minimum'), row.get('maximum')
        if not b or not all(valid(x) for x in (lo, hi)):
            continue
        a,z = b
        status = 'below' if z < lo else 'above' if a > hi else 'within' if a >= lo and z <= hi else 'boundary_overlap'
        metrics[key] = {'interval': b, 'status': status, 'reference': row.get('reference')}
    return {'status':'bounded', 'metrics':metrics, 'condensation_status':bounds['condensation_status'], 'bounds':bounds}


def compare_scenarios(result, report):
    current = result.get('physics', {}) | result.get('reading', {})
    rows = {r['metric']:r for r in report.get('numeric_interpretation', [])}
    output = []
    for scenario in report.get('physical_counterfactuals', []):
        effects = {}
        for key,row in rows.items():
            lo,hi = row.get('minimum'),row.get('maximum')
            a,b = current.get(key),scenario['state'].get(key)
            if not all(valid(x) for x in (lo,hi,a,b)) or hi <= lo:
                continue
            distance = lambda x: max(lo-x,x-hi,0)/(hi-lo)
            effects[key] = distance(a)-distance(b)
        output.append({'key':scenario['key'],'title_fa':scenario['title_fa'],'effects':effects,'condensation':scenario['state']['condensation'],'dominated_by':[]})
    from .joint_decision import compare
    baseline=current.get('leaf_condensation_possible')
    comparisons=compare([dict(key=o['key'],deviation_changes={k:-v for k,v in o['effects'].items()},
        condensation_change=(int(o['condensation'])-int(baseline)
            if isinstance(o['condensation'],bool) and isinstance(baseline,bool) else None)) for o in output])
    for row,comparison in zip(output,comparisons):
        row['dominated_by']=comparison['dominated_by']
    return output


def enrich(result, report):
    bounds = assess_bounds(result, report)
    scenarios = compare_scenarios(result, report)
    report['measurement_robustness'] = bounds
    report['scenario_comparison'] = scenarios
    lines = report.setdefault('pdf_lines_fa', [])
    if bounds['status']=='bounded':
        for key,item in bounds['metrics'].items():
            name,unit=METRICS.get(key,(key,'')); a,b=item['interval']
            lines.append(f'{name}: بازه ناشی از خطای حسگر {a:.3f} تا {b:.3f} {unit}.' + (' نتیجه نسبت به حد مرجع حساس است.' if item['status']=='boundary_overlap' else ''))
    else:
        lines.append('دقت حسگرها برای محاسبه بازه عدم قطعیت کافی نیست؛ مقادیر ثبت‌شده مبنای تحلیل اولیه هستند.')
    for item in scenarios:
        if not item['effects']: continue
        better=[METRICS.get(k,(k,''))[0] for k,v in item['effects'].items() if v>1e-10]
        worse=[METRICS.get(k,(k,''))[0] for k,v in item['effects'].items() if v< -1e-10]
        lines.append(item['title_fa']+'؛ بهبود: '+('، '.join(better) or 'ندارد')+'؛ تشدید انحراف: '+('، '.join(worse) or 'ندارد')+'؛ مقایسه مشروط فیزیکی، نه فرمان تجهیزات.')
    return report
