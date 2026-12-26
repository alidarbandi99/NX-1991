import pytest,copy,math,json,ast,pathlib
from .test_cl155_integrated_checkpoint import dynamic,forcing,fixture,run,respond,get,DYNAMIC,BASE
from horticalc.climate.private_expert.coupled_dynamic import _solve_dynamic as solve,biochemistry
from horticalc.climate.private_expert.field_calibration import fit_dynamic,DynamicFit,metrics
from horticalc.climate.private_expert.crop_physiology import screening,PRIORS
from horticalc.climate.private_expert.scenario_review import review
from horticalc.climate.manual_entry import ManualClimateReading
from pydantic import ValidationError

def data(i):
    crop=list(PRIORS)[i%6]
    t=20+(i//6)%13
    light=[0,200,600,1100,1500][i//78%5]
    d=dict(fixture(),crop=crop,growth_stage=["seedling","vegetative","fruiting"][i//390%3],
           fruit_count=4 if i>=780 else 0,rootzone_temp_c=15+i%15,leaf_area_index=1+i%4,
           radiation_basis="above_canopy" if i%2 else "leaf")
    p=screening(d)["params"]
    p.update(gm=.1+.05*(i%7))
    f=dict(forcing(),air_temp_c=t,ppfd=light,rh_percent=42+i%40,co2_ppm=400+i%650,
           incident_longwave_w_m2=5.670374419e-8*(t+273.15)**4,absorbed_shortwave_w_m2=.22*light,
           soil_psi_mpa=-.1-(i%10)*.08)
    return dict(d,coupled_dynamic_parameters=p,coupled_dynamic_history=[f,dict(f,start_time_s=20)])

@pytest.mark.parametrize("i",range(1170))
def test_grid(i):
    d=data(i)
    before=copy.deepcopy(d)
    r=solve(d)
    assert d==before
    assert r["status"]=="converged",r.get("errors")
    a,b=r["rows"]
    assert a["stress_memory"]==b["prior_stress"]>0
    assert a["area_gain_m2"]+a["leaf_area_m2_plant"]==b["leaf_area_m2_plant"]
    assert b["growth_g_c"]>=a["growth_g_c"]
    assert abs(r["summary"]["water_balance_residual_mmol"])<1e-6
    p=d["coupled_dynamic_parameters"]
    for row in r["rows"]:
        assert abs(row["energy_residual_w_m2"])<1e-6 and abs(row["stomatal_residual"])<1e-7
        assert abs(row["hydraulic"]["mass_residual_mmol"])<1e-6
        assert abs(row["reserve"]["mass_residual_g_c"])<1e-9
        assert abs(row["allocation"]["mass_residual_g_c_day"])<1e-9
        assert (row["ci_ppm"]-row["cc_ppm"])*p["gm"]==pytest.approx(row["assimilation_umol_m2_s"],abs=1e-6)
        assert row["assimilation_umol_m2_s"]==pytest.approx(biochemistry(row["cc_ppm"],row["leaf_temp_c"],row["effective_ppfd"],dict(p,jmax25=p["jmax25"]*(1-row["damage"])))[0],abs=1e-6)
        assert row["effective_ppfd"]<=d["coupled_dynamic_history"][0]["ppfd"]
        if not row["effective_ppfd"]:
            assert row["assimilation_umol_m2_s"]==-row["respiration_umol_m2_s"]
    assert math.isclose(sum(row["assimilation_umol_m2_s"]*row["duration_s"]*row["leaf_area_m2_plant"]*12.0107e-6 for row in r["rows"]),r["summary"]["net_carbon_g_plant"],abs_tol=1e-10)
    json.dumps(r,allow_nan=False)

@pytest.mark.parametrize("crop",list(PRIORS))
@pytest.mark.parametrize("env",["greenhouse","field"])
def test_real(crop,env):
    d=dict(fixture(),crop=crop,cultivation_environment=env)
    r=run(d)
    s=r["scenario_review"]
    assert s["mode"]=="estimated_C3" and not s["failed"]
    assert ("interaction" in s)==(env=="greenhouse")
    assert s["scenarios"][0]["score"]>=0
    assert s["profile"]["estimated"]
    assert not get(r,DYNAMIC)["crop_physiology"]["accepted"]
    if env=="greenhouse":
        a=respond("سایه و رطوبت را مقایسه کن",r)
        assert len(a["response"]["scenario_ids"])==2
        b=respond("دومی چرا؟",r,a["session"])
        assert b["response"]["scenario_ids"]==["humidity"]
        assert "mmol/m²/s" in b["response"]["answer_fa"]
        assert not b["actuator_commands"]
        assert len(respond("دومی چرا؟",dict(r,new=1),b["session"])["session"]["turns"])==1

def test_missing():
    r=run(dict(fixture(),ppfd_umol_m2_s=None,leaf_temp_c=None,co2_ppm=None))
    assert r["scenario_review"]["mode"]=="physical_only"
    assert not r["scenario_review"]["scenarios"]
    assert "دمای" in respond("سایه چطور؟",r)["response"]["answer_fa"]

def test_chain():
    d=data(1100)
    d.pop("leaf_area_index")
    d.update(cultivation_environment="greenhouse",represented_plants=100,coupled_future_forcing=[dict(d["coupled_dynamic_history"][-1],start_time_s=40)])
    r=run(d)
    assert len(get(r,BASE)["dynamic_flux_sources"])==2
    assert r["scenario_review"]["mode"]=="continued_dynamic"
    z=solve(dict(d,coupled_dynamic_history=d["coupled_dynamic_history"]+d["coupled_future_forcing"]))
    for k,v in r["physiological_projection"]["end_state"].items():
        assert v==pytest.approx(z["rows"][-1][k])

def test_private():
    for path in pathlib.Path("src/horticalc/climate/private_expert").glob("*.py"):
        tree=ast.parse(path.read_text())
        names=[n.name for n in tree.body if isinstance(n,ast.FunctionDef)]
        assert len(names)==len(set(names))
        for n in ast.walk(tree):
            if isinstance(n,ast.ImportFrom):
                assert n.level<=2 and not (n.module or "").startswith("horticalc.nutrition")

def test_metrics():
    assert metrics([-1,1,2])==pytest.approx(dict(n=3,mae=4/3,bias=2/3,rmse=math.sqrt(2),max_abs=2))

@pytest.mark.parametrize("key,output,value,bounds",[
 ("gm","cc_ppm",.3,[.1,.5]),("rd25","respiration_umol_m2_s",1.5,[.5,2.5]),
 ("g1","gs_mol_m2_s",4,[2.,6.]),("heat_scale","leaf_temp_c",1.25,[.75,1.75]),
 ("boundary_scale","e_mol_m2_s",1.25,[.75,1.75]),("conductivity_scale","leaf_psi_mpa",1.25,[.75,1.75]),
 ("jmax25","net_carbon_g_plant",140,[100.,180.]),("memory_tau_s","stress_memory",600,[200.,1000.]),
 ("damage_rate_s","damage",.002,[0.,.004]),("extinction_k","effective_ppfd",.6,[.2,1.]),
 ("fruit_demand","fruit_growth_g_c",.25,[.05,.45]),("root_width_c","leaf_psi_mpa",12,[4.,20.])])
def test_fit(key,output,value,bounds):
    p=dict(dynamic(),damage_rate_s=.001,repair_rate_s=.001,vegetative_demand=1,fruit_demand=.2,leaf_temp_min_c=10)
    p[key]=bounds[0] if bounds[0] else bounds[1]
    d=dict(fixture(),fruit_count=4,rootzone_temp_c=14,coupled_dynamic_parameters=p,
        advanced_model_inputs={"leaf_area_index":2.},radiation_basis="above_canopy",
        coupled_dynamic_history=[dict(forcing(20*i),ppfd=500+100*i) for i in range(3)])
    c=dict(origin="synthetic",bounds={key:bounds},scales={output:1e-5},trials=[],rounds=5)
    for i,f in enumerate(d["coupled_dynamic_history"]):
        z=solve(dict(d,leaf_area_index=2.,coupled_dynamic_parameters={**p,key:value},coupled_dynamic_history=[f]))
        row=z["rows"][-1]
        y={**row,**z["summary"],"leaf_psi_mpa":row["hydraulic"]["potentials"][2]}
        c["trials"].append(dict(history_index=i,group=str(i),split="fit" if i<2 else "holdout",observed={output:y[output]}))
    d["dynamic_fit"]=c
    r=run(d)
    fit=r["dynamic_fit"]
    assert fit["holdout_passed"] and not fit["applied"],fit
    assert fit["loss"]<fit["initial_loss"]
    assert fit["parameters"][key]==pytest.approx(value)
    assert "MAE" in respond("برازش چطور بود؟",r)["response"]["answer_fa"]
    c["trials"][-1]["group"]="0"
    with pytest.raises(ValidationError):
        ManualClimateReading(**d)

def test_energy_mesophyll():
    from .test_cl155_integrated_checkpoint import leaf
    r=run(dict(fixture(),leaf_coupling_inputs=leaf(),advanced_model_inputs={"mesophyll_parameters":{"gm":.25,"parameter_basis":"Cc","parameter_reference":"test basis"}}))
    e=get(r,BASE+".coupled_energy.solution")
    assert e["numerical_validation"]["checks"]["mesophyll_flux"]
    assert e["physiology"]["cc_umol_mol"]<e["physiology"]["ci_umol_mol"]

def test_air_loop():
    adv=dict(greenhouse_volume_m3=500,greenhouse_air_exchange_m3_s=.5,air_pressure_kpa=100,
        co2_injection_kg_h=0,substrate_evaporation_kg_h=.1,fog_evaporation_kg_h=0,
        condensation_kg_h=0,dehumidification_kg_h=0,greenhouse_thermal_capacity_j_k=1e6,
        cover_heat_transfer_w_k=100,floor_heat_transfer_w_k=100,floor_temp_c=23,
        net_absorbed_solar_w=12000,net_longwave_loss_w=1000,heating_delivered_w=0,
        sensible_cooling_w=0,dehumidifier_sensible_heat_w=0,condensation_heat_return_fraction=0,
        prediction_seconds=60,air_exchange_basis="indoor_equivalent",thermal_accounting_basis="explicit_fluxes",
        co2_measurement_basis="dry_air",sensitivity_config=dict(perturbations=dict(air_temp_c=.2,rh_percent=1),
            standard_uncertainties=dict(air_temp_c=.1,rh_percent=.5)))
    d=dict(fixture(),outside_temp_c=25,outside_co2_ppm=410,outside_rh_percent=40,
        coupled_dynamic_parameters=dynamic(),coupled_dynamic_history=[forcing()],
        represented_plants=100,cultivation_environment="greenhouse",advanced_model_inputs=adv)
    r=run(d)
    m=get(r,BASE+".greenhouse_mass_balance.solution")
    t=get(r,BASE+".greenhouse_thermodynamics.solution")
    assert m["forecast_valid"] and t["forecast_valid"],(m,t)
    assert t["final"]["co2_ppm"]<700 and m["forecast_co2_ppm"]<700
    assert "exchange" in [s["id"] for s in r["scenario_review"]["scenarios"]]
    assert get(r,DYNAMIC+".sensitivity")["sensitivities"]

def test_memory_bridge():
    from horticalc.climate.private_expert.physiology_input_bridge import prepare
    a=dict(parameter="gm",unit="mol_m2_s",initial_value=.1,tau_increase_h=1,tau_decrease_h=2,
        parameter_source="test model",intervals=[dict(duration_h=1,equilibrium_value=.3,equilibrium_source="test")])
    ph=dict(basis="whole_plant",source_sucrose_mol_l=.5,sink_sucrose_mol_l=.3,source_turgor_mpa=1.,
        sink_turgor_mpa=.8,conductance_l_h_mpa=.001,parameter_source="test model")
    d=dict(fixture(),coupled_dynamic_parameters=dict(dynamic(),vegetative_demand=1),
        coupled_dynamic_history=[forcing()],advanced_model_inputs=dict(physiological_memory_inputs=dict(acclimation=[a]),
        phloem_reserve_inputs=dict(transport=ph)))
    x,audit=prepare(d)
    assert .1<x["coupled_dynamic_parameters"]["gm"]<.3
    r=run(d)
    row=get(r,DYNAMIC)["rows"][0]
    assert row["cc_ppm"]<row["ci_ppm"] and row["allocation"]["allocated_g_c_plant_day"]<1

@pytest.mark.parametrize("d,priority",[
    (dict(leaf_temp_c=20,rh_percent=95),"condensation"),
    (dict(ppfd_umol_m2_s=0),"light"),
    (dict(rootzone_temp_c=7),"rootzone_temp_c"),
    (dict(air_temp_c=34,leaf_temp_c=36),"air_temp_c")])
def test_priority(d,priority):
    r=run(dict(fixture(),**d))
    assert r["scenario_review"]["priority"]["id"]==priority
    assert r["scenario_review"]["priority"]["verify"] in respond("اولویت کدام است؟",r)["response"]["answer_fa"]

@pytest.mark.parametrize("crop",["field_pepper","field_springWheat","field_tomato","field_maize","field_millet","field_sweetCorn"])
def test_pathway(crop):
    r=run(dict(fixture(),crop=crop))["scenario_review"]
    assert bool(r["scenarios"])==(crop in ("field_pepper","field_springWheat","field_tomato"))
    assert not any(x["id"] in ("cool","humidity","carbon") for x in r["scenarios"])

@pytest.mark.parametrize("i",range(1,21))
def test_equations(i):
    from horticalc.climate.private_expert import (leaf_energy_science as en,stomatal_dynamics as st,
        dynamic_hydraulics as h,carbon_balance_science as cb,carbon_capacity as cap,
        mesophyll_science as gm,photoprotection_science as photo,phloem_reserve_science as ph,
        coupled_energy as ce,uncertainty as u,fuzzy,computation)
    t=10+i
    v=st.leaf_vpd(t,t,50)
    assert v==pytest.approx(en.es(t)/2)
    assert st.valid(t,0,50)
    assert st.integrate_water(.3,.3,60,30,1,v,100)==pytest.approx(60*st.water_flux(.3,1,v,100))
    pm=en.penman_monteith(t,100,v,250,10,50,100,1.2)
    assert pm["latent_heat_w_m2"]==pytest.approx(en.latent_heat(t)*pm["signed_water_flux_kg_m2_s"])
    assert h.vulnerability(-i/10,-i/10,4)["potential_loss_percent"]==50
    assert ce.peaked_arrhenius(t,50000,200000,640,25)==pytest.approx(t)
    assert gm.arrhenius(t,50000,25)==pytest.approx(t)
    assert 0<gm.electron_transport(i*100,140,.25,.7)<140
    assert cb.respiration(t,1,t-10,2,-5,40)==2
    assert cb.integrate([dict(time_s=s,net_co2_umol_m2_s=i) for s in (0,60)],60)["net_carbon_g_m2_leaf"]==pytest.approx(i*60*12.011e-6)
    assert cap.leaf_area(2,i,50)==pytest.approx(i/100)
    assert cap.fruit_demand(dict(fruits_per_plant=i,plants_per_m2=2,fruit_fresh_growth_g_day=1,fruit_dry_matter_fraction=.1,fruit_dry_carbon_fraction=.5),1)==pytest.approx(i/10)
    assert cap.vegetative_demand(dict(plants_per_m2=2,vegetative_dry_growth_g_plant_day=i,vegetative_dry_carbon_fraction=.5),1)==i
    assert ph.night_budget(i,12,1)["shortfall_g_c"]==max(12-i,0)
    assert photo.advance_npq(0,1,i,10,20)==pytest.approx(1-math.exp(-i/10))
    assert photo.recovery_analysis([dict(elapsed_s=s,fv_fm=.7+s/1000,protocol_verified=True) for s in (0,i)])["fv_fm_change"]==pytest.approx(i/1000)
    assert abs(photo.fluorescence(dict(fo=10,fm=100,fs=i,fm_prime=80,protocol_verified=True))["energy_partition_residual"])<1e-10
    assert u.classify(u.divide((1,2),(1,2)),1)=="overlap"
    x=fuzzy.triangle(i,0,10,20)
    assert fuzzy.conjunction(x,fuzzy.negation(x))+fuzzy.disjunction(x,1-x)==pytest.approx(1)
    assert computation.ratio(i,i)==1

def test_transport():
    from horticalc.climate.private_expert import mesophyll_science as gm
    p=dict(ci=300,gm=.25,vcmax=80,j=140,oxygen=210,kc=400,ko=280,gamma=42,rd=1,
        parameter_basis="Cc",parameter_reference="test model",variable_j_calibrated=True,measured_assimilation=10)
    r=gm.analyze(dict(mesophyll_parameters=p))
    assert r["variable_j_estimate"]["gm"]>0
    assert r["observed_transport_estimate"]["cc"]==260
    assert abs(r["model"]["diffusion_residual"])<1e-6

def test_summary():
    from horticalc.climate.private_expert import conversation_intelligence as ci,scientific_dialogue as sd,dialogue,dynamic_intelligence as di
    r=run(fixture())
    assert ci.conversation_summary(respond("نور",r)["session"])["turn_count"]==1
    assert dialogue.followup("رطوبت",r)["answer_fa"]
    assert sd.verification(dict(verification_plan=[dict(purpose_fa="برگ")]))==["برگ"]
    assert di.temporal_analysis([fixture(),dict(fixture(),timestamp="2026-12-26T13:00:00+03:30",air_temp_c=29)])[0]["last"]==29

def test_sun_shade():
    from .test_cl155_integrated_checkpoint import leaf
    from horticalc.climate.private_expert import canopy_physiology as cp
    from horticalc.climate.private_expert.physiology_input_bridge import prepare
    d,_=prepare(dict(fixture(),leaf_coupling_inputs=leaf()))
    d.update(leaf_area_index=1,canopy_ground_area_m2=100,direct_ppfd_horizontal=600,diffuse_ppfd_horizontal=400,
        direct_extinction_coefficient=.6,diffuse_extinction_coefficient=.7,leaf_par_absorptance=.85,
        canopy_layer_count=3,canopy_optical_reference="test model",canopy_profile_reference="test profile",
        photosynthesis_ppfd_basis="incident",canopy_layer_parameters=[{} for _ in range(3)])
    z=cp.solve_canopy(d)
    assert z["status"]=="converged",str(z)[:400]
    assert abs(z["optical"]["optical_residual"])<1e-6
    assert z["aggregate"]["crop_net_co2_uptake_mol_s"]>0
