def test_private_tissue(api_client):
    d=dict(reference_id="cucumber_flower",composition=dict(N=1,P=.5,B=101,Fe=20),sample_matches_reference=True,possible_spray_contamination=False)
    x=api_client.post("/plant-tissue/diagnose",json=d).json()["private_expert"]
    assert x["facts"]["dual_review"] and x["causal_paths"] and x["fuzzy_memberships"]
    assert "Fe" not in x["evidence"] and x["joint_blocked"]
    assert not x["decision"]["actuator_commands"]
    old=dict(d,composition=dict(d["composition"],N=3))
    z=api_client.post("/plant-tissue/expert-question",json=dict(sample=d,question="چرا نیتروژن؟",scenario=old)).json()
    assert "+2" in z["answer_fa"] and not z["actuator_commands"]
    alt=api_client.post("/plant-tissue/diagnose",json=dict(d,possible_spray_contamination=True)).json()
    assert "B" not in alt["private_expert"]["evidence"]
