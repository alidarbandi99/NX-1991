"""Deterministic, unit-checked evidence DAG. No cross-block state or actuation."""
from dataclasses import dataclass
from math import isfinite, isclose

@dataclass(frozen=True)
class Rule:
    key: str
    inputs: tuple
    unit: str
    compute: object


def evaluate(seeds, rules):
    def valid(v):
        return isinstance(v,(int,float)) and not isinstance(v,bool) and isfinite(v)
    values = {k:dict(v) for k,v in seeds.items()
              if isinstance(v,dict) and isinstance(v.get("unit"),str)
              and valid(v.get("value"))}
    rejected = [k for k in seeds if k not in values]
    pending = {r.key:r for r in rules}
    if len(pending)!=len(rules) or set(pending)&set(seeds):
        raise ValueError('duplicate evidence producer')
    order=[]
    while pending:
        ready=[r for r in pending.values() if not any(k in pending for k,u in r.inputs)]
        if not ready:
            raise ValueError('cyclic evidence dependencies')
        for r in ready:
            del pending[r.key]
            order.append(r.key)
            if any(k not in values or values[k]['unit']!=u for k,u in r.inputs):
                continue
            args=[values[k]['value'] for k,u in r.inputs]
            if not all(isinstance(v,(int,float)) and not isinstance(v,bool) and isfinite(v) for v in args):
                continue
            try:
                v=r.compute(*args)
            except (ArithmeticError, ValueError):
                continue
            if valid(v):
                values[r.key]=dict(value=v,unit=r.unit,source=r.key,dependencies=[k for k,u in r.inputs],conditional=True)
    return dict(evidence=values,execution_order=order,rejected_seeds=rejected,missing=[r.key for r in rules if r.key not in values])

W='mmol H2O/m2 leaf/s'
A='umol CO2/m2 leaf/s'
C='g C/m2 ground/day'
P='umol photons/m2 ground/s'
LAI='m2 leaf/m2 ground'
F='fruit/m2 ground'
RULES=(
    Rule('modeled_leaf_wue',(('modeled_leaf_assimilation',A),('modeled_leaf_transpiration',W)),'umol CO2/mmol H2O',lambda a,t:a/t if t>0 else None),
    Rule('water_residual',(('supply',W),('transpiration',W)),W,lambda s,t:s-t if min(s,t)>=0 else None),
    Rule('derived_water_deficit',(('water_residual',W),),W,lambda r:max(0,-r)),
    Rule('deficit_mass_flux',(('derived_water_deficit',W),),'g H2O/m2 leaf/h',lambda d:d*18.01528*3.6),
    Rule('derived_wue',(('assimilation',A),('transpiration',W)),'umol CO2/mmol H2O',lambda a,t:a/t if t>0 else None),
    Rule('derived_supply_ratio',(('supply',W),('transpiration',W)),'1',lambda s,t:s/t if s>=0 and t>0 else None),
    Rule('light_residual',(('incident_light',P),('transmitted_light',P),('intercepted_light',P)),P,lambda i,t,a:i-t-a if min(i,t,a)>=0 else None),
    Rule('light_intercepted_fraction',(('incident_light',P),('intercepted_light',P)),'1',lambda i,a:a/i if i>0 and 0<=a<=i else None),
    Rule('reconstructed_carbon_balance',(('carbon_supply',C),('carbon_demand',C)),C,lambda s,d:s-d if d>=0 else None),
    Rule('carbon_coverage',(('carbon_supply',C),('carbon_demand',C)),'1',lambda s,d:s/d if d>0 else None),
    Rule('fruit_load_per_leaf_area',(('fruit_density',F),('morphology_lai',LAI)),'fruit/m2 leaf',lambda f,l:f/l if f>=0 and l>0 else None),
    Rule('carbon_shortfall',(('carbon_balance',C),),C,lambda c:max(0,-c)),
)


def analyze(seeds):
    result=evaluate(seeds,RULES)
    e=result['evidence']; conflicts=[]
    def check(a,b,unit,text):
        if a in e and b in e:
            if e[a]["unit"] != unit or e[b]["unit"] != unit:
                conflicts.append("ناسازگاری واحد شواهد: "+a+" / "+b)
            elif not isclose(e[a]["value"],e[b]["value"],rel_tol=1e-8,abs_tol=1e-9):
                conflicts.append(text)
    check('water_deficit','derived_water_deficit',W,
          'ناسازگاری کسری آب بین گزارش هیدرولیکی و بازسازی حسابی همان ورودی‌ها.')
    check('carbon_balance','reconstructed_carbon_balance',C,
          'بودجه روزانه کربن با تفاضل عرضه و تقاضا سازگار نیست.')
    check('morphology_lai','canopy_lai',LAI,
          'شاخص سطح برگ در مدل ریخت‌شناسی و مدل نور سازگار نیست.')
    check('morphology_lai','capacity_lai',LAI,
          'شاخص سطح برگ در مدل ریخت‌شناسی و ظرفیت کربن سازگار نیست.')
    if 'light_residual' in e:
        scale = max(1.0,abs(e['incident_light']['value']))
        if abs(e['light_residual']['value']) > 1e-9*scale:
            conflicts.append('موازنه فوتون مدل تاج پوشش برقرار نیست.')
    result['conflicts_fa']=conflicts
    result['automatic_control']=False
    return result
