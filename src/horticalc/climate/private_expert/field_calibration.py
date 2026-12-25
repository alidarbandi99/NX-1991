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
