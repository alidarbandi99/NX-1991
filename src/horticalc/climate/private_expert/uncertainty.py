from .computation import number

def interval(value,error):
    if value is None or error is None: return None
    value,error=number(value),number(error)
    if error<0: raise ValueError('negative uncertainty')
    return value-error,value+error

def divide(a,b):
    if a is None or b is None or b[0]<=0<=b[1]: return None
    v=[x/y for x in a for y in b]; return min(v),max(v)

def classify(bounds,threshold):
    if bounds is None: return 'unknown'
    return 'above' if bounds[0]>threshold else 'below' if bounds[1]<threshold else 'overlap'


# CL002: bounded sensor uncertainty
from ..climate import vapor_pressure_deficits

def vpd_sensor_bounds(
    air, rh, leaf, air_error, rh_error, leaf_error
):
    a = interval(air, air_error)
    h = interval(rh, rh_error)
    l = interval(leaf, leaf_error)

    if a is None or h is None:
        return None

    if not 0 <= rh <= 100:
        raise ValueError("Invalid RH")

    h = max(0, h[0]), min(100, h[1])

    if a[0] < -40 or a[1] > 70:
        raise ValueError("Air interval outside domain")

    if l is not None and (
        l[0] < -40 or l[1] > 70
    ):
        raise ValueError("Leaf interval outside domain")

    values = [
        vapor_pressure_deficits(t, r)
        for t in a for r in h
    ]

    actual = [v[0] for v in values]
    avpd = [v[1] for v in values]

    result = {
        "actual_vapor_pressure_kpa": (
            min(actual), max(actual)
        ),
        "air_vpd_kpa": (
            min(avpd), max(avpd)
        ),
        "leaf_vpd_kpa": None,
        "condensation_status": "unknown"
    }

    if l is not None:
        lvpd = [
            vapor_pressure_deficits(t, r, lt)[2]
            for t in a for r in h for lt in l
        ]

        low, high = min(lvpd), max(lvpd)
        result["leaf_vpd_kpa"] = low, high

        result["condensation_status"] = (
            "within_condensation_domain"
            if high <= 0 else
            "outside_condensation_domain"
            if low > 0 else
            "uncertain_boundary"
        )

    return result


def physiological_intervals(result,report):
    """Propagate documented absolute measurement errors through leaf fluxes.

    Rectangular bounds are conservative under independent ranges, not probability.
    Missing error bounds are unknown, never silently zero.
    """
    from math import isfinite
    from .cross_model_reasoning import BASE,get
    from .hydraulic_stomatal_coupling import total_conductance
    r=result['reading']; errors=r.get('physiology_error_bounds') or {}
    from .physiology_input_bridge import prepare
    prepared,_=prepare(r,result.get('light_snapshot'))
    raw=prepared.get('hydraulic_stomatal_inputs') or {}
    b={}; missing=[]; invalid=[]
    def bounded(key,measurement,lo,hi):
        v=raw.get(measurement)
        e=errors.get(key)
        if v is None or e is None:
            missing.append(key);return None
        bounds=interval(v,e)
        if not lo<=bounds[0]<=bounds[1]<=hi:
            invalid.append(key);return None
        return bounds
    gs=bounded('stomatal_water_conductance_mol_m2_s','stomatal_water_conductance_mol_m2_s',0,10)
    gb=bounded('boundary_water_conductance_mol_m2_s','boundary_water_conductance_mol_m2_s',1e-8,100)
    pressure=bounded('air_pressure_kpa','atmospheric_pressure_kpa',30,120)
    k=bounded('hydraulic_conductance_mmol_m2_s_mpa','hydraulic_conductance_mmol_m2_s_mpa',0,10000)
    root=bounded('root_water_potential_mpa','root_water_potential_mpa',-20,2)
    leaf=bounded('leaf_water_potential_mpa','leaf_water_potential_mpa',-20,2)
    assimilation=bounded('net_assimilation_umol_m2_s','net_assimilation_umol_m2_s',-200,200)
    vpd=(report.get('measurement_robustness',{}).get('bounds') or {}).get('leaf_vpd_kpa')
    if vpd is None: missing.append('leaf_vpd_sensor_bounds')
    if None not in (gs,gb,pressure,vpd):
        g=[total_conductance(gs[i],gb[i]) for i in (0,1)]
        b['transpiration_mmol_m2_s']=[1000*g[0]*max(0,vpd[0])/pressure[1],1000*g[1]*max(0,vpd[1])/pressure[0]]
    if None not in (k,root,leaf):
        b['supply_mmol_m2_s']=[k[0]*max(0,root[0]-leaf[1]),k[1]*max(0,root[1]-leaf[0])]
    if 'transpiration_mmol_m2_s' in b and 'supply_mmol_m2_s' in b:
        d=b['transpiration_mmol_m2_s']; s=b['supply_mmol_m2_s']
        b['deficit_mmol_m2_s']=[max(0,d[0]-s[1]),max(0,d[1]-s[0])]
    if assimilation is not None and 'transpiration_mmol_m2_s' in b:
        wue=divide(assimilation,b['transpiration_mmol_m2_s'])
        if wue is not None:b['wue_umol_mmol']=list(wue)
    return dict(status='bounded' if b else 'insufficient_error_bounds',intervals=b,missing=missing,invalid=invalid,
                deficit_class=('deficit_robust' if b['deficit_mmol_m2_s'][0]>0 else
                    'no_deficit_within_bounds' if b['deficit_mmol_m2_s'][1]==0 else 'boundary_overlap') if 'deficit_mmol_m2_s' in b else 'unknown',
                method='monotone_interval_arithmetic',automatic_control=False)


def sampled_leaf_uncertainty(result,report):
    """Joint corner sensitivity of the nonlinear energy solver, not guaranteed extrema."""
    from itertools import product
    from .cross_model_reasoning import BASE,get
    from .physiology_input_bridge import prepare
    from .coupled_energy import solve_energy
    base=get(report,BASE+'.coupled_energy.solution') or {}
    if base.get('status')!='converged':
        return {'status':'baseline_unavailable'}
    data,audit=prepare(result['reading'],result.get('light_snapshot'))
    if audit['conflicts']:return {'status':'conflicting_inputs'}
    r=result['reading']; sensor=r.get('sensor_error_bounds') or {}; advanced=r.get('physiology_error_bounds') or {}
    errors={k:v for k,v in {**sensor,**advanced}.items()
            if k in ('air_temp_c','rh_percent','co2_ppm','ppfd_umol_m2_s') and v>0}
    # Propagate hydraulic and boundary inputs in the energy model too, without
    # conflating the measured stomatal conductance with the endogenous solution.
    for source,target in (('air_pressure_kpa','air_pressure_kpa'),
        ('boundary_water_conductance_mol_m2_s','boundary_conductance_water_mol_m2_s'),
        ('hydraulic_conductance_mmol_m2_s_mpa','hydraulic_conductance_mmol_m2_s_mpa'),
        ('root_water_potential_mpa','root_water_potential_mpa')):
        if advanced.get(source,0)>0 and data.get(target) is not None:
            errors[target]=advanced[source]
    from .crop_physiology import analyze as crop_analyze
    calibration=crop_analyze(data)
    calibrated=calibration.get('accepted',{})
    links={}
    for name,value,activation in (('vcmax','vcmax25','ha_vcmax'),('jmax','jmax25','ha_jmax'),('kc','kc25','ha_kc'),
        ('ko','ko25','ha_ko'),('gamma_star','gamma25','ha_gamma'),('rd','rd25','ha_rd')):
        links[value]=('temperature_parameter_bank',name,'value_25c')
        links[activation]=('temperature_parameter_bank',name,'activation_energy_j_mol')
    for key,target in (('oxygen','oxygen_mmol_mol'),('alpha','effective_quantum_yield'),('theta','electron_transport_curvature'),
        ('g0','medlyn_g0'),('g1','medlyn_g1'),('psi50_stomata','stomatal_psi50_mpa'),('psi_slope','stomatal_psi_slope_per_mpa')):
        links[key]=(target,)
    omitted=[]
    def find(path):
        value=data
        for key in path:
            if not isinstance(value,dict):return None
            value=value.get(key)
        return value
    for key,item in calibrated.items():
        error=item.get('absolute_error')
        if not isinstance(error,(int,float)) or error<=0:continue
        path=links.get(key)
        if path is None or find(path)!=item['value']:
            omitted.append(key);continue
        errors['.'.join(path)]=error
    if not errors:return {'status':'no_declared_variable_errors','unpropagated_calibration_errors':omitted}
    # Bound computational work without silently treating unexamined dimensions as certain.
    intervals={}
    limits={'air_temp_c':(-40,70),'rh_percent':(0,100),'co2_ppm':(0,10000),'ppfd_umol_m2_s':(0,10000),
      'effective_quantum_yield':(0,1),'electron_transport_curvature':(1e-12,1),'stomatal_psi50_mpa':(-20,-1e-12),'root_water_potential_mpa':(-20,2),'air_pressure_kpa':(30,120),'boundary_conductance_water_mol_m2_s':(1e-8,100),'hydraulic_conductance_mmol_m2_s_mpa':(1e-8,10000)}
    for k,error in errors.items():
        v=find(k.split('.')); lo,hi=limits.get(k,(0,float('inf')))
        if v is None or not lo<=v-error<=v+error<=hi:
            return {'status':'input_interval_outside_domain','field':k}
        intervals[k]=(v-error,v+error)
    from copy import deepcopy
    points=[]; failures=[]
    # Full joint corners are affordable for <=3 axes. For more axes use
    # individually varied endpoints plus two joint extremes, explicitly labeled.
    # No dropped parameter is silently treated as certain.
    if len(intervals)<=3:
        samples=[dict(zip(intervals,values)) for values in product(*intervals.values())]
        design='full_corners'
    else:
        samples=[{k:v} for k,ends in intervals.items() for v in ends]
        samples.extend({k:ends[i] for k,ends in intervals.items()} for i in (0,1))
        design='marginal_endpoints_and_two_joint_extremes'
        if len(samples)>40:
            return {'status':'sampling_budget_exceeded','requested_dimensions':sorted(errors),'unpropagated_calibration_errors':omitted}
    for sample in samples:
        adjusted=deepcopy(data)
        for key,value in sample.items():
            path=key.split('.');node=adjusted
            for part in path[:-1]:node=node[part]
            node[path[-1]]=value
        s=solve_energy(adjusted)
        if s.get('status')!='converged':
            failures.append({'inputs':sample,'status':s.get('status')});continue
        p=s['physiology']
        points.append({'leaf_temp_c':s['leaf_temp_c'],
            **{k:p[k] for k in ('assimilation_umol_m2_s','transpiration_mmol_m2_s','gs_water_mol_m2_s','leaf_water_potential_mpa')}})
    p=base['physiology']
    points.append({'leaf_temp_c':base['leaf_temp_c'],**{k:p[k] for k in ('assimilation_umol_m2_s','transpiration_mmol_m2_s','gs_water_mol_m2_s','leaf_water_potential_mpa')}})
    ranges={k:[min(x[k] for x in points),max(x[k] for x in points)] for k in points[0] if all(x[k] is not None for x in points)}
    return dict(status='partial_corner_sample' if failures else 'sampled_corners' if design=='full_corners' else 'sampled_marginal_and_joint_extremes',ranges=ranges,design=design,
                varied_inputs=intervals,failed=failures,successful_samples=len(points),
                guaranteed_bounds=False,probability_model=False,unpropagated_calibration_errors=omitted,automatic_control=False)


def enrich_physiology(result,report):
    bounds=physiological_intervals(result,report)
    sample=sampled_leaf_uncertainty(result,report)
    report['physiology_uncertainty']={'measurement_intervals':bounds,'nonlinear_sensitivity':sample,
        'calibration_uncertainty_complete':False,'automatic_control':False}
    lines=report.setdefault('pdf_lines_fa',[])
    for key,v in bounds['intervals'].items():
        lines.append(f"بازه انتشار خطای اندازه‌گیری {key}: {v[0]:.4g} تا {v[1]:.4g}؛ مشروط به حدود ورودی.")
    for key,v in sample.get('ranges',{}).items():
        lines.append(f"حساسیت نمونه‌ای {key}: {v[0]:.4g} تا {v[1]:.4g}؛ نه حد تضمین‌شده.")
    if sample.get('failed'):lines.append('بخشی از نمونه‌های عدم قطعیت همگرا نشدند؛ تصمیم مقاوم تأیید نشده است.')
    return report
