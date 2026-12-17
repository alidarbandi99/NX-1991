"""Farmer-facing recommendations must respect the same constraints as the climate expert."""

import pytest

from horticalc.science_reference.climate_core.manual_entry import ManualClimateReading, analyze_manual

BASE = {
    "timestamp": "2026-12-17T10:00:00+03:30",
    "zone_id": "A",
    "crop": "pepper",
    "period": "day",
    "air_temp_c": 25,
    "rh_percent": 85,
    "leaf_temp_c": 30,
    "leaf_vpd_target_min_kpa": 0.6,
    "leaf_vpd_target_max_kpa": 1,
    "leaf_vpd_target_reference": "Documented acceptance target",
    "outside_temp_c": 10,
    "outside_rh_percent": 40,
}


def test_conflicting_humidity_advice_is_not_an_independent_command():
    report = analyze_manual(ManualClimateReading.model_validate(BASE))
    text = "\n".join(report["farmer_advice_fa"])
    assert report["expert"]["constraint_conflict"]
    assert report["physics"]["leaf_vpd_kpa"] > 1
    assert "اصلاح آن باید با هدف VPD برگ سازگار باشد" in text
    assert "به حداکثر 70 درصد کاهش دهید" not in text
    assert "دریچه‌ها را تدریجی باز کنید" not in text
    assert "تغییر تهویه را صرفاً بر مبنای رطوبت انجام ندهید" in text
    assert report["automatic_actuator_commands"] == []


def test_feasible_vpd_correction_retains_numerical_action():
    report = analyze_manual(ManualClimateReading.model_validate({**BASE, "leaf_temp_c": 23}))
    action = next(a for a in report["expert"]["actions"] if a["code"] == "vpd_rh_correction")
    assert not report["expert"]["constraint_conflict"]
    assert action["adjustment"] < 0
    assert "با ثابت ماندن دمای فعلی هوا و برگ" in "\n".join(report["farmer_advice_fa"])


@pytest.mark.parametrize("value,status", [(400, "پایین‌تر از"), (800, "در"), (1100, "بالاتر از")])
def test_documented_co2_range_is_visible_without_actuation(value, status):
    report = analyze_manual(
        ManualClimateReading.model_validate(
            {
                **BASE,
                "co2_ppm": value,
                "reference_limits": {"co2_ppm": {"min": 700, "max": 900, "reference": "Documented acceptance range"}},
            }
        )
    )
    assert f"غلظت CO₂ {status} محدوده مستند 700 تا 900 ppm" in "\n".join(report["farmer_advice_fa"])
    assert report["automatic_actuator_commands"] == []


def test_condensation_priority_survives_vpd_constraints():
    report = analyze_manual(ManualClimateReading.model_validate({**BASE, "leaf_temp_c": 20}))
    assert report["physics"]["leaf_condensation_possible"]
    assert report["expert"]["actions"][0]["code"] == "avoid_condensation"
    assert "اولویت فوری جلوگیری از شبنم روی برگ" in "\n".join(report["farmer_advice_fa"])


@pytest.mark.parametrize("rh, leaf, condensation", [(0, 20, False), (100, 20, True), (50, None, None)])
def test_moisture_state_and_missing_pressure(rh, leaf, condensation):
    from math import exp

    from horticalc.science_reference.climate_core.climate import humidity_ratio
    from horticalc.science_reference.climate_core.climate_monitor import climate_reading

    saturation = 0.6108 * exp(17.27 * 25 / (25 + 237.3))
    actual = saturation * rh / 100
    data = climate_reading(25, rh, leaf)
    assert data["actual_vapor_pressure_kpa"] == pytest.approx(actual)
    assert data["saturation_vapor_pressure_kpa"] == pytest.approx(saturation)
    assert data["absolute_humidity_g_m3"] == pytest.approx(actual * 1e6 / (461.5 * 298.15))
    assert data["humidity_ratio_kg_kg_dry_air"] is None
    assert data["leaf_condensation_possible"] is condensation
    measured = climate_reading(25, rh, leaf, atmospheric_pressure_kpa=95)
    assert measured["humidity_ratio_kg_kg_dry_air"] == humidity_ratio(25, rh, 95)
    assert measured["humidity_ratio_kg_kg_dry_air"] == pytest.approx(0.621945 * actual / (95 - actual))


@pytest.mark.parametrize(
    "ppfd, vent, reason",
    [
        (None, False, "light_unknown"),
        (0, False, "no_measured_light"),
        (500, True, "ventilation_active"),
        (500, None, "verify_light_ventilation_and_safety"),
    ],
)
def test_co2_low_range_does_not_imply_enrichment(ppfd, vent, reason):
    report = analyze_manual(
        ManualClimateReading.model_validate(
            {
                **BASE,
                "ppfd_umol_m2_s": ppfd,
                "ventilation_on": vent,
                "co2_ppm": 350,
                "reference_limits": {"co2_ppm": {"min": 700, "max": 900, "reference": "Documented acceptance range"}},
            }
        )
    )
    assert report["expert"]["co2_enrichment_review"]["reason"] == reason
    assert not any(a["metric"] == "co2_ppm" for a in report["expert"]["actions"])
    assert any(r["metric"] == "co2_ppm" and r["status"] == "below" for r in report["expert"]["diagnoses"])
    assert report["automatic_actuator_commands"] == []
