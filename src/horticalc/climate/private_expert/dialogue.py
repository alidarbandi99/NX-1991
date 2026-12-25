"""Structured follow-up dialogue grounded in the current report, without external models."""
from .expert_report import METRICS


def followup(question, report, previous_topic=None):
    q=question.translate(str.maketrans('يك','یک')).lower().strip()
    if not q: raise ValueError('Question required')
    groups={'condensation':('میعان','شبنم','خیس','condensation'),'temperature':('دما','گرما','سرما','temperature'),'humidity':('رطوبت','humidity'),'root':('ریشه','بستر','آبیاری','root'),'carbon':('کربن','co2','co₂','فتوسنتز'),'light':('نور','روشنایی','ppfd'),'vpd':('vpd','تعرق'),'trend':('روند','تاریخچه','trend')}
    topics=[k for k,words in groups.items() if any(w in q for w in words)]
    if not topics and previous_topic in groups: topics=[previous_topic]
    keys={'condensation':{'leaf_vpd_kpa','dewpoint_c','leaf_temp_c'},'temperature':{'air_temp_c','leaf_temp_c','outside_temp_c'},'humidity':{'rh_percent','outside_rh_percent'},'root':{'rootzone_temp_c','rootzone_vwc_percent'},'carbon':{'co2_ppm','outside_co2_ppm','ppfd_umol_m2_s'},'light':{'ppfd_umol_m2_s','outside_ppfd_umol_m2_s'},'vpd':{'air_vpd_kpa','leaf_vpd_kpa'}}
    selected=set().union(*(keys.get(t,set()) for t in topics))
    findings=[f for f in report['physiological_interactions'] if not selected or selected.intersection(f.get('evidence',{}))]
    lines=[f['diagnosis_fa']+' '+f['recommendation_fa'] for f in findings]
    lines.extend(r['interpretation_fa'] for r in report['numeric_interpretation'] if r['metric'] in selected)
    if 'trend' in topics:
        trends=report['temporal_analysis']; lines.extend(f"{METRICS[t['metric']][0]}: {t['delta']:+.2f} در {t['hours']:.2f} ساعت." for t in trends if not selected or t['metric'] in selected)
        if not trends: lines.append('تاریخچه کافی برای تحلیل روند موجود نیست.')
    if any(w in q for w in ('اگر','راهکار','بهتر','اقدام','چکار','چه کار','اول')):
        lines.extend(p['recommendation_fa'] for p in report['management_resolution']['management_plan'] if not selected or selected.intersection(p.get('evidence',{})))
        for o in report['alternatives']:
            if selected and not selected.intersection(o['deviation_changes']): continue
            lines.append(o['title_fa']+'؛ '+o['assumptions_fa']+' '+o['tradeoff_fa'])
    if not topics: lines.insert(0,report['executive_summary_fa'])
    if not lines: lines.append('برای این موضوع داده کافی ثبت نشده است؛ نتیجه قطعی قابل ارائه نیست.')
    return {'answer_fa':'\n'.join(dict.fromkeys(lines)), 'topic':topics[0] if topics else None,'topics':topics,'references':report['references'],'mode':'offline_structured_dialogue','automatic_control':False}
