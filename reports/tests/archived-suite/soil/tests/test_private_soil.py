def test_private_soil(api_client):
    d=dict(data=dict(profile="iran_lab_general",lab_reference_profile="royan_report_examples",measurements={
        "EC":dict(value=8,unit="dS/m",method="saturated_paste_extract_25c"),
        "P":dict(value=10,unit="mg/kg_dry_soil",method="olsen")}))
    x=api_client.post("/soil-test/diagnose",json=d).json()["private_expert"]
    assert x["facts"]["mixed_review"] and x["causal_paths"] and x["fuzzy_memberships"]
    assert not x["decision"]["actuator_commands"]
    old=dict(data=dict(d["data"],sample_depth_cm=[10,20]))
    z=api_client.post("/soil-test/expert-question",json=dict(sample=d,question="فسفر چرا؟",previous=old)).json()
    assert "متفاوت" in z["answer_fa"] and not z["actuator_commands"]
    d["data"]["measurements"]["P"]["method"]="unknown"
    other=api_client.post("/soil-test/diagnose",json=d).json()["private_expert"]
    assert "P" not in other["evidence"] and not other["facts"].get("mixed_review")
