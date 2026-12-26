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
    from .physiology_input_bridge import prepare
    inputs,audit=prepare(result["reading"],result.get("light_snapshot"))
    ensemble = {"status":"conflicting_inputs"} if audit.get("conflicts") else coupled_ensemble(inputs,report)
    report["physiology_uncertainty"]["coupled_ensemble"] = ensemble
    lines=report.setdefault('pdf_lines_fa',[])
    if ensemble.get("ranges"):
        lines.append("انتشار مشترک خطاهای اعلام‌شده در مدل‌های هم‌بسته؛ بازه‌ها نمونه‌ای هستند و توزیع احتمال محسوب نمی‌شوند.")
        for model,items in (ensemble.get("combined_uncertainty") or {}).get("models",{}).items():
            for key in ("assimilation_umol_m2_s","leaf_temp_c","net_carbon_g_plant","transpiration_g_plant"):
                if key in items:
                    lines.append(f"{model} / {key}: ±{items[key]['half_width']:.4g}؛ بیشترین سهم خطا: {items[key]['dominant_group']}")
        for model,ranges in ensemble["ranges"].items():
            for key in ("assimilation_umol_m2_s","leaf_temp_c","transpiration_g_plant","net_carbon_g_plant","transpiration_mmol_m2_s"):
                if key in ranges:
                    lo,hi=ranges[key]
                    lines.append(f"{model} / {key}: {lo:.4g} تا {hi:.4g}")
    if ensemble.get("failures"):
        lines.append("برخی سناریوهای مشترک خطا همگرا نشدند؛ دامنه قابل اتکا کامل نیست.")
    for key,v in bounds['intervals'].items():
        lines.append(f"بازه انتشار خطای اندازه‌گیری {key}: {v[0]:.4g} تا {v[1]:.4g}؛ مشروط به حدود ورودی.")
    for key,v in sample.get('ranges',{}).items():
        lines.append(f"حساسیت نمونه‌ای {key}: {v[0]:.4g} تا {v[1]:.4g}؛ نه حد تضمین‌شده.")
    if sample.get('failed'):lines.append('بخشی از نمونه‌های عدم قطعیت همگرا نشدند؛ تصمیم مقاوم تأیید نشده است.')
    return report



def correlated_combination(groups, declared, impacts):
    """First-order combination sqrt(s' R s) of per-group output sensitivities.

    s is half the difference of the mean output at +1 and -1 of a group, using
    factorial or single-group designs. Result carries the same coverage as the
    declared absolute errors; it is not a probability interval.
    """
    from math import isfinite, sqrt
    n=len(groups)
    R=[[float(i==j) for j in range(n)] for i in range(n)]
    seen=set()
    for item in declared or []:
        try:
            a,b=(groups.index(g) for g in item["groups"])
            rho=float(item["rho"])
        except (KeyError,TypeError,ValueError):
            return {"status":"invalid_correlation"}
        pair=frozenset((a,b))
        if a==b or pair in seen or not isfinite(rho) or not -1<=rho<=1:
            return {"status":"invalid_correlation"}
        seen.add(pair)
        R[a][b]=R[b][a]=rho
    # Cholesky with zero pivots allowed: rejects non positive semidefinite R.
    L=[[0.0]*n for _ in range(n)]
    for i in range(n):
        for j in range(i+1):
            v=R[i][j]-sum(L[i][k]*L[j][k] for k in range(j))
            if i==j:
                if v<-1e-9:
                    return {"status":"correlation_not_positive_semidefinite"}
                L[i][i]=sqrt(max(v,0.0))
            elif L[j][j]>1e-9:
                L[i][j]=v/L[j][j]
            elif abs(v)>1e-7:
                return {"status":"correlation_not_positive_semidefinite"}
    out={}
    for model,variables in impacts.items():
        for key,rows in variables.items():
            s=[]
            for g in groups:
                sides=[[r["delta"] for r in rows if r["design"].get(g,0)==sign] for sign in (1,-1)]
                if not all(sides):
                    break
                s.append((sum(sides[0])/len(sides[0])-sum(sides[1])/len(sides[1]))/2)
            if len(s)!=n:
                continue
            variance=max(0.0,sum(s[i]*R[i][j]*s[j] for i in range(n) for j in range(n)))
            dominant=max(range(n),key=lambda i:abs(s[i]))
            out.setdefault(model,{})[key]={"half_width":sqrt(variance),
                "group_effects":dict(zip(groups,s)),"dominant_group":groups[dominant]}
    return {"status":"combined" if out else "not_available","method":"first_order_correlated",
            "declared_correlations":len(seen),"models":out,"probability_model":False}


def coupled_ensemble(data, report):
    """Propagate declared joint perturbations through the same production
    solvers. Offsets are bounded scenarios, not a probability distribution.

    Each axis provides a documented absolute error and a signed group loading.
    Axes sharing a group are perturbed together; separate groups are varied
    separately as well as jointly. A history axis affects all forcing rows
    (systematic sensor bias), not a current snapshot measurement.
    """
    from copy import deepcopy
    from math import ceil, isfinite
    from itertools import product
    from .cross_model_reasoning import BASE,DYNAMIC,get,numeric
    from .coupled_dynamic import _solve_dynamic
    from .coupled_energy import solve_energy
    from .canopy_physiology import solve_canopy, greenhouse_inputs
    from .greenhouse_thermodynamics import solve as solve_thermal, plant_air_projection
    cfg=data.get("coupled_uncertainty_inputs")
    if not isinstance(cfg,dict):
        return {"status":"not_declared"}
    axes=cfg.get("axes")
    if not isinstance(axes,list) or not 1<=len(axes)<=12 or not str(cfg.get("reference") or "").strip():
        return {"status":"invalid_uncertainty_configuration"}
    allowed_history={"air_temp_c","rh_percent","co2_ppm","ppfd","pressure_kpa","gbw",
                     "soil_psi_mpa","rootzone_temp_c","absorbed_shortwave_w_m2","incident_longwave_w_m2"}
    from .coupled_dynamic import PARAMETERS
    allowed_params=(set(PARAMETERS)-{"max_step_s","max_interval_s","leaf_temp_min_c","leaf_temp_max_c","psi_min","psi_max","ci_upper_ppm"})|{"gm","initial_gs","damage_rate_s","repair_rate_s","memory_tau_s",
                  "root_width_c","root_optimum_c","extinction_k","tpu","sink_feedback_half_saturation_g_c",
                  "sink_feedback_min_fraction","vegetative_demand","fruit_demand","transport_g_c_day",
                  "memory_recovery_tau_s","xylem_psi50_mpa","xylem_slope_per_mpa","xylem_repair_tau_s",
                  "vegetative_growth_psi50_mpa","vegetative_growth_psi_slope_per_mpa",
                  "fruit_growth_psi50_mpa","fruit_growth_psi_slope_per_mpa",
                  "growth_carbon_yield","rootzone_volume_l_plant","rootzone_field_capacity_percent"}
    allowed_snapshot={"air_temp_c","rh_percent","co2_ppm","ppfd_umol_m2_s","air_pressure_kpa",
                      "root_water_potential_mpa","absorbed_shortwave_w_m2","incident_longwave_w_m2",
                      "boundary_conductance_water_mol_m2_s","hydraulic_conductance_mmol_m2_s_mpa",
                      "direct_ppfd_horizontal","diffuse_ppfd_horizontal","leaf_area_index","outside_temp_c","outside_rh_percent",
                      "outside_co2_ppm","greenhouse_air_exchange_m3_s","net_absorbed_solar_w","heating_delivered_w"}
    specs=[]; seen=set()
    for axis in axes:
        if not isinstance(axis,dict):
            return {"status":"invalid_axis"}
        kind,key=axis.get("scope"),axis.get("field")
        error=axis.get("absolute_error")
        group=axis.get("group")
        direction=axis.get("direction",1)
        if not isinstance(kind,str) or not isinstance(key,str) or not isinstance(group,str) or not group or len(group)>80 or (kind,key) in seen or not numeric(error) or error<=0 or type(direction) is not int or direction not in (-1,1):
            return {"status":"invalid_axis"}
        allowed={"snapshot":allowed_snapshot,"history":allowed_history,"parameter":allowed_params}
        if kind not in allowed or key not in allowed[kind]:
            return {"status":"unsupported_axis","field":key}
        vals=([data.get(key)] if kind=="snapshot" else
            [(data.get("coupled_dynamic_parameters") or {}).get(key)] if kind=="parameter" else
            [r.get(key) for r in data.get("coupled_dynamic_history") or []])
        if not vals or not all(numeric(v) for v in vals):
            return {"status":"axis_not_measured","field":key,"scope":kind}
        seen.add((kind,key));specs.append((kind,key,error,group,direction))
    groups=list(dict.fromkeys(x[3] for x in specs))
    if len(groups)<=3:
        designs=[dict(zip(groups,v)) for v in product((-1,1),repeat=len(groups))]
    else:
        designs=[{g:s} for g in groups for s in (-1,1)]
        designs.extend({g:s for g in groups} for s in (-1,1))
    # Bound total numerical work without silently dropping uncertainty axes.
    p=data.get("coupled_dynamic_parameters") or {}
    history=data.get("coupled_dynamic_history") or []
    dynamic_base=get(report,DYNAMIC) or {}
    energy_base=get(report,BASE+".coupled_energy.solution") or {}
    canopy_base=get(report,BASE+".canopy_physiology.solution") or {}
    thermal_base=get(report,BASE+".greenhouse_thermodynamics.solution") or {}
    feedback_base=get(report,BASE+".plant_air_projection") or {}
    sources=get(report,BASE+".dynamic_flux_sources") or {}
    run_dynamic=dynamic_base.get("status")=="converged" and any(k in ("history","parameter") for k,*_ in specs)
    run_snapshot=any(k=="snapshot" for k,*_ in specs)
    if run_dynamic:
        accepted=(dynamic_base.get("step_convergence") or {}).get("accepted_max_step_s")
        if numeric(accepted) and accepted>0:
            if sum(ceil(r["duration_s"]/accepted) for r in history)*len(designs)<=2400:
                p=dict(p,max_step_s=accepted)
                data=dict(data,coupled_dynamic_parameters=p)
            else:
                # Too costly on the refined grid: rebase on the declared step.
                dynamic_base=_solve_dynamic(data)
        step=p.get("max_step_s")
        if not numeric(step) or step<=0 or sum(ceil(r["duration_s"]/step) for r in history)*len(designs)>2400:
            return {"status":"ensemble_budget_exceeded","sample_count":len(designs)}
    def extract(kind,model):
        if model.get("status")!="converged":return {}
        if kind=="dynamic":
            return {**{k:v for k,v in (model.get("endpoint") or {}).items() if numeric(v)},
                    **{k:v for k,v in (model.get("summary") or {}).items() if numeric(v)}}
        if kind=="energy":
            return {"leaf_temp_c":model.get("leaf_temp_c"),**(model.get("physiology") or {})}
        if kind in ("thermal","feedback"):
            return {**(model.get("final") or {}),**{k:model[k] for k in ("net_co2_mol","transpiration_kg") if key_present(model,k)}}
        return model.get("aggregate") or {}
    def key_present(model,k):
        return numeric(model.get(k))
    baselines={"dynamic":dynamic_base,"energy":energy_base,"canopy":canopy_base,
               "thermal":thermal_base,"feedback":feedback_base}
    enabled=[k for k,ok in (("dynamic",run_dynamic),("energy",run_snapshot and energy_base.get("status")=="converged"),
                              ("canopy",run_snapshot and canopy_base.get("status")=="converged")) if ok]
    if thermal_base.get("forecast_valid"):
        enabled.append("thermal")
    deferred=[]
    if feedback_base.get("forecast_valid"):
        horizon=data.get("prediction_seconds")
        if numeric(horizon) and horizon*len(designs)<=3600 and len(sources)==2:
            enabled.append("feedback")
        else:
            deferred.append({"model":"feedback","reason":"ensemble_forecast_budget"})
    if not enabled:return {"status":"no_applicable_converged_baseline","deferred":deferred}
    samples={k:[extract(k,baselines[k])] for k in enabled}
    failures=[]; impacts={}
    for design in designs:
        trial=deepcopy(data)
        for kind,key,error,group,direction in specs:
            offset=error*direction*design.get(group,0)
            targets=([trial] if kind=="snapshot" else
                     [trial["coupled_dynamic_parameters"]] if kind=="parameter" else trial["coupled_dynamic_history"])
            for node in targets:node[key]+=offset
        resolved={}
        for model in enabled:
            try:
                if model in ("thermal","feedback"):
                    dyn=resolved.get("dynamic",dynamic_base)
                    canopy=resolved.get("canopy",canopy_base)
                    climate=greenhouse_inputs(trial,{"solution":canopy})
                    if sources:
                        if dyn.get("status")!="converged":
                            raise ArithmeticError("dynamic source failed")
                        summary=dyn["summary"]
                        count=trial["represented_plants"]
                        for field,value in (("crop_net_co2_uptake_mol_s",summary["plant_net_co2_mol_plant"]*count/summary["duration_s"]),
                                            ("crop_transpiration_kg_h",summary["transpiration_g_plant"]*count*3.6/summary["duration_s"])):
                            if field in sources:climate[field]=value
                    result=solve_thermal(climate) if model=="thermal" else plant_air_projection(climate,dyn,resolved.get("thermal") or solve_thermal(climate),sources)
                else:
                    result={"dynamic":_solve_dynamic,"energy":solve_energy,"canopy":solve_canopy}[model](trial)
                resolved[model]=result
            except (ArithmeticError,ValueError,TypeError,KeyError,OverflowError) as exc:
                resolved[model]={"status":"failed"}
                failures.append({"model":model,"design":design,"status":str(exc)});continue
            if result.get("status")!="converged":
                failures.append({"model":model,"design":design,"status":result.get("status")});continue
            point=extract(model,result)
            samples[model].append(point)
            for key,baseline in samples[model][0].items():
                if numeric(baseline) and numeric(point.get(key)):
                    bucket=impacts.setdefault(model,{}).setdefault(key,[])
                    bucket.append({"design":design,"delta":point[key]-baseline})
    ranges={}
    for model,points in samples.items():
        ranges[model]={key:[min(x[key] for x in points),max(x[key] for x in points)]
                       for key in points[0] if all(numeric(x.get(key)) for x in points)}
    combined=correlated_combination(groups,cfg.get("correlations"),impacts)
    return {"combined_uncertainty":combined,"status":"partial_ensemble" if failures else "sampled_ensemble","reference":cfg["reference"],
            "groups":groups,"designs":designs,"ranges":ranges,"sensitivities":impacts,"failures":failures,"deferred":deferred,
            "successful_samples":{k:len(v)-1 for k,v in samples.items()},
            "time_bases":{"dynamic":"historical_trajectory","energy":"snapshot","canopy":"snapshot_ground_area","thermal":"forecast","feedback":"coupled_forecast"},
            "guaranteed_bounds":False,"probability_model":False,"automatic_control":False}
