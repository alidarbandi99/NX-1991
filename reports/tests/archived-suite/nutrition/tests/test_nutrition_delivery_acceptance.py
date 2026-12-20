"""Acceptance of real preparation and session routes for every supported layout."""

import pytest

from tests.stock_layout_cases import CASES, check_layout

LAYOUTS = [
    pytest.param("direct", 0, id="direct"),
    pytest.param("ab", 2, id="ab"),
    *(pytest.param("multi", count, id=f"{count:02d}-tanks") for count in range(2, 13)),
]
MATERIALS = (
    "KNO₃",
    "KH₂PO₄",
    "K₂SO₄",
    "MgSO₄·7H₂O",
    "NH₄H₂PO₄",
    "H₃BO₃",
    "CuSO₄·5H₂O",
    "K₂HPO₄",
    "(NH₄)₂SO₄",
    "NH₄NO₃",
    "CO(NH₂)₂",
    "KCl",
)
PLAN = "/stock-solutions/plan"


def session_payload(client, layout, tank_count):
    channels = tuple("ABCDEFGHIJKL"[:tank_count]) or ("direct",)
    materials = MATERIALS[: tank_count or 2]
    meter = {"raw_unit": "register", "raw_low": 0, "raw_high": 10, "flow_low_m3_h": 0, "flow_high_m3_h": 10}
    capacity = 150 if tank_count else 1200
    pump = {"min_flow_l_per_h": 0, "max_flow_l_per_h": capacity, "calibrated_pressure_bar": 2}
    profile = {
        "profile_id": "nutrition-delivery-acceptance",
        "revision": 1,
        "name": "Nutrition delivery test profile",
        "transport": "manual",
        "flowmeters": dict.fromkeys(("main", *channels), meter),
        "pumps": dict.fromkeys(channels, pump),
        "simultaneous_max_flow_l_per_h": capacity,
    }
    validation = client.post("/stock-solutions/equipment-profile/validate", json=profile)
    assert validation.status_code == 200, validation.text
    flow = {"main": 1 - tank_count / 100, **dict.fromkeys(channels, 0.01 if tank_count else 1)}
    return {
        "recipe": {
            "liters": 1000,
            "fertilizers": [{"name": material, "grams": 10} for material in materials],
            "water_mg_l": {"Ca": 30},
        },
        "settings": {
            "schema_version": 2,
            "mode": layout,
            "tanks": {channel: {"liters": 10, "factor": 100} for channel in channels} if tank_count else {},
            "assignments": dict(zip(materials, channels, strict=True)) if tank_count else {},
        },
        "session_preview": {
            "session_id": "nutrition-delivery",
            "profile": profile,
            "profile_fingerprint": validation.json()["fingerprint"],
            "evaluated_at_s": 101,
            "max_sample_age_s": 2,
            "minimum_main_flow_m3_h": 0.01,
            "tolerance_percent": 5,
            "communication_ok": True,
            "previous_stop_latched": False,
            "main_flow_basis": "carrier" if tank_count else "final",
            "pumps": {
                channel: {**pump, "operating_pressure_bar": 2, "available_liters": 50 if tank_count else 1500}
                for channel in channels
            },
            "samples": {
                channel: {"sampled_at_s": 100, "quality": "good", "raw_unit": "register", "raw": value}
                for channel, value in flow.items()
            },
        },
    }


def plan_response(client, payload, tank_count):
    # The independent owner receives manually declared flow values; not an
    # automatically transferred Nutrition recipe or preparation object.
    response = client.post(PLAN, json=payload)
    assert response.status_code == 422, response.text
    assert any(row["loc"][-1] == "session_preview" and row["type"] == "extra_forbidden"
               for row in response.json()["detail"])
    preparation = {key: payload[key] for key in ("recipe", "settings")}
    response = client.post(PLAN, json=preparation)
    assert response.status_code == 200, response.text
    plan = response.json()
    assert plan["mode"] == payload["settings"]["mode"]
    assert plan["exportable"]
    assert len(plan["tanks"]) == tank_count
    assert plan["final_solution"]["water_elements_mg_per_l"]["Ca"] == pytest.approx(30 * (1 - tank_count / 100))
    preview = payload["session_preview"]
    request = {key: preview[key] for key in ("profile", "profile_fingerprint",
        "evaluated_at_s", "max_sample_age_s", "minimum_main_flow_m3_h", "tolerance_percent",
        "communication_ok", "previous_stop_latched", "samples")}
    # Fixture values are declared independently, not calculated from plan.
    request["channel_targets_l_per_h"] = (
        dict.fromkeys("ABCDEFGHIJKL"[:tank_count], 10) if tank_count else {"direct": 1000}
    )
    if "mode_settings" in preview:
        request["mode_settings"] = preview["mode_settings"]
    response = client.post("/stock-solutions/industrial-runtime/observation-review", json=request)
    assert response.status_code == 200, response.text
    session = response.json()
    assert session["hardware_command"] is False
    assert session["authorization"] == "not_authorized"
    assert session["automatic_restart_allowed"] is False
    return plan, session


@pytest.mark.parametrize("layout,tank_count", LAYOUTS)
@pytest.mark.parametrize(
    "observation,stop_reason",
    [
        pytest.param({}, None, id="valid-flow"),
        pytest.param({"raw": 0}, "insufficient_main_flow", id="no-flow"),
        pytest.param({"sampled_at_s": 98}, "main:invalid_sample_time", id="stale-reading"),
        pytest.param({"sampled_at_s": 102}, "main:invalid_sample_time", id="future-reading"),
        pytest.param({"quality": "fault"}, "main:invalid_sample_quality_or_unit", id="bad-sensor"),
        pytest.param({"communication_ok": False}, "communication_lost", id="disconnected"),
        pytest.param({"previous_stop_latched": True}, "previous_stop_latched", id="latched-stop"),
    ],
)
def test_manual_delivery_from_observed_flow(api_client, layout, tank_count, observation, stop_reason):
    payload = session_payload(api_client, layout, tank_count)
    preview = payload["session_preview"]
    if "communication_ok" in observation or "previous_stop_latched" in observation:
        preview.update(observation)
    else:
        preview["samples"]["main"].update(observation)

    plan, session = plan_response(api_client, payload, tank_count)
    if stop_reason:
        assert stop_reason in session["stop_reasons"]
        assert session["stop_required"]
        assert session["stop_latched_preview"]
        assert session["targets"] is None
        return

    nominal = api_client.post("/calculate", json=payload["recipe"])
    assert nominal.status_code == 200, nominal.text
    assert plan["final_solution"]["fertilizer_elements_mg_per_l"] == pytest.approx(
        nominal.json()["fertilizer_elements_mg_per_l"]
    )
    assert session["stop_required"] is False, session["stop_reasons"]
    assert session["targets"]["final_flow_l_per_h"] == pytest.approx(1000)
    assert len(session["comparisons"]) == (tank_count or 1)
    assert all(row["status"] == "within_tolerance" for row in session["comparisons"])


@pytest.mark.parametrize("layout,tank_count", LAYOUTS)
@pytest.mark.parametrize("review", ["proportional", "fixed_session", "target_ec", "hybrid"])
@pytest.mark.parametrize("disconnect", [False, True], ids=["unverified-sensors", "communication-lost"])
def test_industrial_review_requires_independent_evidence(api_client, layout, tank_count, review, disconnect):
    payload = session_payload(api_client, layout, tank_count)
    preview = payload["session_preview"]
    preview["mode_settings"] = {"mode": review, "industrial_review": True}
    preview["communication_ok"] = not disconnect
    _, session = plan_response(api_client, payload, tank_count)
    mode = session["mode_review"]
    assert mode["mode"] == review
    assert mode["industrial_readiness"]["execution_authorized"] is False
    assert not mode["pump_setpoints"]
    assert session["targets"] is None
    assert session["stop_required"] and session["stop_latched_preview"]
    assert "ec_outlet:invalid_or_missing_sample" in session["stop_reasons"]
    assert "pressure:industrial_limit_required" in session["stop_reasons"]
    assert ("communication_lost" in session["stop_reasons"]) is disconnect


@pytest.mark.parametrize(
    "raw,reverse_osmosis,percent,expected",
    [
        pytest.param(0, 0, 0, 0, id="true-zero"),
        pytest.param(40, 4, 0, 40, id="no-ro"),
        pytest.param(40, 4, 25, 31, id="partial-ro"),
        pytest.param(40, 4, 100, 4, id="all-ro"),
        pytest.param(0, 4, 50, 2, id="zero-in-source-water"),
    ],
)
def test_direct_manual_calculation_blends_measured_water(api_client, raw, reverse_osmosis, percent, expected):
    response = api_client.post(
        "/calculate",
        json={
            "liters": 1000,
            "fertilizers": [],
            "water_mg_l": {"Ca": raw},
            "ro_mg_per_l": {"Ca": reverse_osmosis},
            "osmosis_percent": percent,
        },
    )
    assert response.status_code == 200, response.text
    report = response.json()
    if expected == 0:
        assert report["water_evidence"]["Ca"]["status"] == "explicit_zero"
        assert "Ca" not in report["water_elements_mg_per_l"]
        assert "Ca" not in report["elements_mg_per_l"]
    else:
        assert report["water_elements_mg_per_l"]["Ca"] == pytest.approx(expected)
        assert report["elements_mg_per_l"]["Ca"] == pytest.approx(expected)


@pytest.mark.parametrize("layout", ["direct", "ab", "multi"], ids=["direct", "AB", "12-active"])
@pytest.mark.parametrize(("index", "variant"), CASES)
def test_farmer_stock_challenges(layout, index, variant):
    check_layout(layout, index, variant)

@pytest.mark.parametrize("defect,reason", [
    ("missing_sample", "A:missing_meter_or_sample"),
    ("low_main", "insufficient_main_flow"),
    ("out_of_range", "A:target_outside_calibrated_flow"),
    ("combined_capacity", "simultaneous_capacity_exceeded"),
    ("flow_mismatch", "channel_flow_outside_tolerance"),
    ("unreviewed_mode", "industrial_review_required_for_mode"),
])
def test_manual_industrial_review_never_authorizes_on_defect(api_client, defect, reason):
    profile = {
        "profile_id": "manual-review-independent", "revision": 1,
        "name": "Independent industrial review", "transport": "manual",
        "flowmeters": dict.fromkeys(("main", "A", "B"), {
            "raw_unit": "register", "raw_low": 0, "raw_high": 10,
            "flow_low_m3_h": 0, "flow_high_m3_h": 10}),
        "pumps": dict.fromkeys(("A", "B"), {
            "min_flow_l_per_h": 0, "max_flow_l_per_h": 100, "calibrated_pressure_bar": 2}),
        "simultaneous_max_flow_l_per_h": 100,
    }
    validated = api_client.post("/stock-solutions/equipment-profile/validate", json=profile)
    assert validated.status_code == 200
    request = {
        "profile": profile, "profile_fingerprint": validated.json()["fingerprint"],
        "evaluated_at_s": 101, "max_sample_age_s": 2, "minimum_main_flow_m3_h": 0.01,
        "tolerance_percent": 5, "communication_ok": True, "previous_stop_latched": False,
        "channel_targets_l_per_h": {"A": 10, "B": 10},
        "samples": {k: {"quality": "good", "sampled_at_s": 100, "raw_unit": "register",
                         "raw": v} for k, v in (("main", 0.98), ("A", 0.01), ("B", 0.01))},
    }
    if defect == "missing_sample":
        del request["samples"]["A"]
    elif defect == "low_main":
        request["samples"]["main"]["raw"] = 0
    elif defect == "out_of_range":
        request["channel_targets_l_per_h"]["A"] = 101
    elif defect == "combined_capacity":
        request["channel_targets_l_per_h"] = {"A": 60, "B": 60}
    elif defect == "flow_mismatch":
        request["samples"]["A"]["raw"] = 0.02
    else:
        request["mode_settings"] = {"mode": "target_ec"}
    response = api_client.post("/stock-solutions/industrial-runtime/observation-review", json=request)
    assert response.status_code == 200, response.text
    result = response.json()
    assert reason in result["stop_reasons"]
    assert result["stop_required"] and result["stop_latched_preview"]
    assert result["targets"] is None
    assert not result["hardware_command"]
    assert not result["automatic_restart_allowed"]
    assert not result["mode_review"]["industrial_readiness"]["execution_authorized"]
    for field in ("recipe", "injection", "dispatch"):
        rejected = api_client.post("/stock-solutions/industrial-runtime/observation-review",
                                   json={**request, field: {}})
        assert rejected.status_code == 422
