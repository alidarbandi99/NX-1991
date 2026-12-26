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
    unavailable = {}
    while pending:
        ready=[r for r in pending.values() if not any(k in pending for k,u in r.inputs)]
        if not ready:
            raise ValueError('cyclic evidence dependencies')
        for r in ready:
            del pending[r.key]
            order.append(r.key)
            missing = [k for k,u in r.inputs if k not in values]
            mismatched = [k for k,u in r.inputs if k in values and values[k]['unit'] != u]
            if missing or mismatched:
                unavailable[r.key] = {"missing": missing, "unit_mismatch": mismatched}
                continue
            args=[values[k]['value'] for k,u in r.inputs]
            if not all(isinstance(v,(int,float)) and not isinstance(v,bool) and isfinite(v) for v in args):
                continue
            try:
                v=r.compute(*args)
            except (ArithmeticError, ValueError):
                continue
            if valid(v):
                parents = [values[k] for k,u in r.inputs]

                bases = sorted({
                    str(b) for x in parents
                    for b in (x.get("time_bases") or [x.get("time_basis")])
                    if b
                })

                sources = sorted({
                    str(source)
                    for x in parents
                    for source in (
                        x.get("source_paths")
                        or [x.get("source","unknown")]
                    )
                })

             
                if len(bases) > 1:
                    unavailable[r.key] = {"incompatible_time_bases": bases}
                    continue
                values[r.key] = dict(
                    value=v,
                    unit=r.unit,
                    source=r.key,
                    dependencies=[k for k,u in r.inputs],
                    source_paths=sources,
                    time_bases=bases,
                    time_basis=(
                        bases[0] if len(bases)==1
                        else "mixed" if bases
                        else "unspecified"
                    ),
                    conditional=True,
                    derived=True
                )
    return dict(evidence=values,execution_order=order,rejected_seeds=rejected,missing=[r.key for r in rules if r.key not in values], unavailable=unavailable)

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



# CL168.5: interconnected physiological evidence.

EXTENDED_RULES = (

    Rule(
        "dynamic_water_use_efficiency",
        (
            ("dynamic_assimilation_umol_m2_s",A),
            ("dynamic_transpiration_mmol_m2_s",W),
        ),
        "umol CO2/mmol H2O",
        lambda a,t:a/t if t>0 else None
    ),

    Rule(
        "dynamic_intrinsic_wue",
        (
            ("dynamic_assimilation_umol_m2_s",A),
            ("dynamic_gs_mol_m2_s",
             "mol H2O/m2 leaf/s"),
        ),
        "umol CO2/mol H2O",
        lambda a,g:a/g if g>0 else None
    ),

    Rule(
        "dynamic_integrated_carbon_water_ratio",
        (
            ("dynamic_net_carbon_g_plant",
             "g C/plant"),
            ("dynamic_transpiration_g_plant",
             "g H2O/plant"),
        ),
        "g C/kg H2O",
        lambda c,w:1000*c/w if w>0 else None
    ),

    Rule(
        "hydraulic_supply_fraction",
        (
            ("supply",W),
            ("transpiration",W),
        ),
        "1",
        lambda s,t:min(1.,s/t)
        if s>=0 and t>0 else None
    ),

    Rule(
        "hydraulic_deficit_fraction",
        (
            ("derived_water_deficit",W),
            ("transpiration",W),
        ),
        "1",
        lambda d,t:d/t
        if d>=0 and t>0 else None
    ),

    Rule(
        "carbon_demand_deficit_fraction",
        (
            ("reconstructed_carbon_balance",C),
            ("carbon_demand",C),
        ),
        "1",
        lambda b,d:max(0.,-b/d)
        if d>0 else None
    ),

    Rule(
        "carbon_surplus_fraction",
        (
            ("reconstructed_carbon_balance",C),
            ("carbon_demand",C),
        ),
        "1",
        lambda b,d:max(0.,b/d)
        if d>0 else None
    ),

    Rule(
        "carbon_supply_per_fruit",
        (
            ("carbon_supply",C),
            ("fruit_density",F),
        ),
        "g C/fruit/day",
        lambda c,f:c/f if f>0 else None
    ),

    Rule(
        "carbon_demand_per_fruit",
        (
            ("carbon_demand",C),
            ("fruit_density",F),
        ),
        "g C/fruit/day",
        lambda c,f:c/f if f>0 else None
    ),

    Rule(
        "carbon_balance_per_fruit",
        (
            ("reconstructed_carbon_balance",C),
            ("fruit_density",F),
        ),
        "g C/fruit/day",
        lambda c,f:c/f if f>0 else None
    ),

    Rule(
        "canopy_light_transmission_fraction",
        (
            ("incident_light",P),
            ("transmitted_light",P),
        ),
        "1",
        lambda i,t:t/i
        if i>0 and 0<=t<=i else None
    ),

    Rule(
        "canopy_intercepted_light_per_leaf_area",
        (
            ("intercepted_light",P),
            ("canopy_lai",LAI),
        ),
        "umol photons/m2 leaf/s",
        lambda p,l:p/l
        if p>=0 and l>0 else None
    ),

    Rule(
        "canopy_carbon_per_leaf_area",
        (
            ("canopy_assimilation",
             "umol CO2/m2 ground/s"),
            ("canopy_lai",LAI),
        ),
        A,
        lambda a,l:a/l if l>0 else None
    ),

    Rule(
        "canopy_apparent_light_efficiency",
        (
            ("canopy_assimilation",
             "umol CO2/m2 ground/s"),
            ("intercepted_light",P),
        ),
        "umol CO2/umol photons",
        lambda a,p:a/p if p>0 else None
    ),

    Rule(
        "dynamic_nonstructural_carbon_pool",
        (
            ("dynamic_starch_g_c","g C/plant"),
            ("dynamic_sugar_g_c","g C/plant"),
        ),
        "g C/plant",
        lambda a,b:a+b
        if min(a,b)>=0 else None
    ),

    Rule(
        "dynamic_sugar_fraction",
        (
            ("dynamic_sugar_g_c","g C/plant"),
            ("dynamic_nonstructural_carbon_pool",
             "g C/plant"),
        ),
        "1",
        lambda s,c:s/c
        if c>0 and 0<=s<=c else None
    ),

    Rule(
        "dynamic_carbon_pool_per_leaf_area",
        (
            ("dynamic_nonstructural_carbon_pool",
             "g C/plant"),
            ("dynamic_leaf_area_m2_plant",
             "m2 leaf/plant"),
        ),
        "g C/m2 leaf",
        lambda c,l:c/l if l>0 else None
    ),

    Rule(
        "dynamic_hydraulic_potential_gradient",
        (
            ("dynamic_soil_psi_mpa","MPa"),
            ("dynamic_leaf_psi_mpa","MPa"),
        ),
        "MPa",
        lambda soil,leaf:soil-leaf
    ),
)


# Additional dimensional relationships; no fitted biological coefficients.
COUPLED_RULES = (
    Rule('dynamic_leaf_carbon_mass_flux', (('dynamic_assimilation_umol_m2_s', A),), 'g C/m2 leaf/h', lambda a: a*12.011*0.0036),
    Rule('dynamic_leaf_water_mass_flux', (('dynamic_transpiration_mmol_m2_s', W),), 'g H2O/m2 leaf/h', lambda t: t*18.01528*3.6 if t>=0 else None),
    Rule('dynamic_plant_carbon_mass_flux', (('dynamic_leaf_carbon_mass_flux','g C/m2 leaf/h'),('dynamic_leaf_area_m2_plant','m2 leaf/plant')), 'g C/plant/h', lambda a,l:a*l if l>0 else None),
    Rule('dynamic_plant_water_mass_flux', (('dynamic_leaf_water_mass_flux','g H2O/m2 leaf/h'),('dynamic_leaf_area_m2_plant','m2 leaf/plant')), 'g H2O/plant/h', lambda a,l:a*l if l>0 else None),
    Rule('dynamic_apparent_hydraulic_conductance', (('dynamic_transpiration_mmol_m2_s',W),('dynamic_hydraulic_potential_gradient','MPa')), 'mmol H2O/m2 leaf/s/MPa', lambda t,g:t/g if t>=0 and g>0 else None),
    Rule('dynamic_apparent_photon_efficiency', (('dynamic_assimilation_umol_m2_s',A),('dynamic_effective_ppfd','umol photons/m2 leaf/s')), 'umol CO2/umol photons', lambda a,p:a/p if p>0 else None),
    Rule('dynamic_vpd_normalized_transpiration', (('dynamic_transpiration_mmol_m2_s',W),('dynamic_leaf_vpd_kpa','kPa')), 'mmol H2O/m2 leaf/s/kPa', lambda t,v:t/v if t>=0 and v>0 else None),
    Rule('canopy_carbon_mass_flux', (('canopy_assimilation','umol CO2/m2 ground/s'),), 'g C/m2 ground/h', lambda a:a*12.011*0.0036),
    Rule('canopy_unintercepted_fraction', (('light_intercepted_fraction','1'),), '1', lambda a:1-a if 0<=a<=1 else None),
    Rule('hydraulic_supply_mass_flux', (('supply',W),), 'g H2O/m2 leaf/h', lambda s:s*18.01528*3.6 if s>=0 else None),
    Rule('carbon_shortfall_per_fruit', (('carbon_shortfall',C),('fruit_density',F)), 'g C/fruit/day', lambda c,f:c/f if f>0 else None),
)


def analyze(seeds):
    result=evaluate(seeds,RULES+EXTENDED_RULES+COUPLED_RULES)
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
    domains = {
        "hydraulic": (
            "hydraulic_supply_fraction",
            "hydraulic_deficit_fraction",
            "dynamic_hydraulic_potential_gradient",
        ),
        "carbon": (
            "carbon_demand_deficit_fraction",
            "carbon_surplus_fraction",
            "dynamic_nonstructural_carbon_pool",
        ),
        "water_carbon": (
            "derived_wue",
            "dynamic_water_use_efficiency",
            "dynamic_intrinsic_wue",
            "dynamic_integrated_carbon_water_ratio",
        ),
        "light_carbon": (
            "canopy_light_transmission_fraction",
            "canopy_intercepted_light_per_leaf_area",
            "canopy_carbon_per_leaf_area",
            "canopy_apparent_light_efficiency",
        ),
        "source_sink": (
            "carbon_supply_per_fruit",
            "carbon_demand_per_fruit",
            "carbon_balance_per_fruit",
            "dynamic_sugar_fraction",
            "dynamic_carbon_pool_per_leaf_area",
        ),
    }

    result["physiological_domains"] = {
        name: {
            "available": [k for k in keys if k in e],
            "missing": [k for k in keys if k not in e],
            "coverage": sum(k in e for k in keys)/len(keys),
        }
        for name,keys in domains.items()
    }

    result["relationship_graph"] = {
        k:list(v.get("dependencies",[]))
        for k,v in e.items()
        if v.get("dependencies")
    }

    result["network_version"] = "CL170.0"
    result["registered_relationships"] = (
        len(RULES)+len(EXTENDED_RULES)+len(COUPLED_RULES)
    )

    result['conflicts_fa']=conflicts
    result['automatic_control']=False
    return result
