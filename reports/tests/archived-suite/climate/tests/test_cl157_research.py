import pytest
from .test_cl155_integrated_checkpoint import run,fixture,respond,ManualClimateReading
from horticalc.climate.private_expert.snapshot_cache import analyze


@pytest.mark.parametrize("crop,cv", [("pepper","Bell Boy"),("tomato","NC8288"),("eggplant","BL215"),("strawberry","Korona")])
def test_cultivar_scope(crop,cv):
    report=run(dict(fixture(),crop=crop,cultivar=cv,growth_stage="flowering"))
    study=report["research_context"]["study"]
    assert study["matched_cultivar"] and study["stage_match"]
    assert not study["transfer_coefficients"]
    response=respond("برای این رقم در گلدهی چه چیزی مهم است؟",report)
    follow=respond("منبعش؟",report,response["session"])
    assert study["source"] in follow["response"]["answer_fa"]
    assert not follow["response"]["actuator_commands"]


def test_provenance_and_context():
    report=run(fixture())
    assert not report["research_context"]["study"]["matched_cultivar"]
    answer=respond("vcmax25 و jmax از کجا آمده؟",report)["response"]["answer_fa"]
    assert "تخمینی" in answer and "jmax25" in answer
    assert "مدل منتخب" in respond("کدام مدل و عامل اصلی؟",report)["response"]["answer_fa"]


def test_cache_isolation():
    calls=[]
    def compute(reading,history):
        calls.append(True)
        return {"a":[]}
    r=ManualClimateReading(**fixture())
    analyze("test",r,[],compute)["a"].append(1)
    assert not analyze("test",r,[],compute)["a"]
    analyze("other",r,[],compute)
    analyze("test",r,[{"reading":1}],compute)
    analyze("test",r.model_copy(update={"rh_percent":70}),[],compute)
    assert len(calls)==4


def test_replay_uses_selected_energy():
    from .test_cl155_integrated_checkpoint import leaf
    report=run(dict(fixture(),leaf_coupling_inputs=leaf()))
    response=respond("دمای هوا ۲۷",report)["response"]["numeric_scenario"]
    assert response["mode"]=="energy" and response["solver_status"]=="converged"
    assert response["delta"]["leaf_temp_c"]<0
