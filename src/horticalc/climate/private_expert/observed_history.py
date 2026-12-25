"""Observed interval integration, never extrapolate a daily light total."""
from datetime import datetime
from math import isfinite


def integrate(result, history, max_gap_s=900):
    current = result['reading']
    def stamp(r):
        t = datetime.fromisoformat(r['timestamp'].replace('Z','+00:00'))
        if t.utcoffset() is None:
            raise ValueError('offset required')
        return t
    end = stamp(current)
    points = {}
    for item in [*history, result]:
        r = item.get('reading', {})
        if any(r.get(k) != current.get(k) for k in ('zone_id','station_id','crop')):
            continue
        try:
            t = stamp(r)
        except (ValueError, KeyError, TypeError, AttributeError):
            continue
        if t > end:
            continue
        light = item.get('light_snapshot', {}).get('inside', {})
        v = light.get('ppfd_umol_m2_s', r.get('ppfd_umol_m2_s'))
        method = light.get('method', 'measured' if r.get('ppfd_umol_m2_s') is not None else 'unknown')
        points[t] = (v, method)
    total = seconds = 0.0
    gaps = 0
    methods = set()
    def valid(v):
        return isinstance(v,(int,float)) and not isinstance(v,bool) and isfinite(v) and v >= 0
    ordered = sorted(points.items())
    for (a,(x,m)),(b,(y,n)) in zip(ordered, ordered[1:]):
        dt = (b-a).total_seconds()
        if not (0 < dt <= max_gap_s and valid(x) and valid(y) and m in ('measured','spectral_estimate') and n in ('measured','spectral_estimate')):
            gaps += 1
            continue
        total += (x+y)*0.5*dt/1e6
        seconds += dt
        methods.update((m,n))
    return {'observed_light_integral_mol_m2': total if seconds else None,
            'covered_seconds': seconds, 'excluded_intervals': gaps,
            'max_gap_seconds': max_gap_s, 'methods': sorted(methods),
            'daily_total_confirmed': False, 'automatic_control': False}


def enrich(result, report, history):
    x = integrate(result, history)
    report['observed_light_history'] = x
    v = x['observed_light_integral_mol_m2']
    text = ('انتگرال نور در بازه‌های ثبت‌شده: داده زمانی کافی نیست.' if v is None else
            f'انتگرال نور در بازه‌های معتبر: {v:.3f} mol/m²؛ پوشش {x["covered_seconds"]/3600:.2f} ساعت؛ بازه حذف‌شده: {x["excluded_intervals"]}. این مقدار DLI کامل روز نیست.')
    report['pdf_lines_fa'].append(text)
    report['observed_light_history']['interpretation_fa'] = text
    return report
