"""Bounded continuation of measured trends; no biological forecast."""
from math import isfinite
from .expert_report import METRICS

BOUNDS = {'rh_percent': (0,100), 'outside_rh_percent': (0,100), 'rootzone_vwc_percent': (0,100), 'co2_ppm': (0,10000), 'outside_co2_ppm': (0,10000), 'ppfd_umol_m2_s': (0,10000), 'air_temp_c': (-40,70), 'outside_temp_c': (-40,70), 'leaf_temp_c': (-40,70), 'rootzone_temp_c': (-40,70)}

def valid(x):
    return isinstance(x,(int,float)) and not isinstance(x,bool) and isfinite(x)

def project(rows,horizon_hours=0.25):
    if not valid(horizon_hours) or not 0<horizon_hours<=1:
        raise ValueError('horizon outside local scope')
    out=[]
    for r in rows:
        key=r.get('metric'); rate=r.get('rate_per_hour'); hours=r.get('hours'); count=r.get('count'); last=r.get('last_value'); gap=r.get('max_gap_hours'); age=r.get('age_hours')
        if key not in BOUNDS or not all(valid(x) for x in (rate,hours,count,last,gap,age)): continue
        if count<3 or hours<horizon_hours or not 0<gap<=0.25 or age!=0: continue
        delta=rate*horizon_hours; end=last+delta
        lo,hi=BOUNDS[key]
        if not isfinite(end) or not lo<=last<=hi or not lo<=end<=hi: continue
        out.append(dict(metric=key,conditional_delta=delta,conditional_value=end,horizon_hours=horizon_hours,uncertainty=None,assumption='unchanged observed mean rate',field_validated=False))
    return out

def physiological_projection(result,report):
    """Continue the existing dynamic solution only under explicit future forcing."""
    from .cross_model_reasoning import get,DYNAMIC
    from .physiology_input_bridge import prepare
    from .crop_physiology import analyze as crop_analyze,prepare as crop_prepare
    from .coupled_dynamic import _solve_dynamic
    history = get(report,DYNAMIC) or {}
    forcing=result['reading'].get('coupled_future_forcing')
    empty={'automatic_control':False,'field_validated':False,'hypothetical':True}
    if not forcing:
        return dict(empty,status='future_forcing_required')
    if history.get('status')!='converged' or not history.get('rows') or not history.get('summary'):
        return dict(empty,status='converged_history_required')
    data,audit=prepare(result['reading'],result.get('light_snapshot'))
    if audit['conflicts']:
        return dict(empty,status='conflicting_inputs')
    crop=crop_analyze(data)
    data=crop_prepare(data,crop)
    p=dict(data.get('coupled_dynamic_parameters') or {})
    if not p or crop.get('conflicts'):
        return dict(empty,status='calibration_conflict_or_missing')
    end=history['rows'][-1]['time_s']
    cursor=end
    duration=0
    for f in forcing:
        if not valid(f.get('start_time_s')) or abs(f['start_time_s']-cursor)>1e-6 or not valid(f.get('duration_s')) or f['duration_s']<=0:
            return dict(empty,status='future_forcing_gap')
        duration+=f['duration_s']; cursor+=f['duration_s']
    if duration>3600:
        return dict(empty,status='outside_one_hour_horizon')
    p['initial_psi']=history['summary']['final_psi_mpa']
    p['initial_gs']=history['summary']['final_gs']
    solved=_solve_dynamic(dict(data,coupled_dynamic_parameters=p,coupled_dynamic_history=forcing,_continued_state=history["rows"][-1]))
    if solved['status']!='converged':
        return dict(empty,status='conditional_solver_failed',model_status=solved['status'],errors=solved.get('errors',[]))
    last=solved['rows'][-1]
    return dict(empty,status='conditional_dynamic_projection',start_time_s=end,duration_s=duration,
        summary=solved['summary'],end_state={k:last.get(k) for k in ('leaf_temp_c','leaf_vpd_kpa','assimilation_umol_m2_s','gs_mol_m2_s','ci_ppm','cc_ppm','stress_memory','growth_g_c','damage','energy_residual_w_m2')},
        assumptions='explicit future forcing; initial state from converged history; no extrapolated sensor data')


def enrich(report,result=None):
    rows=project(report.get('temporal_analysis',[]))
    report['conditional_projection']=rows
    if result is not None:
        report['physiological_projection']=physiological_projection(result,report)
    lines=report.setdefault('pdf_lines_fa',[])
    additions=['ادامه خطی مشروط روند: عدم قطعیت پیش‌بینی نامشخص است؛ تغییر شرایط یا پاسخ گیاه مدل نشده است.']
    if not rows: additions.append('داده پیوسته و به‌روز کافی برای برون‌یابی معتبر موجود نیست.')
    for r in rows:
        name,unit=METRICS[r['metric']]
        additions.append(f"{name}: تغییر مشروط {r['conditional_delta']:+.3g} {unit} در {r['horizon_hours']} ساعت؛ مقدار مشروط {r['conditional_value']:.3g} {unit}.")
    dynamic=report.get('physiological_projection') or {}
    if dynamic.get('status')=='conditional_dynamic_projection':
        end=dynamic['end_state']
        additions.append(f"پیش‌نگری مشروط پویای گیاه در {dynamic['duration_s']/60:.1f} دقیقه: دمای برگ {end['leaf_temp_c']:.2f} °C و جذب کربن {end['assimilation_umol_m2_s']:.3g} µmol/m²/s؛ بر مبنای شرایط آینده واردشده.")
    elif dynamic and dynamic.get('status')!='future_forcing_required':
        additions.append('پیش‌نگری پویای معتبر در دسترس نیست: '+dynamic['status'])
    lines.extend(x for x in additions if x not in lines)
    return report
