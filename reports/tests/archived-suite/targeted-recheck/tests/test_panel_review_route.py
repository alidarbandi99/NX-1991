from tests.test_plc_panel_contract import _payload

def test_panel_review_no_dispatch(api_client):
    payload,_ = _payload(api_client)
    data={k:v for k,v in payload["session_preview"].items() if k not in {"main_flow_basis","pumps"}}
    data.update(samples={},channel_targets_l_per_h={"A":10,"B":10},
                panel_intent=dict(route="ble",action="claim",operator_id="owner",request_id="1",expected_revision=0))
    path="/stock-solutions/industrial-runtime/panel-review"
    response=api_client.post(path,json=data)
    assert response.status_code==200,response.text
    result=response.json()
    assert result["hardware_command"] is False and result["authorization"]=="not_authorized"
    assert result["gateway_review"]["device_authentication_verified"] is True
    assert result["plc_panel_request"]["status"]=="prepared_not_sent"
    assert result["plc_panel_request"]["request"]["hardware_command"] is False
    data["communication_ok"]=False
    blocked=api_client.post(path,json=data).json()
    assert blocked["stop_required"] and blocked["plc_panel_request"]["request"] is None
