import copy,math,json,pytest
from .test_cl155_integrated_checkpoint import run,fixture,dynamic,forcing,get,DYNAMIC,respond
from horticalc.climate.private_expert.field_calibration import fit_dynamic,DynamicFit,PARAMETER_LIMITS
from horticalc.climate.private_expert.coupled_dynamic import _solve_dynamic as solve
from horticalc.climate.private_expert.crop_physiology import UNITS
from horticalc.climate.manual_entry import ManualClimateReading
from pydantic import ValidationError

def campaign(keys,outputs,rounds=9,night=False):
    p=dict(dynamic(),root_optimum_c=22,root_width_c=16,conductivity_scale=1,heat_scale=1,boundary_scale=1,
        memory_tau_s=600,damage_rate_s=.002,repair_rate_s=.001,light_threshold=500,extinction_k=.6,
        fruit_demand=.2,vegetative_demand=.4,leaf_expansion_m2_g_c=.04,transport_g_c_day=.9,storage_g_c_day=.8,
        capacity_g_c=1,release_g_c_day=1,gm=.3,ha_vcmax=60000,ha_rd=45000,ha_jmax=42000,
        leaf_temp_min_c=10,leaf_temp_max_c=48)
    light=1300
    co2=760
    if "vcmax25" in keys or "ha_vcmax" in keys:
        light,co2=1900,260
    if "tau_open_s" in keys:p["initial_gs"]=.025
    if "tau_close_s" in keys:p["initial_gs"]=.6
    if "extinction_k" in keys:light=1600
    if "capacity_g_c" in keys:p.update(capacity_g_c=.002,storage_g_c_day=8)
    if "release_g_c_day" in keys:night=True
    if "vegetative_demand" in keys or "fruit_demand" in keys:p["transport_g_c_day"]=3
    d=dict(fixture(),rootzone_temp_c=15,fruit_count=4,initial_starch_g_c=.5 if night else 0,
        leaf_area_index=1.5,radiation_basis="above_canopy" if "extinction_k" in keys else "leaf",
        coupled_dynamic_history=[],coupled_dynamic_parameters=p)
    c=dict(origin="synthetic",bounds={},scales=outputs,trials=[],rounds=rounds)
    target={}
    for k in keys:
        target[k]=p[k]
        c["bounds"][k]=[max(PARAMETER_LIMITS[k][0],p[k]-.2*abs(p[k])),min(PARAMETER_LIMITS[k][1],p[k]+.2*abs(p[k]))]
    for i in range(3):
        f=dict(forcing(40*i),air_temp_c=26+i,ppfd=0 if night else light+50*i,
             co2_ppm=co2+i*25,absorbed_shortwave_w_m2=0 if night else 160+i*15,duration_s=40)
        d["coupled_dynamic_history"].append(f)
        z=solve(dict(d,coupled_dynamic_history=[f]))
        assert z["status"]=="converged",z["errors"]
        row=z["rows"][-1]
        y={**row,**z["summary"],**row.get("reserve",{}),"leaf_psi_mpa":row["hydraulic"]["potentials"][2]}
        c["trials"].append(dict(history_index=i,group=str(i),split="fit" if i<2 else "holdout",observed={k:y[k] for k in outputs}))
    for k in keys:p[k]=c["bounds"][k][0]
    return d,c,target

@pytest.mark.parametrize("k",sorted(PARAMETER_LIMITS))
def test_fit_all(k):
    output=dict(leaf_expansion_m2_g_c="net_carbon_g_plant",capacity_g_c="starch_g_c",storage_g_c_day="starch_g_c",release_g_c_day="starch_g_c",
        transport_g_c_day="growth_g_c",vegetative_demand="growth_g_c",fruit_demand="fruit_growth_g_c",
        root_width_c="leaf_psi_mpa",root_optimum_c="leaf_psi_mpa",conductivity_scale="leaf_psi_mpa",
        damage_rate_s="damage",repair_rate_s="damage",light_threshold="damage",extinction_k="effective_ppfd",
        gm="cc_ppm",heat_scale="leaf_temp_c",boundary_scale="e_mol_m2_s",ha_rd="respiration_umol_m2_s",
        rd25="respiration_umol_m2_s",memory_tau_s="stress_memory").get(k)
    if not output:
        output="gs_mol_m2_s" if k in ("psi50_stomata","psi_slope","tau_open_s","tau_close_s","g0","g1") else "assimilation_umol_m2_s"
    d,c,target=campaign([k],{output:1e-8},3)
    fit=fit_dynamic(d,c)
    assert fit["holdout_passed"] and fit["loss"]<fit["initial_loss"],fit
    assert fit["parameters"][k]==pytest.approx(target[k],rel=1e-5)

def test_joint():
    d,c,target=campaign(["gm","heat_scale","g1"],{"cc_ppm":.1,"leaf_temp_c":.01,"gs_mol_m2_s":.0005})
    d["coupled_dynamic_parameters"].update(gm=.27,heat_scale=1.11,g1=3.63)
    fit=fit_dynamic(d,c)
    assert fit["holdout_passed"] and fit["jacobian_rank"]==3,fit
    assert fit["parameters"]==pytest.approx(target,rel=.005)
    assert fit["loss_history"]==sorted(fit["loss_history"],reverse=True)

def test_leak():
    d,c,_=campaign(["gm"],{"cc_ppm":.1})
    c["trials"][2]["start_index"]=1
    with pytest.raises(ValidationError):DynamicFit(**c)

def test_history_partial():
    r=run(dict(fixture(),coupled_dynamic_history=[forcing()]))
    s=r["scenario_review"]
    assert s["mode"]=="estimated_history" and s["baseline"]
    assert get(r,DYNAMIC)["status"]=="calibration_required"

def test_numeric():
    r=run(fixture())
    old=copy.deepcopy(r)
    a=respond("اگر دمای هوا ۳۰ و رطوبت ۶۰ درصد بشه؟",r)
    b=respond("نور ۲۰ درصد کمتر و CO2 ۸۰۰",r,a["session"])
    s=b["response"]["numeric_scenario"]
    assert s["conditions"]==dict(air_temp_c=30,rh_percent=60,co2_ppm=800,ppfd_umol_m2_s=640)
    assert s["solver_status"]=="converged" and s["delta"]["assimilation_umol_m2_s"]<0
    z=respond("دمای برگ ۲۱",r,b["session"])["response"]["numeric_scenario"]
    assert z["condensation"] and "delta" not in z
    assert r==old and not b["actuator_commands"]
    for q in ["رطوبت ۱۰۱","نور ۳۰۰ لوکس","دما ۷۱"]:
        assert "numeric_scenario" not in respond(q,r)["response"]

@pytest.mark.parametrize("goal",["water","carbon","stress","balanced"])
def test_goals(goal):
    r=run(dict(fixture(),analysis_goal=goal))["scenario_review"]
    assert r["goal"]==goal and r["pareto_front"]
    assert all(not x["dominated_by"] for x in r["scenarios"] if x["id"] in r["pareto_front"])
    if goal=="carbon":
        assert r["scenarios"][0]["values"]["assimilation_umol_m2_s"]==max(x["values"]["assimilation_umol_m2_s"] for x in r["scenarios"])

def test_scope():
    a=fixture()
    record={k:a[k] for k in ("crop","cultivar","growth_stage","zone_id")}
    record["parameters"]={"root_width_c":dict(value=13.,unit=UNITS["root_width_c"],origin="fitted",reference="synthetic fit")}
    r=run(dict(a,crop_calibration=record))
    assert get(r,DYNAMIC)["crop_physiology"]["accepted"]
    record["zone_id"]="other"
    rr=run(dict(a,crop_calibration=record))
    assert not get(rr,DYNAMIC)["crop_physiology"]["accepted"]

from .test_cl155_integrated_checkpoint import BASE
@pytest.mark.parametrize("count",[5,30,100,200])
def test_feedback_loop(count):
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

    d["represented_plants"]=count
    report=run(d)
    z=get(report,BASE+".plant_air_projection")
    assert z["forecast_valid"],z
    assert len(z["trajectory"])==3
    assert report["scenario_review"]["exchange_source"]=="plant_air_projection"
    assert abs(z["change_from_fixed_flux"]["co2_ppm"])>1e-8
    assert sum(20*step["flux"]["crop_transpiration_kg_h"]/3600 for step in z["trajectory"])==pytest.approx(z["transpiration_kg"])
    assert sum(20*step["flux"]["crop_net_co2_uptake_mol_s"] for step in z["trajectory"])==pytest.approx(z["net_co2_mol"])
    assert all(x["iterations"]>=2 and x["residual"]["air_temp_c"]<1e-4 for x in z["trajectory"])
    adv["crop_transpiration_kg_h"]=0
    assert get(run(d),BASE+".plant_air_projection")["status"]=="preserve_independent_fluxes"
