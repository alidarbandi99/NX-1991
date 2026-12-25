"""Bounded evidence retrieval for climate questions; no invented diagnoses."""
from .scientific_dialogue import normalize
GROUPS={
 'temperature':('دما','گرما','سرما','temperature'),
 'humidity':('رطوبت','humidity'), 'condensation':('شبنم','میعان','خیس'),
 'root':('ریشه','بستر','آبیاری'), 'carbon':('کربن','co2','co₂','فتوسنتز'),
 'light':('نور','ppfd'), 'vpd':('vpd','تعرق'), 'trend':('روند','تاریخچه')}
KEYS={'temperature':{'air_temp_c','leaf_temp_c','outside_temp_c','air_temp','temperature'},'humidity':{'rh_percent','outside_rh_percent','humidity'},'condensation':{'leaf_temp_c','dewpoint_c','leaf_vpd_kpa'},'root':{'rootzone_temp_c','rootzone_vwc_percent','root_temp','vwc'},'carbon':{'co2_ppm','outside_co2_ppm','co2','outside_co2','ppfd'},'light':{'ppfd_umol_m2_s','ppfd'},'vpd':{'air_vpd_kpa','leaf_vpd_kpa','leaf_vpd'}}
def answer(question, report, state):
    q=normalize(question)
    topics=[k for k,words in GROUPS.items() if any(w in q for w in words)]
    if not topics and any(w in q for w in ('چرا','چطور','بیشتر','بعد')):
        topics=[k for k in state.get('previous_topics',[]) if k in GROUPS]
    keys=set().union(*(KEYS.get(t,set()) for t in topics))
    lines=[]; refs=[]; evidence=[]
    for row in report.get('numeric_interpretation',[]):
        if row.get('metric') in keys:
            lines.append(row['interpretation_fa']); evidence.append(row['metric'])
            if row.get('reference'): refs.append(row['reference'])
    for f in report.get('integrated_reasoning',[]):
        if keys.intersection(f.get('evidence',{})):
            lines.extend([f['mechanism_fa'], 'علت‌های جایگزین: '+ '، '.join(f['alternative_explanations_fa']), f['recommendation_fa'], f['verification_fa']]); evidence.append(f['key'])
    if 'trend' in topics:
        for t in report.get('temporal_analysis',[]):
            if not keys or t['metric'] in keys:
                lines.append(f"{t['metric']}: تغییر {t['delta']:+.2f} در {t['hours']:.2f} ساعت؛ نه پیش‌بینی."); evidence.append(t['metric'])
        if not report.get('temporal_analysis'): lines.append('تاریخچه کافی ثبت نشده است.')
    from .physiology_knowledge import knowledge_answer
    knowledge = knowledge_answer(question, report, state)
    if knowledge is not None:
        lines.extend(knowledge['answer_fa'].splitlines())
        refs.extend(knowledge['references'])
        topics = list(dict.fromkeys(topics + knowledge['topics']))
    if not lines: lines=['برای این پرسش شواهد اختصاصی کافی ندارم. موضوع اقلیمی یا اندازه‌گیری مورد نظر را مشخص کنید.']
    return dict(answer_fa='\n'.join(dict.fromkeys(lines)),topics=topics,topic=topics[0] if len(topics)==1 else None,intent='evidence_retrieval',evidence_source='scientific_report',evidence_ids=evidence,references=list(dict.fromkeys(refs)),automatic_execution=False,actuator_commands=[])


MODEL_TOPICS={
    'water':('آب','تعرق','هیدرولیک','روزنه','vpd','water','stomatal'),
    'carbon':('کربن','فتوسنتز','co2','co₂','carbon'),
    'canopy':('نور','سطح برگ','تاج','میوه','lai','ppfd','light'),
    'energy':('دمای برگ','انرژی','تابش','گرمای محسوس','گرمای نهان','energy'),
    'uncertainty':('خطا','عدم قطعیت','اطمینان','uncertainty'),
    'projection':('آینده','پیش بینی','پیش نگری','روند','forecast'),
    'options':('راهکار','مقایسه','کدام بهتر','سناریو','پارتو','alternative'),
    'calibration':('کالیبراسیون','اعتبارسنجی','میدانی','رقم','پارامتر','calibration'),
}
MODEL_EVIDENCE={
    'water':('transpiration','supply','derived_water_deficit','derived_wue','modeled_leaf_transpiration','modeled_leaf_water_potential','modeled_leaf_wue'),
    'carbon':('assimilation','canopy_assimilation','carbon_supply','carbon_demand','carbon_shortfall','carbon_coverage','modeled_leaf_assimilation'),
    'canopy':('morphology_lai','fruit_density','fruit_load_per_leaf_area','incident_light','transmitted_light','intercepted_light'),
}
MODEL_LABELS={
    'modeled_leaf_transpiration':'تعرق حلگر برگ','modeled_leaf_water_potential':'پتانسیل آب حلگر برگ','modeled_leaf_wue':'کارایی آب حلگر برگ','modeled_leaf_assimilation':'جذب خالص کربن حلگر برگ',
    'transpiration':'تعرق برگ','supply':'عرضه آب','derived_water_deficit':'کسری آب',
    'derived_wue':'کارایی مصرف آب','assimilation':'جذب خالص برگ','canopy_assimilation':'جذب خالص تاج',
    'carbon_supply':'عرضه روزانه کربن','carbon_demand':'تقاضای روزانه کربن','carbon_shortfall':'کسری روزانه کربن',
    'carbon_coverage':'نسبت پوشش تقاضای کربن','morphology_lai':'شاخص سطح برگ','fruit_density':'تعداد میوه در سطح زمین',
    'fruit_load_per_leaf_area':'بار میوه بر سطح برگ','incident_light':'نور ورودی','transmitted_light':'نور عبوری','intercepted_light':'نور حذف‌شده از مسیر عبور'
}

def model_answer(question,report,state):
    from .cross_model_reasoning import get,BASE,DYNAMIC
    q=normalize(question)
    topics=[k for k,words in MODEL_TOPICS.items() if any(normalize(w) in q for w in words)]
    if not topics and any(x in q for x in ('چرا','چطور','بیشتر','بعد','چه اثری')):
        topics=[x for x in state.get('previous_model_topics',[]) if x in MODEL_TOPICS]
    if not topics:return None
    cross=report.get('cross_model_reasoning') or {}
    e=(cross.get('network') or {}).get('evidence',{})
    trace=report.get('scientific_trace') or {}
    lines=[]; ids=[]; missing=[]
    for topic in topics:
        for key in MODEL_EVIDENCE.get(topic,()):
            if key not in e:missing.append(key);continue
            item=e[key]
            lines.append(f"{MODEL_LABELS[key]}: {item['value']:.4g} {item['unit']}"+("؛ تاریخ "+item['history_local_date'] if item.get('history_local_date') else "؛ مدل مشروط"))
            ids.append(key)
    if 'energy' in topics:
        energy=get(report,BASE+'.coupled_energy.solution') or {}
        if energy.get('status')=='converged':
            for key,unit in [('leaf_temp_c','°C'),('net_radiation_w_m2','W/m²'),('sensible_heat_w_m2','W/m²'),('latent_heat_w_m2','W/m²'),('energy_residual_w_m2','W/m²')]:
                lines.append(f"{key}: {energy[key]:.4g} {unit}")
            ids.append('coupled_energy.solution')
        else:missing.append('coupled_energy.solution')
    if 'options' in topics:
        decision=report.get('joint_decision') or {}
        for row in (decision.get('coupled_scenarios') or {}).get('options',[]):
            if row.get('status')=='converged':
                lines.append(f"{row['key']}: جذب {row['assimilation_umol_m2_s']:.3g} µmol/m²/s، تعرق {row['transpiration_mmol_m2_s']:.3g} mmol/m²/s.")
        front=(decision.get('portfolio') or {}).get('front',[])
        if front:lines.append('گزینه‌های غیردومینه‌شده در مدل فیزیکی: '+ '، '.join(front))
        if trace.get('joint_recommendation_blocked'):lines.append('انتخاب قطعی راهکار به دلیل شواهد، عدم قطعیت یا محدودیت حل‌نشده تأیید نشده است.')
    if 'uncertainty' in topics:
        u=report.get('physiology_uncertainty',{})
        for k,b in u.get('measurement_intervals',{}).get('intervals',{}).items():lines.append(f"{k}: {b[0]:.4g} تا {b[1]:.4g}")
        for k,b in u.get('nonlinear_sensitivity',{}).get('ranges',{}).items():
            lines.append(f"حساسیت نمونه‌ای {k}: {b[0]:.4g} تا {b[1]:.4g}؛ حد تضمینی نیست.")
        if not u.get('measurement_intervals',{}).get('intervals') and not u.get('nonlinear_sensitivity',{}).get('ranges'):missing.append('documented_error_bounds')
    if 'projection' in topics:
        f=report.get('physiological_projection') or {}
        if f.get('status')=='conditional_dynamic_projection':
            lines.append('پیش‌نگری مشروط با شرایط آینده واردشده: '+str(f['duration_s']/60)+' دقیقه.')
            lines.append('دمای برگ انتهایی: '+str(round(f['end_state']['leaf_temp_c'],3))+' °C')
        else:missing.append('converged_history_and_future_forcing')
    if 'calibration' in topics:
        calibration=get(report,DYNAMIC+'.crop_physiology') or {}
        lines.append('وضعیت کالیبراسیون: '+str(calibration.get('status','unknown')))
        for item in report.get('field_calibration',[]):
            lines.append(f"برازش {item['model']}: {item['parameter']:.4g} {item['parameter_unit']}؛ خطای RMSE در داده مستقل {item['holdout']['rmse']:.4g} {item['residual_unit']}، تعداد نمونه مستقل {item['holdout']['n']}؛ {'معیار پذیرش احراز شده' if item['holdout_passed'] else 'معیار پذیرش احراز نشده'}؛ {'اعمال شده' if item['applied'] else 'اعمال نشده'}؛ منبع: {item['reference']}.")
        field=report.get('leaf_field_validation') or {}
        for k,v in field.get('checks',{}).items():
            lines.append(f"اعتبارسنجی حلگر برگ، {k}: RMSE {v['rmse']}، سوگیری {v['bias']}، تعداد {v['n']}؛ {'پذیرش' if v['pass'] else 'عدم پذیرش'}.")
        context=calibration.get('documented_crop_context',{})
        consultation=context.get('crop_consultation',{})
        if consultation.get('advice_fa'):lines.append(consultation['advice_fa']+'؛ مرجع: '+str(consultation.get('source')))
        for name in ('crop_dli','rootzone_temperature_profiles'):
            item=context.get(name,{})
            if 'min' in item and 'max' in item:
                lines.append(f"{name}: {item['min']} تا {item['max']}؛ دامنه مرجع عمومی، نه حد اختصاصی رقم؛ {item.get('source')}")
        for k,item in calibration.get('accepted',{}).items():
            lines.append(f"{k}: {item['value']} {item['unit']}؛ مرجع: {item['reference']}")
    if len(topics)>1 or 'water' in topics and 'carbon' in topics:
        lines.extend(cross.get('findings_fa',[]))
    lines.extend(trace.get('conflicts_fa',[]))
    if missing:lines.append('شواهد تکمیلی لازم: '+ '، '.join(dict.fromkeys(missing)))
    return {'answer_fa':'\n'.join(dict.fromkeys(lines)),'model_topics':topics,'evidence_ids':ids,
            'evidence_trace':{k:trace.get('traces',{}).get(k,[]) for k in ids},
            'missing_model_evidence':list(dict.fromkeys(missing)),'conditional_reasoning':True,
            'automatic_execution':False,'actuator_commands':[]}
