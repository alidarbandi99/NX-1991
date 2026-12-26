"""Private, scope-bound fitting and independent holdout validation.

Fits the existing hydraulic flux law and Beer-Lambert canopy law. No inferred
measurements, automatic deployment, or claims of independent field certification.
"""
from datetime import datetime
from math import exp, log, sqrt, fsum
from typing import Literal
from pydantic import BaseModel, ConfigDict, Field, model_validator

class Observation(BaseModel):
    model_config=ConfigDict(extra='forbid',strict=True,allow_inf_nan=False)
    timestamp: str = Field(min_length=10,max_length=50)
    group: str = Field(min_length=1,max_length=100)
    split: Literal['fit','holdout']
    root_water_potential_mpa: float | None = Field(default=None,ge=-20,le=2)
    leaf_water_potential_mpa: float | None = Field(default=None,ge=-20,le=2)
    transpiration_mmol_m2_s: float | None = Field(default=None,ge=0,le=100)
    lai: float | None = Field(default=None,gt=0,le=30)
    incident_ppfd: float | None = Field(default=None,gt=0,le=10000)
    transmitted_ppfd: float | None = Field(default=None,gt=0,le=10000)

class Campaign(BaseModel):
    model_config=ConfigDict(extra='forbid',strict=True,allow_inf_nan=False)
    model: Literal['hydraulic_conductance','canopy_extinction']
    crop: str = Field(min_length=1,max_length=80)
    cultivar: str = Field(min_length=1,max_length=100)
    growth_stage: str = Field(min_length=1,max_length=100)
    zone_id: str = Field(min_length=1,max_length=80)
    station_id: str | None = Field(default=None,max_length=80)
    measurement_reference: str = Field(min_length=8,max_length=1000)
    observation_origin: Literal['field','synthetic']
    holdout_rmse_limit: float = Field(gt=0,le=10000)
    holdout_absolute_bias_limit: float = Field(gt=0,le=10000)
    apply_validated_parameter: bool = False
    observations: list[Observation] = Field(min_length=6,max_length=500)

    @model_validator(mode='after')
    def validate_campaign(self):
        fit=[];hold=[];seen=set()
        if not self.measurement_reference.strip() or not all(x.strip() for x in (self.crop,self.cultivar,self.growth_stage,self.zone_id)):
            raise ValueError('Campaign identity and provenance required')
        for r in self.observations:
            t=datetime.fromisoformat(r.timestamp.replace('Z','+00:00'))
            if t.utcoffset() is None or not r.group.strip():
                raise ValueError('Observation time offset and independent group required')
            identity=(r.group,t)
            if identity in seen:raise ValueError('Duplicate observation')
            seen.add(identity)
            (fit if r.split=='fit' else hold).append((t,r.group))
            if self.model=='hydraulic_conductance':
                if any(v is None for v in (r.root_water_potential_mpa,r.leaf_water_potential_mpa,r.transpiration_mmol_m2_s)) or r.root_water_potential_mpa-r.leaf_water_potential_mpa<1e-8:
                    raise ValueError('Hydraulic fit requires positive measured potential gradient and positive-direction flux')
            elif any(v is None for v in (r.lai,r.incident_ppfd,r.transmitted_ppfd)) or r.transmitted_ppfd>=r.incident_ppfd or r.lai<1e-8 or r.transmitted_ppfd/r.incident_ppfd<=0:
                raise ValueError('Extinction fit requires measured leaf area and 0 < transmitted < incident')
        if len(fit)<3 or len(hold)<3 or len({g for _,g in fit})<2 or len({g for _,g in hold})<2:
            raise ValueError('At least three observations and two independent groups per split')
        if {g for _,g in fit}&{g for _,g in hold} or max(t for t,_ in fit)>=min(t for t,_ in hold):
            raise ValueError('Holdout must be later and disjoint by group')
        return self

def calibrate(campaign: Campaign):
    train=[r for r in campaign.observations if r.split=='fit']
    test=[r for r in campaign.observations if r.split=='holdout']
    hydraulic=campaign.model=='hydraulic_conductance'
    def xy(r):
        return ((r.root_water_potential_mpa-r.leaf_water_potential_mpa,r.transpiration_mmol_m2_s)
                if hydraulic else (r.lai,-log(r.transmitted_ppfd/r.incident_ppfd)))
    pairs=[xy(r) for r in train]
    denom=fsum(x*x for x,_ in pairs)
    parameter=fsum(x*y for x,y in pairs)/denom
    domain_ok=(0<parameter<=10000 if hydraulic else 0<parameter<=10)
    def validate(rows):
        out=[]
        for r in rows:
            x,y=xy(r)
            prediction=parameter*x if hydraulic else r.incident_ppfd*exp(-parameter*x)
            observed=y if hydraulic else r.transmitted_ppfd
            out.append({'timestamp':r.timestamp,'group':r.group,'observed':observed,
                        'predicted':prediction,'residual':prediction-observed})
        residual=[r['residual'] for r in out]
        return dict(n=len(out),rmse=sqrt(fsum(v*v for v in residual)/len(out)),
                    mae=fsum(abs(v) for v in residual)/len(out),bias=fsum(residual)/len(out),rows=out)
    training=validate(train);holdout=validate(test)
    passed=domain_ok and holdout['rmse']<=campaign.holdout_rmse_limit and abs(holdout['bias'])<=campaign.holdout_absolute_bias_limit
    return dict(model=campaign.model,parameter=parameter,
        parameter_unit='mmol H2O/m2 leaf/s/MPa' if hydraulic else 'dimensionless',
        residual_unit='mmol H2O/m2 leaf/s' if hydraulic else 'umol photon/m2 ground/s',
        training=training,holdout=holdout,holdout_passed=passed,parameter_domain_valid=domain_ok,
        status='holdout_passed' if passed else 'holdout_failed',
        reference=campaign.measurement_reference,observation_origin=campaign.observation_origin,
        scope={k:getattr(campaign,k) for k in ('crop','cultivar','growth_stage','zone_id','station_id')},
        independent_field_certification=False,automatic_actuator_commands=[],
        eligible_for_explicit_application=passed and campaign.observation_origin=='field')

def prepare(data):
    """Expose the fit and validation for the current crop, and optionally use it."""
    from .crop_physiology import crop_id,normalize
    from copy import deepcopy
    outcomes=[];conflicts=[];derived={}
    d=deepcopy(data)
    for record in d.get('field_calibration_campaigns') or []:
        campaign=Campaign.model_validate(record)
        result=calibrate(campaign)
        same=(crop_id(d.get('crop'))==crop_id(campaign.crop) and
              all(normalize(d.get(k))==normalize(getattr(campaign,k)) for k in ('cultivar','growth_stage','zone_id','station_id')))
        # Never fit using observations dated after the reading being analyzed.
        current=datetime.fromisoformat(d['timestamp'].replace('Z','+00:00'))
        no_future=all(datetime.fromisoformat(r.timestamp.replace('Z','+00:00'))<=current for r in campaign.observations)
        result.update(scope_matches=same,no_future_data=no_future,applied=False)
        if campaign.apply_validated_parameter and same and no_future and result['eligible_for_explicit_application']:
            if campaign.model=='hydraulic_conductance':
                key='hydraulic_conductance_mmol_m2_s_mpa'; containers=('hydraulic_stomatal_inputs','leaf_coupling_inputs')
                explicit=[d[c][key] for c in containers if d.get(c) and d[c].get(key) is not None]
                if any(v!=result['parameter'] for v in explicit):conflicts.append('field_calibration.'+key)
                else:
                    for c in containers:
                        d.setdefault(c,None)
                        if d[c] is None:d[c]={}
                        d[c][key]=result['parameter']
                    result['applied']=True;derived[key]=campaign.measurement_reference
            else:
                key='extinction_coefficient'; c=d.get('canopy_light_inputs') or {}
                if c.get(key) is not None and c[key]!=result['parameter']:conflicts.append('field_calibration.'+key)
                else:
                    d['canopy_light_inputs']={**c,key:result['parameter'],'extinction_reference':campaign.measurement_reference}
                    result['applied']=True;derived[key]=campaign.measurement_reference
        elif campaign.apply_validated_parameter:
            conflicts.append('field_calibration_not_applicable.'+campaign.model)
        outcomes.append(result)
    return d,outcomes,conflicts,derived

# Independent whole-leaf validation. All forcings are explicit and replace only
# time-dependent inputs of the same production solver.
Metric = Literal['leaf_temp_c','assimilation_umol_m2_s','transpiration_mmol_m2_s','gs_water_mol_m2_s','leaf_water_potential_mpa']

class LeafValidationSample(BaseModel):
    model_config=ConfigDict(extra='forbid',strict=True,allow_inf_nan=False)
    timestamp: str = Field(min_length=10,max_length=50)
    group: str = Field(min_length=1,max_length=100)
    air_temp_c: float = Field(ge=-40,le=70)
    rh_percent: float = Field(ge=0,le=100)
    ppfd_umol_m2_s: float = Field(ge=0,le=10000)
    co2_ppm: float = Field(ge=0,le=10000)
    root_water_potential_mpa: float = Field(ge=-20,le=2)
    absorbed_shortwave_w_m2: float = Field(ge=0,le=2000)
    incident_longwave_w_m2: float = Field(ge=0,le=2000)
    measured: dict[Metric,float] = Field(min_length=1)

class LeafValidation(BaseModel):
    model_config=ConfigDict(extra='forbid',strict=True,allow_inf_nan=False)
    reference: str=Field(min_length=8,max_length=1000)
    observation_origin: Literal['field','synthetic']
    crop: str=Field(min_length=1,max_length=80)
    cultivar: str=Field(min_length=1,max_length=100)
    growth_stage: str=Field(min_length=1,max_length=100)
    zone_id: str=Field(min_length=1,max_length=80)
    station_id: str | None=Field(default=None,max_length=80)
    calibration_cutoff: str=Field(min_length=10,max_length=50)
    rmse_limits: dict[Metric,float]=Field(min_length=1)
    absolute_bias_limits: dict[Metric,float]=Field(min_length=1)
    samples: list[LeafValidationSample]=Field(min_length=3,max_length=12)

    @model_validator(mode='after')
    def split(self):
        domain={'leaf_temp_c':(-40,70),'assimilation_umol_m2_s':(-200,200),
                'transpiration_mmol_m2_s':(-100,100),'gs_water_mol_m2_s':(0,10),
                'leaf_water_potential_mpa':(-20,2)}
        cutoff=datetime.fromisoformat(self.calibration_cutoff.replace('Z','+00:00'))
        keys=set(self.rmse_limits)
        if cutoff.utcoffset() is None or keys!=set(self.absolute_bias_limits) or any(v<=0 for v in [*self.rmse_limits.values(),*self.absolute_bias_limits.values()]):
            raise ValueError('Validation requires matching positive per-metric tolerances and dated calibration cutoff')
        seen=set()
        for row in self.samples:
            time=datetime.fromisoformat(row.timestamp.replace('Z','+00:00'))
            if time.utcoffset() is None or time<=cutoff or (row.group,time) in seen or set(row.measured)!=keys:
                raise ValueError('Validation observations must follow calibration, be unique and cover declared metrics')
            if any(not domain[k][0]<=v<=domain[k][1] for k,v in row.measured.items()):
                raise ValueError('Validation measurement outside supported physical domain')
            seen.add((row.group,time))
        if len({x.group for x in self.samples})<2:raise ValueError('At least two independent sample groups required')
        return self

def validate_leaf_model(result):
    from .physiology_input_bridge import prepare as prepare_inputs
    from .crop_physiology import crop_id,normalize
    from .coupled_energy import solve_energy
    raw=result['reading']; record=raw.get('leaf_field_validation')
    if not record:return {'status':'independent_measurements_required'}
    validation=LeafValidation.model_validate(record)
    scope=(crop_id(raw.get('crop'))==crop_id(validation.crop) and all(normalize(raw.get(k))==normalize(getattr(validation,k)) for k in ('cultivar','growth_stage','zone_id','station_id')))
    now=datetime.fromisoformat(raw['timestamp'].replace('Z','+00:00'))
    if not scope or any(datetime.fromisoformat(s.timestamp.replace('Z','+00:00'))>now for s in validation.samples):
        return {'status':'scope_mismatch_or_future_data'}
    # Do not validate on any group/time already submitted to a calibration campaign.
    seen={(r['group'],datetime.fromisoformat(r['timestamp'].replace('Z','+00:00'))) for c in raw.get('field_calibration_campaigns') or [] for r in c['observations']}
    grouped={g for g,_ in seen}
    cutoff=datetime.fromisoformat(validation.calibration_cutoff.replace('Z','+00:00'))
    if any(t>cutoff for _,t in seen):
        return {'status':'calibration_after_validation_cutoff'}
    if any(s.group in grouped for s in validation.samples):
        return {'status':'calibration_validation_group_overlap'}
    inputs,audit=prepare_inputs(raw,result.get('light_snapshot'))
    if audit['conflicts']:return {'status':'conflicting_inputs'}
    residuals={k:[] for k in validation.rmse_limits}
    failed=[];predictions=[]
    for s in validation.samples:
        forcings=s.model_dump(exclude={'timestamp','group','measured'})
        solution=solve_energy({**inputs,**forcings})
        if solution.get('status')!='converged':
            failed.append({'timestamp':s.timestamp,'status':solution.get('status')});continue
        modeled={**solution['physiology'],'leaf_temp_c':solution['leaf_temp_c']}
        row={'timestamp':s.timestamp,'group':s.group,'observed':s.measured,'predicted':{}}
        for key,value in s.measured.items():
            p=modeled.get(key)
            if p is None:continue
            row['predicted'][key]=p;residuals[key].append(p-value)
        predictions.append(row)
    checks={}
    for k,values in residuals.items():
        n=len(values)
        rmse=sqrt(fsum(v*v for v in values)/n) if n else None
        bias=fsum(values)/n if n else None
        checks[k]={'n':n,'rmse':rmse,'bias':bias,'pass':n==len(validation.samples) and rmse<=validation.rmse_limits[k] and abs(bias)<=validation.absolute_bias_limits[k]}
    passed=not failed and all(x['pass'] for x in checks.values())
    return {'status':'holdout_passed' if passed else 'holdout_failed','checks':checks,'predictions':predictions,
            'failed':failed,'observation_origin':validation.observation_origin,'reference':validation.reference,
            'independent_field_certification':False,'automatic_control':False}

# All fits replay the production time integrator. Each observation is an
# independent trajectory starting from the same documented initial conditions.
PARAMETER_LIMITS = {
    "vcmax25":(1,400),"jmax25":(1,600),"rd25":(.001,20),"gm":(.005,5),
    "alpha":(.01,.9),"theta":(.01,1),"g0":(.001,.5),"g1":(.01,20),
    "psi50_stomata":(-8,-.01),"psi_slope":(.05,25),"conductivity_scale":(.05,10),
    "tau_open_s":(1,3600),"tau_close_s":(1,3600),"heat_scale":(.1,5),
    "boundary_scale":(.1,5),"extinction_k":(.05,3),"memory_tau_s":(1,86400),
    "damage_rate_s":(0,.1),"repair_rate_s":(0,.1),"light_threshold":(50,3000),
    "vegetative_demand":(.001,100),"fruit_demand":(0,20),"transport_g_c_day":(0,100),
    "storage_g_c_day":(0,100),"release_g_c_day":(0,100),"capacity_g_c":(.001,100),
    "root_width_c":(1,50),"root_optimum_c":(5,45),"leaf_expansion_m2_g_c":(.001,1),
    "ha_vcmax":(1000,150000),"ha_jmax":(1000,150000),"ha_rd":(1000,150000),
}
OUTPUTS = {"assimilation_umol_m2_s","cc_ppm","ci_ppm","leaf_temp_c","leaf_vpd_kpa",
    "e_mol_m2_s","gs_mol_m2_s","hydraulic_factor","leaf_psi_mpa","damage",
    "stress_memory","net_carbon_g_plant","transpiration_g_plant","growth_g_c",
    "fruit_growth_g_c","starch_g_c","sugar_g_c","effective_ppfd","respiration_umol_m2_s"}

class Trial(BaseModel):
    model_config=ConfigDict(extra="forbid",strict=True,allow_inf_nan=False)
    group: str = Field(min_length=1,max_length=64)
    split: Literal["fit","holdout"]
    start_index: int | None = Field(default=None,ge=0,lt=288)
    history_index: int = Field(ge=0,lt=288)
    observed: dict[str,float] = Field(min_length=1,max_length=10)

class DynamicFit(BaseModel):
    model_config=ConfigDict(extra="forbid",strict=True,allow_inf_nan=False)
    origin: Literal["synthetic","simulation","observed"]
    bounds: dict[str,tuple[float,float] | list[float]] = Field(min_length=1,max_length=6)
    scales: dict[str,float] = Field(min_length=1,max_length=10)
    trials: list[Trial] = Field(min_length=3,max_length=40)
    rounds: int = Field(default=10,ge=2,le=20)

    @model_validator(mode="after")
    def check(self):
        for k,b in self.bounds.items():
            if k not in PARAMETER_LIMITS or len(b)!=2 or not PARAMETER_LIMITS[k][0]<=b[0]<b[1]<=PARAMETER_LIMITS[k][1]:
                raise ValueError("invalid dynamic fit bounds")
        if not set(self.scales)<=OUTPUTS or any(not 1e-12<=v<=1e9 for v in self.scales.values()):
            raise ValueError("invalid residual scales")
        if any(t.observed.keys()!=self.scales.keys() or any(abs(v)>1e12 for v in t.observed.values()) for t in self.trials):
            raise ValueError("inconsistent observation vector")
        a,b=([t for t in self.trials if t.split==s] for s in ("fit","holdout"))
        if len(a)<2 or not b or len(a)*len(self.scales)<len(self.bounds):
            raise ValueError("insufficient calibration or holdout rows")
        used=set()
        for trial in self.trials:
            start=trial.history_index if trial.start_index is None else trial.start_index
            if start>trial.history_index or not trial.group.strip():
                raise ValueError("invalid calibration interval or group")
            span=set(range(start,trial.history_index+1))
            if used & span:
                raise ValueError("overlapping or duplicated calibration intervals")
            used.update(span)
        if {t.group.strip().casefold() for t in a}&{t.group.strip().casefold() for t in b}:
            raise ValueError("holdout group overlap")
        for key in ("group","history_index"):
            if {getattr(t,key) for t in a}&{getattr(t,key) for t in b}:
                raise ValueError("holdout leakage")
        return self

def metrics(errors):
    n=len(errors)
    return dict(n=n,rmse=sqrt(fsum(e*e for e in errors)/n),
                mae=fsum(map(abs,errors))/n,bias=fsum(errors)/n,
                max_abs=max(map(abs,errors)))

def fit_dynamic(data,campaign):
    from .coupled_dynamic import _solve_dynamic
    from math import ceil,isfinite
    c=campaign if isinstance(campaign,DynamicFit) else DynamicFit.model_validate(campaign)
    history=data.get("coupled_dynamic_history") or []
    p=data.get("coupled_dynamic_parameters") or {}
    scope={k:data.get(k) for k in ("zone_id","station_id","crop","cultivar","growth_stage")}
    result=dict(scope=scope,origin=c.origin,applied=False,field_validated=False)
    if not p.get("max_step_s") or p["max_step_s"]<=0 or any(t.history_index>=len(history) for t in c.trials):
        return dict(result,status="history_or_parameters_required")
    samples=[history[t.start_index if t.start_index is not None else t.history_index:t.history_index+1]
             for t in c.trials]
    rows=[f for sample in samples for f in sample]
    if any(f["duration_s"]>12000*p["max_step_s"] for f in rows):
        return dict(result,status="fit_budget_exceeded")
    steps=sum(ceil(f["duration_s"]/p["max_step_s"]) for f in rows if f["duration_s"]>0)
    if steps*(4+(2*len(c.bounds)+1)*(c.rounds+1))>12000:
        return dict(result,status="fit_budget_exceeded")
    def evaluate(x,split="fit"):
        residuals={k:[] for k in c.scales}
        for t,sample in zip(c.trials,samples):
            if t.split!=split:
                continue
            r=_solve_dynamic(dict(data,coupled_dynamic_parameters={**p,**x},coupled_dynamic_history=sample))
            if r["status"]!="converged":
                return None
            row=r["rows"][-1]
            y={**r["summary"],**row,**row.get("reserve",{}),"leaf_psi_mpa":row["hydraulic"]["potentials"][2]}
            for k,v in t.observed.items():
                if k not in y or not isfinite(y[k]) or abs(y[k])>1e30:
                    return None
                residuals[k].append(y[k]-v)
        vector=[e/c.scales[k] for k,errors in residuals.items() for e in errors]
        return fsum(e*e for e in vector),{k:metrics(v) for k,v in residuals.items()},vector

    def dot(u,v):
        return fsum(a*b for a,b in zip(u,v))

    def derivatives(x,base,step):
        columns={}
        candidates=[]
        for k,(a,b) in c.bounds.items():
            pair=[]
            for direction in (-1,1):
                value=min(b,max(a,x[k]+direction*(b-a)*step))
                trial={**x,k:value}
                score=base if value==x[k] else evaluate(trial)
                if score is not None:
                    pair.append((value,score[2]))
                    candidates.append((trial,score))
            if len(pair)==1:
                pair.append((x[k],base[2]))
            if pair and pair[0][0]!=pair[1][0]:
                scale=(b-a)/(pair[1][0]-pair[0][0])
                columns[k]=[(v-u)*scale for u,v in zip(pair[0][1],pair[1][1])]
        return columns,candidates

    from .dynamic_hydraulics import solve_linear
    x={k:min(b,max(a,p[k])) if p.get(k) is not None else (a+b)/2 for k,(a,b) in c.bounds.items()}
    baseline=evaluate(x)
    if baseline is None:
        x={k:(a+b)/2 for k,(a,b) in c.bounds.items()}
        baseline=evaluate(x)
    if baseline is None:
        return dict(result,status="invalid_baseline_or_output")
    best=baseline
    damping=1e-4
    losses=[best[0]]
    for i in range(c.rounds):
        if best[0]<1e-18:
            break
        cols,choices=derivatives(x,best,max(.0001,.5**(i+1)))
        # Damped least squares in units of parameter range, with a bounded
        # coordinate fallback at a branch change or a failed trial.
        gram=[[dot(u,v) for v in cols.values()] for u in cols.values()]
        for j,row in enumerate(gram):
            row[j]+=damping*max(row[j],1e-18)
        try:
            delta=solve_linear(gram,[-dot(u,best[2]) for u in cols.values()])
        except ArithmeticError:
            delta=[]
        if delta:
            proposal=dict(x)
            for k,change in zip(cols,delta):
                a,b=c.bounds[k]
                proposal[k]=min(b,max(a,x[k]+change*(b-a)))
            score=evaluate(proposal)
            if score is not None:
                choices.append((proposal,score))
        x,best=min([(x,best)]+choices,key=lambda item:item[1][0])
        damping=max(1e-10,damping*.3) if best[0]<losses[-1] else damping*10
        losses.append(best[0])

    cols,neighbors=derivatives(x,best,.01)
    sensitivity={k:max((abs(v[0]-best[0]) for point,v in neighbors if point[k]!=x[k]),default=None)
                 for k in c.bounds}
    # Rank of scaled residual derivatives detects locally redundant parameters.
    basis=[]
    dependent=[]
    flat=[]
    for k in c.bounds:
        col=cols.get(k,[])
        length=sqrt(dot(col,col))
        if length<1e-8:
            flat.append(k)
            continue
        vector=[v/length for v in col]
        for u in basis:
            coefficient=dot(vector,u)
            vector=[v-coefficient*w for v,w in zip(vector,u)]
        norm=sqrt(dot(vector,vector))
        if norm<1e-5:
            dependent.append(k)
        else:
            basis.append([v/norm for v in vector])
    # Linearised parameter covariance at the optimum: s2 * (J'J)^-1.
    uncertainty={"status":"not_identifiable"}
    names=list(cols)
    dof=len(best[2])-len(names)
    if names and not flat and not dependent and dof>0:
        gram=[[dot(cols[a],cols[b]) for b in names] for a in names]
        try:
            inverse=[solve_linear(gram,[float(i==j) for i in range(len(names))]) for j in range(len(names))]
        except ArithmeticError:
            inverse=[]
        if inverse and all(inverse[i][i]>0 for i in range(len(names))):
            variance=best[0]/dof
            uncertainty={"status":"linearised","degrees_of_freedom":dof,
                "standard_error":{k:sqrt(variance*inverse[i][i])*(c.bounds[k][1]-c.bounds[k][0])
                                  for i,k in enumerate(names)},
                "correlation":[{"parameters":[names[i],names[j]],
                                "rho":inverse[j][i]/sqrt(inverse[i][i]*inverse[j][j])}
                               for i in range(len(names)) for j in range(i)]}
    holdout=evaluate(x,"holdout")
    passed=bool(holdout and all(v["rmse"]<=c.scales[k] for k,v in holdout[1].items()))
    status=("insensitive" if flat else "rank_deficient" if dependent else
            "evaluated" if passed else "holdout_failed")
    return dict(result,status=status,parameter_uncertainty=uncertainty,parameters=x,initial=baseline[1],fit=best[1],
        loss=best[0],initial_loss=baseline[0],loss_history=losses,
        holdout=holdout[1] if holdout else None,holdout_passed=passed and not flat and not dependent,
        sensitivity_delta_loss=sensitivity,insensitive=flat,dependent=dependent,
        jacobian_rank=len(basis),iterations=len(losses)-1,
        bound_hits=[k for k in x if x[k] in c.bounds[k]])
