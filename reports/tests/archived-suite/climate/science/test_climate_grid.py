"""Cross-check physical invariants without importing station data or a controller."""
import pytest
from horticalc.science_reference.climate_core.climate import actual_vapor_pressure_kpa, vpd, dli


@pytest.mark.parametrize("air", [-30, -10, 0, 5, 12, 18, 23, 30, 42, 60])
@pytest.mark.parametrize("rh", [0, 1, 10, 25, 45, 50, 70, 90, 99.99, 100])
@pytest.mark.parametrize("delta", [-10, -5, -2, -0.5, 0, 0.1, 1, 3, 5, 10])
def test_pressure_balance_and_condensation(air, rh, delta):
    ambient = actual_vapor_pressure_kpa(air, rh)
    leaf = air + delta
    saturation = actual_vapor_pressure_kpa(leaf, 100)
    result = vpd(air, rh, leaf)
    deficit = result["vpd_kpa"]
    assert result["leaf_temperature_measured"] and not result["field_use_approved"]
    assert deficit + ambient == pytest.approx(saturation, abs=1e-10)
    air_deficit = vpd(air, rh)["vpd_kpa"]
    assert air_deficit >= -1e-12
    if delta:
        assert (deficit - air_deficit) * delta > 0
    else:
        assert deficit == pytest.approx(air_deficit)
    if rh == 100 and delta < 0:
        assert deficit < 0


@pytest.mark.parametrize("hours", [0, 0.01, 1, 8, 12, 16, 23.99, 24])
@pytest.mark.parametrize("light", [0, 1, 300, 600, 1100, 2200])
def test_integrated_light(light, hours):
    assert dli(light, hours) == pytest.approx(light * hours * 0.0036)
    assert dli(light, hours) == pytest.approx(dli(light * 2, hours / 2))
