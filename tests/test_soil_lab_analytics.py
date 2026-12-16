import pytest

from horticalc.soil.soil_lab_analytics import fertility_screen, physical_screen, supplementary_metrics


def exchange(value, method="ammonium_acetate"):
    return {"value": value, "method": method, "unit": "cmolc/kg"}


def test_base_saturation_uses_exchangeable_cations_only():
    rows = {
        "Ca_exchangeable": exchange(5),
        "Mg_exchangeable": exchange(2),
        "K_exchangeable": exchange(0.5),
        "Na_exchangeable": exchange(0.5),
        "CEC": exchange(10),
    }
    assert supplementary_metrics(rows)["base_saturation_calculated_percent"] == pytest.approx(80)
    rows["CEC"] = exchange(0)
    assert supplementary_metrics(rows)["base_saturation_status"] == "invalid_cec"
    rows["CEC"] = exchange(10, "unknown")
    assert "base_saturation_calculated_percent" not in supplementary_metrics(rows)


def test_organic_matter_not_inferred_from_carbon():
    assert supplementary_metrics({"OC": {"value": 2}}) == {}
    assert supplementary_metrics({"OM": {"value": 3}})["organic_matter_reported_percent"] == 3


def test_base_saturation_flags_disagreement():
    rows = {
        "Ca_exchangeable": exchange(5),
        "Mg_exchangeable": exchange(2),
        "K_exchangeable": exchange(0.5),
        "Na_exchangeable": exchange(0.5),
        "CEC": exchange(10),
        "BS": {"value": 60, "method": "ammonium_acetate", "unit": "%"},
    }
    assert supplementary_metrics(rows)["base_saturation_status"] == "reported_calculated_conflict"


def test_soil_schema_and_metadata(api_client):
    schema = api_client.get("/soil-test/schema").json()["measurements"]
    assert schema["OM"]["unit"] == "%"
    assert schema["BS"]["unit"] == "%"
    assert "water_1_2_5" in schema["pH"]["methods"]
    data = {
        "profile": "iran_lab_general",
        "sample_metadata": {
            "lab_number": "Lab-1",
            "field_id": "North",
            "sample_date": "2026-03-10",
            "analysis_date": "2026-03-12",
            "target_yield_t_ha": "6.5",
        },
        "measurements": {
            "pH": {"value": 7.2, "method": "water_1_2_5", "unit": "pH"},
            "OM": {"value": 2.8, "method": "loss_on_ignition", "unit": "%"},
            "BS": {"value": 78.6, "method": "ammonium_acetate", "unit": "%"},
        },
    }
    response = api_client.post("/soil-test/diagnose", json={"data": data})
    assert response.status_code == 200
    report = response.json()
    assert report["sample_metadata"]["field_id"] == "North"
    assert report["derived_metrics"]["organic_matter_reported_percent"] == 2.8
    assert report["derived_metrics"]["base_saturation_reported_percent"] == 78.6
    assert report["numeric_fertilizer_recommendation"] is None
    data["sample_metadata"]["analysis_date"] = "2026-03-09"
    assert api_client.post("/soil-test/diagnose", json={"data": data}).status_code == 422


def test_fertility_screen_requires_all_indicators_and_does_not_hide_hazards():
    good = {
        "pH": "adequate",
        "EC": "non_saline",
        "OC": "adequate",
        "N_total": "adequate",
        "P": "adequate",
        "K": "adequate",
    }
    rows = [
        {"key": key, "status": status, "method": "known", "source": "reference", "bands": [{"status": status}]}
        for key, status in good.items()
    ]
    assert fertility_screen(rows)["score_percent"] == 100
    assert fertility_screen(rows[:-1])["score_percent"] is None
    assert fertility_screen(rows[:-1])["assessed_count"] == 5
    rows.append({"key": "Cd_total", "status": "metal_above"})
    assert fertility_screen(rows)["score_percent"] is None
    assert fertility_screen(rows)["hazard"] is True


def test_physical_screen_respects_moisture_and_measured_depth():
    rows = {"penetration_resistance": {"value": 2.2, "method": "cone_penetrometer_field_capacity", "unit": "MPa"}}
    result = physical_screen(rows, [20, 40], {"root_depth_cm": "30"}, {})
    assert result["root_overlap_cm"] == 10
    assert result["compaction"] == "high_restriction_risk"
    rows["penetration_resistance"]["method"] = "cone_penetrometer_other_moisture"
    result = physical_screen(rows, [20, 40], {}, {})
    assert result["compaction"] == "unknown"
    assert result["root_overlap_cm"] is None


def test_fertility_and_physical_screen_through_real_api(api_client):
    measurements = {
        "pH": {"value": 7.2, "unit": "pH", "method": "saturated_paste_extract"},
        "EC": {"value": 1.2, "unit": "dS/m", "method": "saturated_paste_extract_25c"},
        "OC": {"value": 1.8, "unit": "%", "method": "walkley_black"},
        "N_total": {"value": 0.15, "unit": "%", "method": "kjeldahl"},
        "P": {"value": 30, "unit": "mg/kg_dry_soil", "method": "olsen"},
        "K": {"value": 300, "unit": "mg/kg_dry_soil", "method": "lab_reported_flame_photometry"},
        "penetration_resistance": {"value": 2.2, "unit": "MPa", "method": "cone_penetrometer_field_capacity"},
        "bulk_density": {"value": 1.5, "unit": "g/cm3", "method": "undisturbed_core"},
    }
    data = {
        "profile": "iran_lab_general",
        "sample_depth_cm": [10, 40],
        "sample_metadata": {"root_depth_cm": "25", "atlas_record_id": "field-1"},
        "measurements": measurements,
    }
    response = api_client.post("/soil-test/diagnose", json={"data": data})
    assert response.status_code == 200
    report = response.json()
    assert report["fertility_screen"]["score_percent"] == 100
    assert report["physical_screen"]["root_overlap_cm"] == 15
    assert report["physical_screen"]["compaction"] == "high_restriction_risk"
    assert report["sample_metadata"]["atlas_record_id"] == "field-1"
    assert report["field_use_approved"] is False
    data["sample_metadata"]["root_depth_cm"] = "-1"
    assert api_client.post("/soil-test/diagnose", json={"data": data}).status_code == 422
