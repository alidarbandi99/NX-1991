import pytest

from api.climate_cloud import _validate_choice, _validate_plan


def test_cloud_cannot_override_local_priority():
    actions = [{"priority": 1}, {"priority": 2}]
    assert _validate_choice({"action_index": 0}, actions) == 0
    for invalid in ({"action_index": 1}, {"action_index": True}, {"action_index": 2}, {"action_index": 0, "dose": 5}):
        with pytest.raises(ValueError):
            _validate_choice(invalid, actions)


def test_cloud_without_credentials_is_explicit(api_client, monkeypatch):
    monkeypatch.delenv("AGRINEST_OPENROUTER_API_KEY", raising=False)
    monkeypatch.delenv("AGRINEST_GROQ_API_KEY", raising=False)
    result = api_client.get("/climate/cloud/capabilities").json()
    assert len(result["providers"]) == 2
    assert not any(row["configured"] for row in result["providers"].values())
    payload = {
        "provider": "both",
        "consent": True,
        "reading": {
            "timestamp": "2026-12-06T12:00:00+03:30",
            "zone_id": "A",
            "air_temp_c": 25,
            "rh_percent": 85,
            "leaf_temp_c": 23,
        },
    }
    assert api_client.post("/climate/cloud/analyze", json=payload).status_code == 503
    assert api_client.post("/climate/cloud/analyze", json={**payload, "consent": False}).status_code == 422



def test_cloud_plan_preserves_all_actions_and_priorities():
    actions = [{"priority": 1}, {"priority": 2}, {"priority": 2}, {"priority": 4}]
    assert _validate_plan({"action_indices": [0, 2, 1, 3]}, actions) == [0, 2, 1, 3]


@pytest.mark.parametrize(
    "output",
    [
        {"action_indices": [1, 0, 2, 3]},
        {"action_indices": [0, 1, 1, 3]},
        {"action_indices": [0, 1, 2]},
        {"action_indices": [False, 1, 2, 3]},
        {"action_indices": [0, 1, 2, 4]},
        {"action_indices": [0, 1, 2, 3], "target": 99},
        {"action_index": 0},
        None,
    ],
)
def test_cloud_rejects_invalid_or_invented_plan(output):
    with pytest.raises(ValueError):
        _validate_plan(output, [{"priority": 1}, {"priority": 2}, {"priority": 2}, {"priority": 4}])



def test_cloud_no_action_keeps_incomplete_local_diagnosis(api_client, monkeypatch):
    monkeypatch.setenv("AGRINEST_OPENROUTER_API_KEY", "test-no-network-call")
    payload = {
        "provider": "nemotron",
        "consent": True,
        "reading": {
            "timestamp": "2026-12-06T12:00:00+03:30",
            "zone_id": "A",
            "air_temp_c": 25,
            "rh_percent": 65,
        },
    }
    response = api_client.post("/climate/cloud/analyze", json=payload)
    assert response.status_code == 200
    result = response.json()
    assert result["cloud_called"] is False
    assert result["reviews"] == []
    assert result["local_expert"]["required_context"] == ["crop", "period", "leaf_vpd_target"]
    assert result["local_expert"]["required_measurements"] == ["leaf_temp_c"]
    assert result["automatic_actuator_commands"] == []
