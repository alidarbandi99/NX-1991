from .test_cl155_integrated_checkpoint import fixture, leaf, dynamic, forcing, run, BASE, get
from .test_feedback import test_air_loop as _air_fixture
from . import test_feedback


def test_model_precedence():
    assert run(fixture())["model_selection"]["selected"]=="screening"
    r=run(dict(fixture(),leaf_coupling_inputs=leaf()))["model_selection"]
    assert r["selected"]=="energy" and r["energy_comparisons"]
    r=run(dict(fixture(),coupled_dynamic_parameters=dynamic(),coupled_dynamic_history=[forcing()]))
    assert r["model_selection"]["selected"]=="dynamic"


def test_scope_and_hazard():
    for extra in (dict(crop="field_maize"),dict(leaf_temp_c=19,rh_percent=95)):
        r=run(dict(fixture(),**extra))["model_selection"]
        assert r["selected"]=="physics" and r["blocked"] and not r["field_validated"]


def test_feedback_perturbs_air_and_plant(monkeypatch):
    reports=[]
    def capture(data):
        reports.append(run(data))
        return reports[-1]
    monkeypatch.setattr(test_feedback,"run",capture)
    _air_fixture()
    trials=get(reports[0],BASE+".plant_air_projection.exchange_trials")
    assert len(trials)==2
    for field in ("co2_ppm","leaf_temp_c","net_co2_mol","transpiration_kg"):
        assert trials[0]["delta"][field]*trials[1]["delta"][field]<0
