"""Private expert contracts: change of sample, missing evidence and owner isolation."""
from pathlib import Path
import ast
import importlib

OWNER="soil"
ENDPOINT="/soil-test"
SAMPLE={'data': {'profile': 'iran_lab_general', 'lab_reference_profile': 'royan_report_examples', 'measurements': {'P': {'value': 10, 'unit': 'mg/kg_dry_soil', 'method': 'olsen'}}}}


def test_expert_is_private():
    expert=importlib.import_module("horticalc."+OWNER+".private_expert")
    files=Path(expert.__file__).parent
    layers={"knowledge","computation","inference","fuzzy","causal","uncertainty","decision"}
    assert layers <= {p.stem for p in files.glob("*.py")}
    for path in files.glob("*.py"):
        for node in ast.walk(ast.parse(path.read_text(encoding="utf-8"))):
            if isinstance(node,ast.ImportFrom):
                assert node.level<=2
                assert not (node.module or "").startswith(("api.","horticalc."))
            if isinstance(node,ast.Import):
                assert not any(n.name.startswith(("api.","horticalc.")) for n in node.names)


def test_seven_layer_dialogue(api_client):
    report=api_client.post(ENDPOINT+"/diagnose",json=SAMPLE).json()["private_expert"]
    assert report["architecture"]=="private_seven_layer_v845"
    assert report["inference_trace"] and report["causal_paths"]
    assert all(not x["causality_confirmed"] for x in report["causal_paths"])
    assert report["missing_uncertainty"] and not report["field_validated"]
    assert report["decision"]["automatic_control"] is False
    url=ENDPOINT+"/expert-question"
    key=next(iter(report["fuzzy_memberships"]))
    request=dict(sample=SAMPLE,question=key)
    current=api_client.post(url,json=request).json()
    assert key in current["session"]["keys"]
    again=api_client.post(url,json=dict(request,question="منبع",session=current["session"])).json()
    assert key in again["answer_fa"] and not again["automatic_execution"]
    for errors in ({key:-1},{"unregistered_key":1}):
        assert api_client.post(url,json=dict(request,errors=errors)).status_code==422
    changed=api_client.post(url,json=dict(request,errors={key:.2},previous=SAMPLE,scenario=SAMPLE)).json()
    assert "خطای اعلامی" in changed["answer_fa"] and "تغییر فرضی" in changed["answer_fa"]
    assert "روند" in changed["answer_fa"] and not changed["actuator_commands"]
