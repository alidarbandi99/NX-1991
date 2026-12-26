"""CL158 regressions: explicit forcing, model graph, reserve feedback and API."""
import pytest
from .test_cl155_integrated_checkpoint import dynamic, forcing, fixture, run, DYNAMIC, get
from horticalc.climate.private_expert.coupled_dynamic import _solve_dynamic
from horticalc.climate.private_expert.dynamic_hydraulics import rootzone_potential


def test_root_retention_and_history():
    p=dict(dynamic(),root_width_c=10,root_optimum_c=24,
           retention_theta_residual=.05,retention_theta_saturated=.55,
           retention_alpha_per_m=2,retention_n=1.6,retention_osmotic_potential_mpa=-.2)
    a=dict(forcing(),soil_psi_mpa=None,rootzone_temp_c=24,rootzone_vwc_percent=40)
    b=dict(a,start_time_s=20,rootzone_temp_c=14,rootzone_vwc_percent=25)
    r=run(dict(fixture(),coupled_dynamic_parameters=p,coupled_dynamic_history=[a,b]))
    trajectory=get(r,DYNAMIC)
    assert trajectory["status"]=="converged"
    x,y=trajectory["rows"]
    assert x["soil_psi_source"]=="calibrated_retention_and_osmotic_potential"
    assert y["soil_psi_mpa"]<x["soil_psi_mpa"]
    assert y["root_factor"]<x["root_factor"]
    assert abs(trajectory["summary"]["water_balance_residual_mmol"])<1e-6
    assert rootzone_potential(40,{**p,"retention_osmotic_potential_mpa":None}) is None
    assert r["model_selection"]["execution_plan"]["primary"]=="dynamic"


def test_canopy_damage_and_sink_feedback():
    p=dict(dynamic(),tpu=8,damage_rate_s=.01,repair_rate_s=.001,light_threshold=500,
           extinction_k=.8,vegetative_demand=1,fruit_demand=.2,storage_g_c_day=0,
           sink_feedback_half_saturation_g_c=1,sink_feedback_min_fraction=.2)
    d=dict(fixture(),leaf_area_index=4,radiation_basis="above_canopy",
           initial_sugar_g_c=2,coupled_dynamic_parameters=p,coupled_dynamic_history=[forcing(),forcing(20)])
    r=_solve_dynamic(d)
    assert r["status"]=="converged",r.get("errors")
    assert r["rows"][0]["damage"]==0  # effective light below threshold
    assert r["rows"][0]["effective_tpu"]==pytest.approx(8*(.2+.8/3))
    assert all(abs(x["reserve"]["mass_residual_g_c"])<1e-9 for x in r["rows"])
    assert r["summary"]["effective_leaf_light_integral_mol_m2"]<r["summary"]["incident_light_integral_mol_m2"]
    assert not r["summary"]["light_integral_is_complete_day"]


def test_actual_expert_endpoint():
    from fastapi import FastAPI
    from fastapi.testclient import TestClient
    from api.climate.routes import router
    app=FastAPI();app.include_router(router)
    with TestClient(app) as c:
        data={"reading":fixture(),"question":"نور و فتوسنتز","locale":"fa"}
        a=c.post("/climate/expert-question",json=data)
        assert a.status_code==200,a.text
        result=a.json()
        assert result["answer"] and result["recommendations"]
        b=c.post("/climate/expert-question",json={**data,"question":"چرا؟","session":result["session"]})
        assert b.status_code==200,b.text
        assert len(b.json()["session"]["turns"])==2
        assert not b.json()["actuator_commands"]
