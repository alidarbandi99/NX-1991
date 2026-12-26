from .test_next import campaign
from .test_cl155_integrated_checkpoint import run,fixture,forcing,respond
from horticalc.climate.private_expert.field_calibration import fit_dynamic
from horticalc.climate.private_expert.coupled_dynamic import _solve_dynamic as solve
from horticalc.climate.reference_bank import reference_bank
from unittest.mock import patch
import pytest,json

def test_api_turns():
    from fastapi import FastAPI
    from fastapi.testclient import TestClient
    from api.climate.routes import router
    app=FastAPI()
    app.include_router(router)
    with TestClient(app) as client, patch("api.climate.routes.load_day",return_value=[]):
        path="/climate/expert-question"
        d=fixture()
        r=client.post(path,json=dict(reading=d,question="دمای هوا ۲۶ و رطوبت ۶۰"))
        assert r.status_code==200
        prev=r.json()
        alt=client.post(path,json=dict(reading=d,question="نور ۲۰ درصد کمتر",session=prev["session"])).json()
        assert alt["numeric_scenario"]["conditions"]==dict(air_temp_c=26,rh_percent=60,ppfd_umol_m2_s=640)
        other=client.post(path,json=dict(reading=dict(d,zone_id="2"),question="رطوبت ۳۰",session=prev["session"])).json()
        assert other["numeric_scenario"]["conditions"]==dict(rh_percent=30)
        assert not other["actuator_commands"]

def test_rank():
    d,c,_=campaign(["heat_scale","boundary_scale"],{"leaf_temp_c":.01})
    d["coupled_dynamic_history"]=[dict(forcing(40*i),duration_s=40) for i in range(3)]
    result=fit_dynamic(d,c)
    assert result["jacobian_rank"]<2 and not result["holdout_passed"]

def test_block_holdout():
    d,c,_=campaign(["g1"],{"gs_mol_m2_s":.00001})
    c["trials"][-1]["observed"]["gs_mol_m2_s"]+=.1
    r=fit_dynamic(d,c)
    assert r["status"]=="holdout_failed" and not r["applied"]

def test_multistep():
    d,c,target=campaign(["g1"],{"gs_mol_m2_s":.00001})
    full=[]
    for i,f in enumerate(d["coupled_dynamic_history"]):
        pair=[dict(f,duration_s=20,start_time_s=40*i+j*20) for j in range(2)]
        full+=pair
        z=solve(dict(d,coupled_dynamic_parameters={**d["coupled_dynamic_parameters"],**target},coupled_dynamic_history=pair))
        c["trials"][i].update(start_index=i*2,history_index=i*2+1,observed={"gs_mol_m2_s":z["rows"][-1]["gs_mol_m2_s"]})
    d["coupled_dynamic_history"]=full
    r=fit_dynamic(d,c)
    assert r["holdout_passed"] and r["parameters"]==pytest.approx(target)

@pytest.mark.parametrize("crop",reference_bank()["crop_catalog"])
def test_full_crop(crop):
    r=run(dict(fixture(),crop=crop))
    s=r["scenario_review"]
    assert s["profile"]["crop"]==crop.lower()
    assert s["profile"]["c3_eligible"]==bool(s["scenarios"])
    assert not s["failed"]
    if crop.startswith("field_"):
        assert not {"exchange","carbon","cool","humidity"} & {x["id"] for x in s["scenarios"]}
    json.dumps(s,allow_nan=False)
