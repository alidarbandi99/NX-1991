import pytest

from api.climate.cloud import _scientific_context, _validate_choice, _validate_plan
from horticalc.science_reference.climate_core.manual_entry import ManualClimateReading, analyze_manual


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


def test_cloud_context_preserves_all_observations_and_derived_light_without_identifiers():
    reading = ManualClimateReading(
        timestamp="2026-12-15T12:00:00+03:30",
        zone_id="PRIVATE-ZONE",
        station_id="PRIVATE-STATION",
        air_temp_c=25,
        rh_percent=65,
        leaf_temp_c=23,
        ppfd_umol_m2_s=500,
        illuminance_lux=27000,
        indoor_light_spectrum="sunlight",
        outside_temp_c=10,
        outside_rh_percent=80,
        outside_illuminance_lux=54000,
        outdoor_light_spectrum="sunlight",
        outside_radiation_w_m2=450,
        co2_ppm=500,
        outside_co2_ppm=420,
        wind_m_s=0,
        rootzone_temp_c=24,
        rootzone_vwc_percent=30,
    )
    context = _scientific_context(analyze_manual(reading))
    assert len(context["measurements"]) == 14
    assert context["measurements"]["wind_m_s"] == 0
    assert context["light"]["outside"]["ppfd_umol_m2_s"] == 1000
    assert context["inside_minus_outside_co2_ppm"] == 80
    assert context["dli_mol_m2_day"] is None
    assert "PRIVATE" not in repr(context)


def test_farmer_advice_uses_validated_targets_and_condensation():
    reading = ManualClimateReading(
        timestamp="2026-12-15T12:00:00+03:30",
        zone_id="A",
        air_temp_c=32,
        rh_percent=85,
        leaf_temp_c=28,
        outside_temp_c=20,
        outside_rh_percent=40,
        wind_m_s=2,
        illuminance_lux=27000,
        indoor_light_spectrum="sunlight",
        outside_illuminance_lux=54000,
        outdoor_light_spectrum="sunlight",
        crop="pepper",
        period="day",
    )
    report = analyze_manual(reading)
    text = " ".join(report["farmer_advice_fa"])
    assert report["light_snapshot"]["inside"]["ppfd_umol_m2_s"] == 500
    assert report["light_snapshot"]["outside"]["ppfd_umol_m2_s"] == 1000
    assert report["light_snapshot"]["inside_outside_ppfd_ratio_percent"] == 50
    assert "30" in text and "70" in text
    assert "نقطه شبنم" in text and "دریچه‌ها" in text and "سرعت باد" in text
    assert "تخمین طیفی از لوکس" in text
    assert report["automatic_actuator_commands"] == []


def test_cloud_context_includes_psychrometrics_and_equipment_but_no_user_identifiers():
    reading = ManualClimateReading(
        timestamp="2026-12-17T12:00:00+03:30",
        zone_id="PRIVATE-ZONE",
        station_id="PRIVATE-STATION",
        crop="pepper",
        period="day",
        air_temp_c=25,
        rh_percent=65,
        leaf_temp_c=23,
        ppfd_umol_m2_s=0,
        co2_ppm=350,
        ventilation_on=False,
        heating_on=True,
        rootzone_substrate="PRIVATE-SUBSTRATE",
        reference_limits={"co2_ppm": {"min": 700, "max": 900, "reference": "PRIVATE-REFERENCE"}},
    )
    context = _scientific_context(analyze_manual(reading))
    assert context["scope"] == "validated_manual_snapshot_not_a_daily_time_series"
    assert context["crop"] == "pepper" and context["period"] == "day"
    assert context["equipment_states"]["ventilation_on"] is False
    assert context["equipment_states"]["cooling_on"] is None
    assert context["physics"]["absolute_humidity_g_m3"] > 0
    assert context["physics"]["humidity_ratio_kg_kg_dry_air"] is None
    assert context["co2_enrichment_review"]["reason"] == "no_measured_light"
    assert context["light"]["inside"]["ppfd_umol_m2_s"] == 0
    assert context["dli_mol_m2_day"] is None
    assert "PRIVATE" not in repr(context)
