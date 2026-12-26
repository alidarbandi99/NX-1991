"""Final evidence-linked report, preserving original scientific ranges."""
from .report_organization import deduplicate
from .dynamic_intelligence import valid
from .scientific_dialogue import LABELS, STATUS

def finalize(result, report):
    reading=result['reading']; physics=result['physics']; review=report.get('decision_intelligence',{})
    lines=report.setdefault('pdf_lines_fa',[])
    lines.append('شواهد اندازه‌گیری و محدودیت تصمیم')
    for key,label,unit in [('air_temp_c','دمای هوا','°C'),('rh_percent','رطوبت نسبی','٪'),('leaf_temp_c','دمای برگ','°C'),('rootzone_temp_c','دمای ریشه','°C'),('rootzone_vwc_percent','رطوبت حجمی بستر','٪'),('co2_ppm','دی‌اکسید کربن','ppm'),('ppfd_umol_m2_s','نور','µmol/m²/s')]:
        value=reading.get(key)
        lines.append(f'{label}: {value:.2f} {unit}' if valid(value) else f'{label}: ثبت نشده')
    vent=report.get('ventilation_intelligence',{})
    if vent.get('available'):
        lines.append(f"اختلاف فشار بخار داخل و بیرون: {vent['vapor_pressure_difference']:+.3f} kPa؛ فقط جهت بالقوه تبادل، نه ظرفیت واقعی تهویه.")
    lines.append('مقایسه مدیریتی همراه با پیش‌شرط و تعارض')
    for d in review.get('decisions',[]):
        lines.append(LABELS.get(d['key'],d['key'])+'؛ '+STATUS.get(d['status'],d['status']))
        for field,prefix in [('support_fa','شواهد: '),('risks_fa','ریسک: '),('requirements_fa','پیش‌شرط: ')]:
            lines.extend(prefix+x for x in d.get(field,[]))
    lines.append('بازبینی پس از اقدام')
    lines.extend(x['purpose_fa'] for x in review.get('verification_plan',[]))
    lines.append('سناریوهای فیزیکی مشروط؛ تغییر فرضی، نه دستور تنظیم تجهیزات')
    for c in report.get('physical_counterfactuals',[]):
        delta=c['change']; state=c['state']
        lines.append(c['title_fa']+'؛ '+('فشار بخار ثابت' if c['assumption']=='constant_vapor_pressure' else 'رطوبت نسبی فرضی')+'؛ '+ '، '.join(f'{k}: {v:+.3f}' for k,v in delta.items())+('؛ شرایط میعان برقرار است.' if state['condensation'] else '؛ شرایط میعان در این فرض برقرار نیست.'))
    from .robust_analysis import enrich
    enrich(result, report)
    from .physiology_knowledge import enrich_report
    report['pdf_lines_fa']=deduplicate(lines)
    enrich_report(result, report)
    from .cross_model_reasoning import analyze as cross_model_analyze
    report['cross_model_reasoning'] = cross_model_analyze(report)
    report['pdf_lines_fa'].extend(report['cross_model_reasoning']['findings_fa'])
    report['pdf_lines_fa']=deduplicate(report['pdf_lines_fa'])
    from .uncertainty import enrich_physiology
    enrich_physiology(result,report)
    from .joint_decision import enrich as joint_enrich
    joint_enrich(report,result)
    from .conditional_projection import enrich as projection_enrich
    projection_enrich(report,result)
    report['report_review']={'missing_measurements':review.get('missing_evidence',[]),'causality_proven':False,'field_validated':False,'automatic_execution':False,'conditional_scenarios':len(report.get('physical_counterfactuals',[]))}
    report["field_calibration"]=(report.get("physiology_input_audit") or {}).get("field_calibration",[])
    for item in report["field_calibration"]:
        report["pdf_lines_fa"].append(f"کالیبراسیون {item['model']}: پارامتر {item['parameter']:.4g} {item['parameter_unit']}؛ RMSE مجموعه مستقل {item['holdout']['rmse']:.4g} {item['residual_unit']}؛ وضعیت {item['status']}؛ منبع {item['observation_origin']}؛ اعمال {item['applied']}.")
    from .field_calibration import validate_leaf_model
    report["leaf_field_validation"]=validate_leaf_model(result)
    field=report["leaf_field_validation"]
    if field.get("checks"):
        report["pdf_lines_fa"].append("اعتبارسنجی مستقل حلگر برگ: "+field["status"]+"؛ منبع "+field["reference"])
        for k,v in field["checks"].items():
            report["pdf_lines_fa"].append(f"{k}: RMSE {v['rmse']}؛ سوگیری {v['bias']}؛ تعداد {v['n']}؛ پذیرش {v['pass']}.")
    report["scientific_trace"]=scientific_trace(report)
    trace=report["scientific_trace"]
    report["report_review"]["scientific_evidence_status"]=trace["status"]
    report["report_review"]["joint_recommendation_blocked"]=trace["joint_recommendation_blocked"]
    if trace["joint_recommendation_blocked"]:
        report["pdf_lines_fa"].append("تصمیم ترکیبی نهایی بدون رفع تعارض‌ها و تعیین حدود عدم قطعیت تأیید نشده است؛ محاسبات مشروط همچنان قابل بررسی هستند.")

    from .cross_model_reasoning import BASE,DYNAMIC,get
    energy=get(report,BASE+'.coupled_energy.solution') or {}
    dynamic=get(report,DYNAMIC) or {}
    calibration=get(report,DYNAMIC+'.crop_physiology') or {}
    report["integrated_science_summary"]={
        "scope":{"zone_id":reading.get("zone_id"),"station_id":reading.get("station_id"),"timestamp":reading.get("timestamp"),"crop":reading.get("crop")},
        "model_status":{"leaf_energy":energy.get("status"),"plant_dynamics":dynamic.get("status"),
            "crop_calibration":calibration.get("status"),"joint_evidence":trace["status"],
            "projection":report.get("physiological_projection",{}).get("status")},
        "evidence_readiness":report.get("cross_model_reasoning",{}).get("readiness",{}),
        "decision_blocked":trace["joint_recommendation_blocked"],"evidence_trace":trace["traces"],
        "numerical_validation":energy.get("numerical_validation"),"field_calibration":report["field_calibration"],"leaf_field_validation":report["leaf_field_validation"],"field_validated":False,
        "automatic_actuator_commands":[]}
    report["pdf_lines_fa"]=deduplicate(report["pdf_lines_fa"])
    from .scenario_review import review as replay, explain, diagnose
    from .physiology_input_bridge import prepare
    inputs,_ = prepare(reading,result.get("light_snapshot"))
    comparison = diagnose(inputs,report,replay(inputs,report))
    report["scenario_review"] = comparison
    from .model_selection import select
    selection = report["model_selection"] = select(inputs, report)
    from .research_context import context
    report["research_context"] = context(inputs, report)
    report["pdf_lines_fa"].extend(selection["lines_fa"])
    report["integrated_science_summary"]["priority"] = comparison["priority"]
    report["integrated_science_summary"]["decision_blocked"] = comparison["joint_blocked"]
    if comparison["scenarios"] or comparison["priority"]:
        report["pdf_lines_fa"].extend(explain(comparison))
    loop=get(report,BASE+".plant_air_projection") or {}
    report["integrated_science_summary"]["model_status"]["plant_air_feedback"]=loop.get("status")
    if loop.get("forecast_valid"):
        air=loop["final"]
        report["pdf_lines_fa"].append(
            f"پیش‌بینی مشروط با بازخورد گیاه و هوای گلخانه در {loop['duration_s']:g} ثانیه، "
            f"دمای هوا {air['air_temp_c']:.2f} °C، رطوبت {air['rh_percent']:.2f}٪ و CO₂ برابر {air['co2_ppm']:.1f} ppm. "
            f"تعرق جمعیت گیاهان در این بازه {loop['transpiration_kg']:.4f} کیلوگرم است.")
    if inputs.get("dynamic_fit"):
        from .field_calibration import fit_dynamic
        fit = fit_dynamic(inputs,inputs["dynamic_fit"])
        report["dynamic_fit"] = fit
        for key,error in (fit.get("holdout") or {}).items():
            report["pdf_lines_fa"].append(f"برازش {key} در داده کنارگذاشته‌شده، RMSE {error['rmse']:.4g}، MAE {error['mae']:.4g}، Bias {error['bias']:+.4g}")
    return report


def scientific_trace(report):
    """Trace each conclusion to evidence leaves and identify unusable paths."""
    from math import isfinite
    cross=report.get('cross_model_reasoning') or {}
    network=cross.get('network') or {}
    evidence=network.get('evidence') or {}
    traces={}; issues=[]
    def visit(k,path):
        if k in path:raise ValueError('cycle')
        item=evidence.get(k)
        if not isinstance(item,dict):raise ValueError('missing:'+k)
        value=item.get('value')
        if not isinstance(value,(int,float)) or isinstance(value,bool) or not isfinite(value):
            raise ValueError('invalid:'+k)
        if not item.get('unit'):raise ValueError('unit:'+k)
        parents=item.get('dependencies',[])
        if not parents:
            if not item.get('source'):raise ValueError('source:'+k)
            return [k]
        return list(dict.fromkeys(x for dep in parents for x in visit(dep,path|{k})))
    for k in evidence:
        try:traces[k]=visit(k,set())
        except ValueError as exc:issues.append({'evidence':k,'reason':str(exc)})
    uncertainty=report.get('physiology_uncertainty') or {}
    limits=(uncertainty.get('measurement_intervals') or {}).get('deficit_class','unknown')
    conflicts=list(network.get('conflicts_fa',[]))
    joint=report.get('joint_decision') or {}
    energy=joint.get('coupled_scenarios') or {}
    return dict(status='conflicting_evidence' if conflicts or issues else
                'conditional_joint_evidence' if cross.get('joint_evidence_consistent') else 'partial_evidence',
                traces=traces,issues=issues,conflicts_fa=conflicts,missing=network.get('missing',[]),
                hydraulic_uncertainty=limits,
                joint_recommendation_blocked=bool(conflicts or issues or joint.get('blocked') or (report.get('leaf_field_validation') or {}).get('status') in ('holdout_failed','conflicting_inputs','scope_mismatch_or_future_data','calibration_validation_group_overlap','calibration_after_validation_cutoff') or bool((uncertainty.get('coupled_ensemble') or {}).get('failures')) or limits in ('unknown','boundary_overlap') or not energy.get('hydraulic_limit_in_objectives')),
                field_validated=False,automatic_control=False)

