def test_private_water(api_client):
    d=dict(measurements=dict(ECw=3.1,Na=200,Cl=500,Ca=50,Mg=10),use="surface")
    x=api_client.post("/water-test/diagnose",json=d).json()["private_expert"]
    assert x["facts"]["joint_review"] and x["causal_paths"] and x["fuzzy_memberships"]
    assert not x["decision"]["actuator_commands"]
    for k in ("scenario","previous"):
        alt=dict(d,measurements=dict(d["measurements"],ECw=1))
        z=api_client.post("/water-test/expert-question",json=dict(sample=d,question="شوری چرا؟",errors={"ECw":.15},**{k:alt})).json()
        assert "ابهام" in z["answer_fa"] and "2.1" in z["answer_fa"]
    h=api_client.post("/water-test/diagnose",json=dict(d,use="hydroponic")).json()
    assert h["private_expert"]["facts"]["salinity_restriction"] is None
