"""Independent climate reasoning: bounded measurement uncertainty and conditional causal paths.
No learned weights, actuator commands, or invented crop targets.
"""
from .climate import _svp

REFERENCE='https://www.fao.org/4/x0490e/x0490e07.htm'

def leaf_vpd_interval(air, rh, leaf, errors):
    """Worst-case interval under explicitly supplied absolute sensor error bounds."""
    a=errors.get('air_temp_c',0); h=errors.get('rh_percent',0); l=errors.get('leaf_temp_c',0)
    amin,amax=max(-40,air-a),min(70,air+a)
    lmin,lmax=max(-40,leaf-l),min(70,leaf+l)
    return (_svp(lmin)-_svp(amax)*min(100,rh+h)/100,
            _svp(lmax)-_svp(amin)*max(0,rh-h)/100)

def membership(value, low, high):
    """Engineering fuzzy shoulder membership, not calibrated biological risk."""
    width=high-low
    if width<=0: raise ValueError('invalid range')
    below=min(1.,max(0.,(low-value)/width)); above=min(1.,max(0.,(value-high)/width))
    return {'below':below,'within':1-max(below,above),'above':above}

def analyze_hybrid(r, rows, light, actions):
    findings=[]; paths=[]; suppressed=[]
    def add(code, priority, text, advice, chain, evidence):
        paths.append({'code':code,'conditional_path':chain,'evidence':evidence,'causality_confirmed':False})
        findings.append(dict(code=code,priority=priority,interpretation_fa=text,recommendation_fa=advice,evidence=evidence,reference=REFERENCE))
    by={x['metric']:x for x in rows}; errors=r.sensor_error_bounds or {}
    interval=None; state='unknown'
    if r.leaf_temp_c is not None and all(k in errors for k in ('air_temp_c','rh_percent','leaf_temp_c')):
        interval=leaf_vpd_interval(r.air_temp_c,r.rh_percent,r.leaf_temp_c,errors)
        state='possible' if interval[0]<=0<interval[1] else 'supported' if interval[1]<=0 else 'excluded_within_bounds'
        if interval[0]<=0:
            add('bounded_condensation_risk',1,'با لحاظ حدود خطای حسگر، میعان سطح برگ قابل رد نیست.','دمای سردترین برگ و صحت حسگر بررسی شود؛ افزایش رطوبت فعلاً تأیید نمی‌شود.',['sensor_bounds','leaf_vpd_interval','condensation_screen'],{'interval_kpa':interval,'state':state})
    root=by.get('rootzone_temp_c'); wet=by.get('rootzone_vwc_percent'); vpd=by.get('leaf_vpd_kpa')
    if root and root['status']=='below' and vpd and vpd['status']=='above':
        add('root_supply_demand_mismatch',2,'ریشه سرد همراه با تقاضای تبخیری بالاتر از مرجع برگ ثبت شده است؛ عدم تعادل عرضه و تقاضای آب محتمل است.','ابتدا دمای ریشه، وضعیت آب بستر و پاسخ گیاه بررسی شود؛ افزایش خودکار آبیاری موجه نیست.',['cold_root','possible_reduced_water_uptake','high_leaf_vpd','possible_water_stress'],{'root':root['value'],'leaf_vpd':vpd['value']})
    if wet and wet['status']=='below' and vpd and vpd['status']=='above':
        add('dry_root_high_demand',2,'رطوبت بستر کمتر از مرجع و VPD برگ بالاتر از مرجع است؛ خطر محدودیت آب افزایش می‌یابد.','صحت مرجع بستر، توزیع آب و پاسخ گیاه بررسی شود.',['low_substrate_water','high_evaporative_demand','possible_water_stress'],{'vwc':wet['value'],'leaf_vpd':vpd['value']})
    if r.outside_temp_c is not None and r.outside_rh_percent is not None and r.outside_temp_c>=-40:
        delta=_svp(r.air_temp_c)*r.rh_percent/100-_svp(r.outside_temp_c)*r.outside_rh_percent/100
        if delta>0 and r.outside_temp_c>r.air_temp_c:
            add('dry_hot_ventilation_tradeoff',2,'هوای بیرون فشار بخار کمتر ولی دمای بالاتر دارد؛ تهویه ممکن است رطوبت را کاهش دهد و همزمان بار گرمایی را افزایش دهد.','دما و رطوبت برگ پس از تغییر تهویه پایش شود.',['outside_drier','outside_hotter','competing_ventilation_effects'],{'vapor_pressure_delta_kpa':delta,'temperature_delta_c':r.outside_temp_c-r.air_temp_c})
    kept=[]
    for a in actions:
        if a.get('metric')=='rh_percent' and a.get('adjustment',0)>0 and interval is not None:
            target_interval=leaf_vpd_interval(r.air_temp_c,a['target'],r.leaf_temp_c,errors)
            if target_interval[0]<=0:
                suppressed.append({'action':a,'reason':'target_condensation_not_excluded','target_interval_kpa':target_interval}); continue
        kept.append(a)
    return findings,kept,{'architecture':'hybrid_scientific_v844','fuzzy_memberships':[{'metric':x['metric'],'membership':membership(x['value'],x['min'],x['max']),'reference':x.get('reference')} for x in rows if x['max']>x['min']], 'membership_semantics':'engineering shoulders; not physiological probability','causal_paths':paths,'leaf_vpd_interval_kpa':interval,'condensation_uncertainty':state,'sensor_bounds_complete':interval is not None,'suppressed_actions':suppressed,'limitations':['snapshot only','causal hypotheses not confirmed','no calibrated biological membership functions']}
