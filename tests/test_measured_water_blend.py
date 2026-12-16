import pytest

from horticalc.nutrition.data_io import load_molar_masses


def test_same_measured_blend_reaches_calculator_and_solver(api_client):
    mm = load_molar_masses()
    well = {"K": 120, "S": 20, "Ca": 40, "Mg": 12, "Na": 23, "CO3": 0, "HCO3": 61}
    ro = {"K2O": 4 * mm["K2O"] / (2 * mm["K"]), "SO4": 0, "Ca": 4, "Mg": 2, "Na": 1, "CO3": 4, "HCO3": 6}
    blend = {"osmosis_percent": 65, "ro_mg_per_l": ro}
    calculated = api_client.post("/calculate", json={"liters": 1000, "water_mg_l": well, **blend})
    assert calculated.status_code == 200, calculated.text
    result = calculated.json()
    assert result["water_elements_verified_mg_per_l"]["K"] == pytest.approx(44.6)
    assert result["water_elements_verified_mg_per_l"]["S"] == pytest.approx(7)
    ions = result["water_ions_meq_per_l"]
    assert ions["HCO3-"] == pytest.approx(-(0.35 * 61 + 0.65 * 6) / mm["HCO3"])
    assert ions["CO3^2-"] == pytest.approx(-2 * 0.65 * 4 / mm["CO3"])
    quality = result["water_blend"]
    assert quality["hardness_meq_per_l"] == pytest.approx(ions["Ca+2"] + ions["Mg+2"])
    assert quality["sar"] is not None and quality["rsc_meq_per_l"] is not None

    solution = api_client.post(
        "/solve",
        json={
            "liters": 1000,
            "water_profile": {"mg_per_l": well, **blend},
            "targets": {"K": 100},
            "fertilizers_allowed": ["Kaliumnitrat Multi-K RECI 13,5 - 0 - 46,5"],
        },
    )
    assert solution.status_code == 200, solution.text
    row = solution.json()["nutrient_diagnostics"]["elements"]["K"]
    assert row["water_mg_per_l"] == pytest.approx(44.6)
    assert row["final_mg_per_l"] == pytest.approx(100)


@pytest.mark.parametrize("ro_percent,verified", [(0, 120), (65, None), (100, None)])
def test_unquantified_ro_is_never_assumed_zero(api_client, ro_percent, verified):
    response = api_client.post(
        "/calculate",
        json={"water_mg_l": {"K": 120}, "ro_mg_per_l": {"K": "<2"}, "osmosis_percent": ro_percent},
    )
    assert response.status_code == 200, response.text
    result = response.json()
    assert result["water_elements_verified_mg_per_l"]["K"] == (
        pytest.approx(verified) if verified is not None else None
    )
    assert result["water_elements_mg_per_l"].get("K", 0) == pytest.approx(120 * (1 - ro_percent / 100))
    assert result["water_blend"]["ro_evidence"]["K"] == "<2"


def test_measured_blend_survives_profile_storage(api_client):
    response = api_client.post(
        "/water-profiles",
        json={"name": "Well and RO", "mg_per_l": {"K": 120}, "ro_mg_per_l": {"K": 4}, "osmosis_percent": 65},
    )
    assert response.status_code == 200, response.text
    calculated = api_client.post("/calculate", json={"water_profile_name": response.json()["filename"]})
    assert calculated.status_code == 200, calculated.text
    assert calculated.json()["water_elements_verified_mg_per_l"]["K"] == pytest.approx(44.6)


def test_measured_ro_reaches_stock_final_solution(api_client):
    fertilizer = "Yara Tera CALCINIT"
    response = api_client.post(
        "/stock-solutions/plan",
        json={
            "recipe": {
                "liters": 100,
                "fertilizers": [{"name": fertilizer, "grams": 20}],
                "water_mg_l": {"K": 120},
                "ro_mg_per_l": {"K": 4},
                "osmosis_percent": 65,
            },
            "settings": {"tanks": {"A": {"liters": 1, "factor": 100}}, "assignments": {fertilizer: "A"}},
        },
    )
    assert response.status_code == 200, response.text
    final = response.json()["final_solution"]
    assert final["water_elements_verified_mg_per_l"]["K"] == pytest.approx(44.6 * 0.99)


def test_independent_source_contributions_preserve_unknowns(api_client):
    well = {"K": 120, "NH4": "Trace", "Mn": "<0.01"}
    ro = {"K": 4, "NH4": 0, "Mn": 0}
    blend = {"osmosis_percent": 65, "ro_mg_per_l": ro}
    response = api_client.post("/calculate", json={"water_mg_l": well, **blend})
    assert response.status_code == 200, response.text
    report = response.json()["contribution_balance"]
    sources = report["water_sources"]
    assert report["balanced"]
    assert sources["well"]["known_contribution_mg_per_l"]["K"] == pytest.approx(42)
    assert sources["ro"]["known_contribution_mg_per_l"]["K"] == pytest.approx(2.6)
    assert sources["well"]["data_status"]["N_NH4"] == "trace"
    assert sources["well"]["verified_contribution_mg_per_l"]["Mn"] is None
    assert sources["ro"]["verified_contribution_mg_per_l"]["Mn"] == 0
    assert report["elements"]["N_NH4"]["verified_sum_mg_per_l"] is None
    assert report["elements"]["K"]["known_sum_mg_per_l"] == pytest.approx(44.6)
    response = api_client.post(
        "/solve",
        json={
            "liters": 1000,
            "water_profile": {"mg_per_l": well, **blend},
            "targets": {"K": 100},
            "fertilizers_allowed": ["Kaliumnitrat Multi-K RECI 13,5 - 0 - 46,5"],
        },
    )
    assert response.status_code == 200, response.text
    report = response.json()["nutrient_diagnostics"]["contribution_balance"]
    assert report["balanced"]
    assert report["elements"]["K"]["known_sum_mg_per_l"] == pytest.approx(100)
    assert report["elements"]["K"]["final_residual_mg_per_l"] == pytest.approx(0, abs=1e-9)


def test_stock_dilution_preserves_full_detection_limit_precision(api_client):
    fertilizer = "Yara Tera CALCINIT"
    limit = 0.01234567890123
    response = api_client.post(
        "/stock-solutions/plan",
        json={
            "recipe": {
                "liters": 100,
                "fertilizers": [{"name": fertilizer, "grams": 20}],
                "water_mg_l": {"Mn": f"<{limit!r}"},
                "ro_mg_per_l": {"Mn": f"<{limit!r}"},
                "osmosis_percent": 65,
            },
            "settings": {"tanks": {"A": {"liters": 1, "factor": 100}}, "assignments": {fertilizer: "A"}},
        },
    )
    assert response.status_code == 200, response.text
    final = response.json()["final_solution"]
    expected = limit * 0.99
    assert float(final["water_evidence"]["Mn"]["value"][1:]) == expected
    assert float(final["water_blend"]["ro_evidence"]["Mn"][1:]) == expected
    assert final["water_elements_verified_mg_per_l"]["Mn"] is None


@pytest.mark.parametrize(
    "chemical,density,temperature",
    [
        ("HNO3", 1.2335, 20),
        ("H2SO4", 1.25, 35),
        ("H3PO4", 1.25, 20),
    ],
)
def test_blended_ro_acid_demand_matches_premixed_analysis(api_client, chemical, density, temperature):
    """RO, acid volume and measured temperature must reach the same equilibrium calculation."""
    well = {"HCO3": 146.4, "Ca": 40.0}
    ro = {"HCO3": 24.4, "Ca": 4.0}
    premixed = {key: (well[key] + ro[key]) / 2 for key in well}

    def plan(water, percent=0, measured_ro=None):
        recipe = {"liters": 1000, "fertilizers": [], "water_mg_l": water, "osmosis_percent": percent}
        if measured_ro is not None:
            recipe["ro_mg_per_l"] = measured_ro
        response = api_client.post(
            "/stock-solutions/plan",
            json={
                "recipe": recipe,
                "settings": {
                    "mode": "direct",
                    "temperature_policy": "research_range",
                    "carrier_temperature": {
                        "temperature_c": temperature,
                        "chemistry_evidence": {"measured_ph": 7.5},
                    },
                    "irrigation_acid": {
                        "chemical": chemical,
                        "target_ph": 5.8,
                        "concentration_wt_percent": 38,
                        "density_g_ml": density,
                        "water_temperature_c": temperature,
                        "water_temperature_source": "measured",
                    },
                },
            },
        )
        assert response.status_code == 200, response.text
        return response.json()

    blended = plan(well, 50, ro)
    reference = plan(premixed)
    acid = blended["delivery"]["irrigation_acid"]
    expected = reference["delivery"]["irrigation_acid"]
    assert acid["status"] == expected["status"] == "estimated"
    assert acid["model_temperature_c"] == temperature
    assert acid["temperature_source"] == "measured"
    assert not acid["temperature_assumed"]
    assert acid["alkalinity_basis"] == "bicarbonate_only_approximation"
    assert blended["final_solution"]["water_elements_verified_mg_per_l"]["Ca"] == pytest.approx(22)
    for field in (
        "estimated_product_g",
        "estimated_product_ml",
        "estimated_product_liters",
        "water_alkalinity_mg_l_as_caco3",
        "estimated_final_mg_l",
    ):
        assert acid[field] == pytest.approx(expected[field])
    assert acid["estimated_product_g"] > 0
    assert acid["estimated_product_ml"] == pytest.approx(acid["estimated_product_g"] / density)
    assert acid["estimated_product_liters"] == pytest.approx(acid["estimated_product_ml"] / 1000)
    assert acid["estimated_treated_water_liters"] + acid["estimated_product_liters"] == pytest.approx(1000)
    assert not acid["hardware_command"]
