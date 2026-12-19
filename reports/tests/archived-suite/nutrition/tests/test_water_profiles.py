import pytest

from horticalc.nutrition.core import (
    augment_water_profile_with_elements,
    compute_solution,
    normalize_water_profile,
    oxide_to_element_mg_l,
    resolve_recipe_water,
)
from horticalc.nutrition.data_io import Fertilizer, load_molar_masses
from horticalc.nutrition.solver import solve_recipe_data


def test_oxide_to_element_helper_matches_internal_rules() -> None:
    mm = load_molar_masses()

    p_element, p_mg_l = oxide_to_element_mg_l(mm, "P2O5", 10.0)
    k_element, k_mg_l = oxide_to_element_mg_l(mm, "K2O", 10.0)
    na_element, na_mg_l = oxide_to_element_mg_l(mm, "Na2O", 10.0)

    assert p_element == "P"
    assert k_element == "K"
    assert na_element == "Na"

    assert p_mg_l == pytest.approx(10.0 * (2 * mm["P"]) / mm["P2O5"], rel=0, abs=1e-12)
    assert k_mg_l == pytest.approx(10.0 * (2 * mm["K"]) / mm["K2O"], rel=0, abs=1e-12)
    assert na_mg_l == pytest.approx(10.0 * (2 * mm["Na"]) / mm["Na2O"], rel=0, abs=1e-12)


def test_augment_water_profile_adds_element_forms_from_normalized_profile() -> None:
    mm = load_molar_masses()
    normalized = normalize_water_profile(mm, {"P": 5.0, "K": 10.0, "SO4": 12.0})

    augmented = augment_water_profile_with_elements(mm, normalized)

    p2o5_mg_l = normalized["P2O5"]
    k2o_mg_l = normalized["K2O"]
    so4_mg_l = normalized["SO4"]

    assert augmented["P"] == pytest.approx(p2o5_mg_l * (2 * mm["P"]) / mm["P2O5"], rel=0, abs=1e-12)
    assert augmented["PO4"] == pytest.approx(p2o5_mg_l * (2 * mm["PO4"]) / mm["P2O5"], rel=0, abs=1e-12)
    assert augmented["K"] == pytest.approx(k2o_mg_l * (2 * mm["K"]) / mm["K2O"], rel=0, abs=1e-12)
    assert augmented["S"] == pytest.approx(so4_mg_l * mm["S"] / mm["SO4"], rel=0, abs=1e-12)


def test_normalize_water_profile_converts_po4_to_p2o5() -> None:
    mm = load_molar_masses()
    normalized = normalize_water_profile(mm, {"PO4": 7.5})

    expected_p2o5 = 7.5 * mm["P2O5"] / (2 * mm["PO4"])

    assert normalized["P2O5"] == pytest.approx(expected_p2o5, rel=0, abs=1e-12)


def test_normalize_water_profile_converts_p_to_p2o5() -> None:
    mm = load_molar_masses()
    normalized = normalize_water_profile(mm, {"P": 5.0})

    expected_p2o5 = 5.0 * mm["P2O5"] / (2 * mm["P"])

    assert normalized["P2O5"] == pytest.approx(expected_p2o5, rel=0, abs=1e-12)


def test_normalize_water_profile_converts_s_to_so4() -> None:
    mm = load_molar_masses()
    normalized = normalize_water_profile(mm, {"S": 3.2})

    expected_so4 = 3.2 * mm["SO4"] / mm["S"]

    assert normalized["SO4"] == pytest.approx(expected_so4, rel=0, abs=1e-12)


@pytest.mark.parametrize("key,value,as_caco3", [("CaCO3", 120.0, 120.0), ("KH", 4.0, 4.0 * 17.848)])
def test_normalize_water_profile_converts_alkalinity_to_hco3(key, value, as_caco3) -> None:
    mm = load_molar_masses()
    normalized = normalize_water_profile(mm, {key: value})
    expected = as_caco3 * mm["HCO3"] / (mm["CaCO3"] / 2.0)
    assert normalized["HCO3"] == pytest.approx(expected, rel=0, abs=1e-12)


def test_co3_water_profile_preserves_carbonate_species_and_charge() -> None:
    mm = load_molar_masses()
    result = compute_solution({"liters": 1.0, "fertilizers": []}, {}, mm, {"CO3": 120.0})
    assert result.water_elements_mg_l["C"] == pytest.approx(120 * mm["C"] / mm["CO3"], rel=0, abs=1e-12)
    assert result.water_ions_mmol_l["CO3^2-"] == pytest.approx(120 / mm["CO3"], rel=0, abs=1e-12)
    assert result.water_ions_meq_l["CO3^2-"] == pytest.approx(-240 / mm["CO3"], rel=0, abs=1e-12)
    assert "HCO3-" not in result.water_ions_mmol_l


def test_solve_recipe_data_preserves_co3_without_inventing_hco3() -> None:
    mm = load_molar_masses()
    ferts = {"K-only": Fertilizer(name="K-only", liquid=False, weight_factor=1.0, comp={"K2O": 1.0})}
    recipe = {"liters": 1.0, "targets": {"K": 50.0}, "fertilizers_allowed": ["K-only"]}
    result = solve_recipe_data(recipe, ferts=ferts, mm=mm, water_profile_data={"mg_per_l": {"CO3": 120.0}})
    assert result.achieved_elements_mg_l["C"] == pytest.approx(120 * mm["C"] / mm["CO3"], rel=0, abs=1e-12)
    assert result.achieved_elements_mg_l.get("HCO3", 0.0) == 0.0
    assert result.achieved_elements_mg_l["K"] == pytest.approx(50.0, rel=0, abs=1e-10)


@pytest.mark.parametrize("value", ["0.123456789", "0.000123456789", "1.23456789012345", "0.01", "1"])
def test_water_detection_limit_roundtrip_preserves_numeric_evidence(value):
    from horticalc.nutrition.validation import measurement_status, parse_measured_value

    normalized = parse_measured_value("<" + value, "Mn")
    assert measurement_status(normalized) == "below_detection_limit"
    assert float(normalized[1:]) == float(value)
    assert parse_measured_value(normalized, "Mn") == normalized


def test_water_detection_limit_precision_survives_calculation_api(api_client):
    reported = "<0.123456789"
    response = api_client.post(
        "/calculate",
        json={"liters": 1000, "water_mg_l": {"Mn": reported}, "fertilizers": []},
    )
    assert response.status_code == 200, response.text
    evidence = response.json()["contribution_balance"]["water_sources"]["well"]["input_evidence"]["Mn"]
    assert evidence["value"] == reported
    assert evidence["status"] == "below_detection_limit"


def test_anonymous_well_example_is_reference_not_personal_water(api_client, isolated_app_root):
    from pathlib import Path
    from shutil import copy2
    from horticalc.nutrition.paths import user_water_profiles_dir

    # No example water is shipped or selected for a real user. Explicit test-only import.
    assert api_client.get("/water-profiles").json() == []
    fixture = Path(__file__).parent / "fixtures/historical-water/agrinest_test_well.yml"
    personal = user_water_profiles_dir(isolated_app_root) / fixture.name
    copy2(fixture, personal)
    catalogue = api_client.get("/water-profiles").json()
    entry = next(item for item in catalogue if item["filename"] == "agrinest_test_well.yml")
    assert entry["deletable"] is True
    response = api_client.get("/water-profiles/agrinest_test_well.yml")
    assert response.status_code == 200
    sample = response.json()
    assert sample["mg_per_l"] == {
        "Ca": 56,
        "Mg": 16.8,
        "Na": 104,
        "Cl": 128,
        "CO3": 0,
        "HCO3": 220,
        "SO4": 72,
        "NO3": 12.4,
        "P": 0.011,
        "K": 3.8,
        "Fe": 0.09,
        "Zn": 0.073,
        "Mn": 0.019,
        "Cu": 0.003,
        "B": 0.32,
    }
    assert "NH4" not in sample["mg_per_l"]
    assert "ro_mg_per_l" not in sample
    assert sample["osmosis_percent"] == 0
    assert "TEST ONLY" in sample["source"]


def test_recipe_water_resolution_preserves_frozen_and_explicit_precedence(tmp_path):
    profile_path = tmp_path / "source.yml"
    profile_path.write_text("mg_per_l:\n  Ca: 42\nosmosis_percent: 25\n", encoding="utf-8")
    embedded = {"mg_per_l": {"Ca": 8}, "osmosis_percent": 30}
    frozen = {"mg_per_l": {"Ca": 19}, "osmosis_percent": 70}
    recipe = {"water_profile": embedded, "stock_solution": {"source_water": frozen}}
    assert resolve_recipe_water(recipe) == (frozen, True)
    assert resolve_recipe_water(recipe, {}) == ({}, False)
    explicit, is_frozen = resolve_recipe_water(recipe, water_profile_path=profile_path)
    assert explicit["mg_per_l"] == {"Ca": 42}
    assert explicit["osmosis_percent"] == 25
    assert not is_frozen
    assert resolve_recipe_water({"water_profile": embedded}) == (embedded, False)
    assert resolve_recipe_water({"water_mg_l": {"Ca": 0}, "osmosis_percent": 0}) == (
        {"mg_per_l": {"Ca": 0}, "ro_mg_per_l": None, "osmosis_percent": 0},
        True,
    )


def test_recipe_water_resolution_keeps_solver_named_resource_boundary(tmp_path):
    profile_path = tmp_path / "external.yml"
    profile_path.write_text("mg_per_l:\n  Ca: 12\n", encoding="utf-8")
    recipe = {"water_profile": str(profile_path)}
    with pytest.raises(ValueError, match="Resource path must stay inside"):
        resolve_recipe_water(recipe)
    profile, frozen = resolve_recipe_water(recipe, allow_recipe_path=True)
    assert profile["mg_per_l"] == {"Ca": 12}
    assert not frozen
