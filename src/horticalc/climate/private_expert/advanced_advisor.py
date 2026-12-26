"""Offline climate decision support. Conditional physics, not a calibrated forecast."""
from datetime import datetime
from math import isfinite
from ..climate import _svp
from ..climate_monitor import climate_reading
from .expert_report import METRICS


def alternatives(result, report):
    r = result['reading']; p = result['physics']
    t, rh, leaf = r['air_temp_c'], r['rh_percent'], r.get('leaf_temp_c')
    ea = p['actual_vapor_pressure_kpa']
    options = []
    def add(key, title, temp, vapor, leaf_temp, assumptions, tradeoff):
        humidity = 100*vapor/_svp(temp)
        if not 0 <= humidity <= 100:
            return
        predicted = climate_reading(temp, humidity, leaf_temp)
        options.append(dict(key=key,title_fa=title,assumptions_fa=assumptions,tradeoff_fa=tradeoff,
            air_temp_c=temp,rh_percent=humidity,leaf_temp_c=leaf_temp,
            air_vpd_kpa=predicted['air_vpd_kpa'],leaf_vpd_kpa=predicted['leaf_vpd_kpa'],
            dewpoint_c=predicted['dewpoint_c'],condensation=predicted['leaf_condensation_possible']))
    # Illustrative perturbations, not recommended setpoints or equipment settings.
    if t+1 <= 70:
        add('warming','گرمایش فرضی یک درجه',t+1,ea,leaf,'فشار بخار و دمای برگ ثابت فرض شده‌اند.','گرمایش هوا به تنهایی لزوماً میعان برگ را رفع نمی‌کند؛ مصرف انرژی و افزایش VPD بررسی شود.')
    if t-1 >= -40:
        add('cooling','سرمایش فرضی یک درجه',t-1,ea,leaf,'فشار بخار و دمای برگ ثابت فرض شده‌اند.','رطوبت نسبی افزایش می‌یابد؛ نزدیک اشباع ممکن است میعان رخ دهد.')
    if ea>0:
        add('drying','کاهش فرضی ده درصد فشار بخار',t,ea*.9,leaf,'دماها ثابت و کاهش فشار بخار فرضی است.','میعان کمتر محتمل است اما تقاضای تعرق افزایش می‌یابد.')
    if ea>0:
        for delta,key,title in ((-1,'cooling_drying','سرمایش و کاهش فشار بخار'),(1,'warming_drying','گرمایش و کاهش فشار بخار')):
            if -40<=t+delta<=70:
                add(key,title,t+delta,ea*.9,leaf,'تغییر فرضی یک درجه و ده درصد فشار بخار؛ دمای برگ در مقایسه فیزیکی ثابت است.','اثر واقعی بر برگ، روزنه و ظرفیت تجهیزات مستقل بررسی شود.')
    ot, oh = r.get('outside_temp_c'),r.get('outside_rh_percent')
    if ot is not None and oh is not None:
        oe = _svp(ot)*oh/100
        add('exchange','تبادل فرضی با هوای بیرون',t*.8+ot*.2,ea*.8+oe*.2,leaf,'درون‌یابی فرضی ۲۰ درصدی دما و فشار بخار؛ نه مدل واقعی تهویه.','باد، ظرفیت دریچه، CO₂ و پاسخ برگ باید جداگانه بررسی شوند.')
    rows = {x['metric']:x for x in report['numeric_interpretation']}
    def distance(o):
        vals=[]
        for k in ('air_temp_c','rh_percent','leaf_vpd_kpa'):
            row=rows.get(k,{}); lo=row.get('minimum'); hi=row.get('maximum'); v=o.get(k)
            if lo is not None and hi is not None and hi>lo and v is not None:
                vals.append(max(lo-v,v-hi,0)/(hi-lo))
        return sum(vals) if vals else None
    for o in options: o['engineering_distance']=distance(o)
    options.sort(key=lambda o:(o['condensation'] is True,o['engineering_distance'] is None,o['engineering_distance'] or 0,o['key']))
    return options


def trends(result, history):
    current=result['reading']; records={}
    def stamp(r):
        d=datetime.fromisoformat(r['timestamp'].replace('Z','+00:00'))
        if d.utcoffset() is None: raise ValueError('Timezone required')
        return d
    now=stamp(current)
    for item in [*history,{'reading':current,'physics':result['physics']}]:
        r=item.get('reading',{})
        if any(r.get(k)!=current.get(k) for k in ('zone_id','station_id','crop')): continue
        try:
            ts=stamp(r)
        except (ValueError, TypeError, KeyError, AttributeError):
            continue
        if ts<=now: records[ts]={**r,**item.get('physics',{})}
    output=[]
    for key in METRICS:
        points=[(ts,r[key]) for ts,r in sorted(records.items()) if isinstance(r.get(key),(int,float)) and not isinstance(r[key],bool) and isfinite(r[key])]
        if len(points)<2: continue
        hours=(points[-1][0]-points[0][0]).total_seconds()/3600
        if hours<=0: continue
        delta=points[-1][1]-points[0][1]
        output.append(dict(metric=key,count=len(points),hours=hours,delta=delta,rate_per_hour=delta/hours,minimum=min(v for _,v in points),maximum=max(v for _,v in points),last_value=points[-1][1],age_hours=(now-points[-1][0]).total_seconds()/3600,max_gap_hours=max((b[0]-a[0]).total_seconds()/3600 for a,b in zip(points,points[1:]))))
    return output


def enrich(result, report, history=()):
    from .decision_review import evaluate_options, review_decision
    options=evaluate_options(result,report,alternatives(result,report)); temporal=trends(result,history)
    plans=report['management_resolution']['management_plan']
    review={'priority_finding':plans[0]['key'] if plans else None,'missing_fields':[k for k in ('leaf_temp_c','rootzone_temp_c','rootzone_vwc_percent','co2_ppm','outside_temp_c','outside_rh_percent') if result['reading'].get(k) is None], 'recheck_metrics':['air_temp_c','rh_percent','leaf_temp_c'],'automatic_control':False}
    review.update(review_decision(result,report,options))
    report.update(alternatives=options,temporal_analysis=temporal,decision_review=review)
    lines=report['pdf_lines_fa']; lines.append('مقایسه راهکارها و پیامدهای مشروط')
    for o in options:
        lv=o['leaf_vpd_kpa']; leaf_text='نامشخص' if lv is None else f'{lv:.2f}'
        lines.append(f"{o['title_fa']}: دما {o['air_temp_c']:.1f}، رطوبت {o['rh_percent']:.1f}٪، VPD هوا {o['air_vpd_kpa']:.2f} و برگ {leaf_text} کیلوپاسکال. {o['assumptions_fa']} {o['tradeoff_fa']}")
    lines.append('رتبه‌بندی سناریوها مهندسی و مشروط است؛ پیش‌بینی قطعی پاسخ گیاه یا تنظیم تجهیزات نیست.')
    for o in options:
        improved = '، '.join(METRICS.get(k,(k,))[0] for k in o['improved_metrics']) or 'هیچ مورد قابل محاسبه'
        worsened = '، '.join(METRICS.get(k,(k,))[0] for k in o['worsened_metrics']) or 'هیچ مورد قابل محاسبه'
        lines.append(f"{o['title_fa']}؛ بهبود فاصله مرجع: {improved}؛ تشدید فاصله مرجع: {worsened}.")
    lines.append('روند زمانی مشاهدات')
    if not temporal: lines.append('برای تحلیل روند، دست‌کم دو مشاهده معتبر از همین سالن و ایستگاه لازم است.')
    for x in temporal:
        name,unit=METRICS[x['metric']]; lines.append(f"{name}: تغییر {x['delta']:+.2f} {unit} در {x['hours']:.2f} ساعت، بر اساس {x['count']} مشاهده؛ نه پیش‌بینی آینده.")
    lines.append('بازبینی تصمیم: پس از اقدام، اندازه‌گیری مجدد و مقایسه روند با وضعیت اولیه انجام شود.')
    from .integrated_reasoning import extend_report
    from .final_review import finalize
    from .observed_history import enrich as observed_enrich
    report = observed_enrich(result, finalize(result, extend_report(result, report)), history)
    from .coordinated_assessment import assess
    report["coordinated_assessment"] = assess(result, report)
    report["pdf_lines_fa"].extend(line for line in report["coordinated_assessment"]["findings_fa"]
                                   if line not in report["pdf_lines_fa"])
    return report


def answer(question, report):
    """Evidence-grounded Persian topic dialogue; no unrestricted language model."""
    from .scientific_dialogue import answer as scientific_answer
    grounded = scientific_answer(question, report)
    if grounded is not None:
        return grounded
    q=question.replace('ي','ی').replace('ك','ک').strip().lower()
    if not q: raise ValueError('Question required')
    topics={'دما':('air_temp_c','leaf_temp_c','rootzone_temp_c'),'رطوبت':('rh_percent','rootzone_vwc_percent'),'شبنم':('dewpoint_c','leaf_vpd_kpa'),'vpd':('air_vpd_kpa','leaf_vpd_kpa'),'نور':('ppfd_umol_m2_s',),'co2':('co2_ppm','outside_co2_ppm'),'کربن':('co2_ppm','outside_co2_ppm'),'ریشه':('rootzone_temp_c','rootzone_vwc_percent')}
    keys={k for word,metrics in topics.items() if word in q for k in metrics}
    lines=[x['interpretation_fa'] for x in report['numeric_interpretation'] if x['metric'] in keys]
    if 'روند' in q or 'تغییر' in q: lines.extend(f"{METRICS[x['metric']][0]}: {x['delta']:+.2f} در {x['hours']:.2f} ساعت" for x in report['temporal_analysis'] if not keys or x['metric'] in keys)
    if 'اگر' in q or 'راهکار' in q: lines.extend(x['title_fa']+'؛ '+x['tradeoff_fa'] for x in report['alternatives'])
    for f in report['physiological_interactions']:
        if not keys or keys.intersection(f.get('evidence',{})): lines.append(f['diagnosis_fa']); lines.append(f['recommendation_fa'])
    if not lines: lines=[report['executive_summary_fa']]
    return {'answer_fa':'\n'.join(dict.fromkeys(lines)), 'references':report['references'],'mode':'offline_topic_dialogue','automatic_control':False}
