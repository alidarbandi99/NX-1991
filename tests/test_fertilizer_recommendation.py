import pytest

from horticalc.nutrition.recommendation import _delivery_checks


def test_recommendation_uses_active_bank_water_and_existing_solver(api_client):
    bank = api_client.get("/fertilizers").json()
    request = {
        "liters": 1000,
        "targets": {"K": 100},
        "water_profile": {"mg_per_l": {"K": 30}},
        "solver_config": {"solver_model": "relative_minimax"},
    }
    response = api_client.post("/solve/recommend", json=request)
    assert response.status_code == 200, response.text
    proposal = response.json()
    assert proposal["proposal_only"] and not proposal["physical_approval"]
    assert proposal["recommended_names"]
    assert set(proposal["recommended_names"]) <= {row["name"] for row in bank}
    assert not set(proposal["candidate_names"]) & {row["name"] for row in bank if row["solver_max_dose_per_l"] == 0}
    row = proposal["result"]["nutrient_diagnostics"]["elements"]["K"]
    assert row["water_mg_per_l"] == pytest.approx(30, rel=0, abs=1e-12)
    assert row["net_need_mg_per_l"] == pytest.approx(70, rel=0, abs=1e-12)
    assert row["fertilizer_mg_per_l"] == pytest.approx(70, abs=1e-4)
    assert proposal["delivery_plan"]["mode"] == "direct"
    assert proposal["delivery_plan"]["complete"]
    assert not proposal["delivery_plan"]["precipitation_chemistry"]["recipe_linked"]["physical_approval"]
    manual = api_client.post("/solve", json={**request, "fertilizers_allowed": proposal["recommended_names"]})
    assert manual.status_code == 200, manual.text
    assert manual.json()["achieved_elements_mg_per_l"]["K"] == pytest.approx(100, abs=1e-4)
    assert api_client.get("/fertilizers").json() == bank


def test_recommendation_preserves_excess_and_unknown_and_fixed_dose(api_client):
    request = {
        "liters": 1000,
        "targets": {"K": 100, "Ca": 30, "B": 0.3},
        "water_profile": {"mg_per_l": {"K": 20, "Ca": 60}},
        "fertilizers_allowed": ["KNO₃"],
        "fixed_grams": {"KNO₃": 10},
        "solver_config": {"solver_model": "relative_minimax"},
    }
    response = api_client.post("/solve/recommend", json=request)
    assert response.status_code == 200, response.text
    proposal = response.json()
    result = proposal["result"]
    rows = result["nutrient_diagnostics"]["elements"]
    assert rows["Ca"]["water_excess_mg_per_l"] == pytest.approx(30, rel=0, abs=1e-12)
    assert rows["B"]["net_need_mg_per_l"] is None
    assert result["nutrient_diagnostics"]["feasibility"]["application_status"] == "draft_only"
    assert next(row for row in result["fertilizers"] if row["name"] == "KNO₃")["grams"] == 10
    assert proposal["comparison"] is not None


def test_recommendation_uses_supplied_stock_configuration(api_client):
    response = api_client.post(
        "/solve/recommend",
        json={
            "liters": 1000,
            "targets": {"K": 100},
            "water_profile": {"mg_per_l": {"K": 0}},
            "fertilizers_allowed": ["KNO₃"],
            "fixed_grams": {"KNO₃": 10},
            "solver_config": {"solver_model": "relative_minimax"},
            "stock_settings": {
                "mode": "ab",
                "tanks": {"A": {"liters": 10, "factor": 100}, "B": {"liters": 10, "factor": 100}},
            },
        },
    )
    assert response.status_code == 200, response.text
    plan = response.json()["delivery_plan"]
    assert plan is not None
    assert plan["mode"] == "ab"
    assert plan["tanks"]
    assert plan["precipitation_chemistry"]["recipe_linked"]["tanks"]
    assert any("solubility" in item for item in plan["ingredients"])


@pytest.mark.parametrize(
    "payload",
    [
        {"targets": {"K": 100}},
        {"water_profile": {"mg_per_l": {"K": 0}}},
    ],
)
def test_recommendation_requires_explicit_water_and_targets(api_client, payload):
    response = api_client.post("/solve/recommend", json=payload)
    assert response.status_code == 400


def test_recommendation_compares_screened_bank_and_reports_winner(api_client):
    response = api_client.post(
        "/solve/recommend",
        json={
            "liters": 1000,
            "targets": {"K": 100, "Ca": 30},
            "water_profile": {"mg_per_l": {"K": 20, "Ca": 60}},
            "fertilizers_allowed": ["KNO₃"],
            "solver_config": {"solver_model": "relative_minimax"},
        },
    )
    assert response.status_code == 200, response.text
    proposal = response.json()
    assert "Ca" in proposal["screening"]["Yara Tera CALCINIT"]["adds_to_exhausted_budget"]
    assert not proposal["screening"]["Yara Tera CALCINIT"]["included_in_focused_alternative"]
    assert proposal["screening"]["KNO₃"]["included_in_focused_alternative"]
    alternatives = proposal["alternatives"]
    assert set(alternatives) == {"all_bank", "focused_bank", "farmer_selected"}
    assert proposal["rank"] == min(item["rank"] for item in alternatives.values())
    assert proposal["result"]["fertilizers"] == alternatives[proposal["selected_alternative"]]["fertilizers"]
    assert not proposal["delivery_checks"]["can_apply"]
    assert "nutrient_targets_unverified" in proposal["delivery_checks"]["blocking_reasons"]


def test_recommendation_blocks_insufficient_stock_and_returns_actual_settings(api_client):
    response = api_client.post(
        "/solve/recommend",
        json={
            "liters": 1000,
            "targets": {"K": 100},
            "water_profile": {"mg_per_l": {"K": 0}},
            "fixed_grams": {"KNO₃": 10},
            "solver_config": {"solver_model": "relative_minimax"},
            "stock_settings": {
                "mode": "ab",
                "tanks": {"A": {"liters": 0.1, "factor": 100}, "B": {"liters": 0.1, "factor": 100}},
                "assignments": {"KNO₃": "A"},
            },
        },
    )
    assert response.status_code == 200, response.text
    proposal = response.json()
    assert not proposal["delivery_checks"]["can_apply"]
    assert "insufficient_stock" in proposal["delivery_checks"]["blocking_reasons"]
    assert proposal["delivery_plan"]["settings"]["assignments"]["KNO₃"] == "A"
    assert proposal["delivery_plan"]["settings"]["tanks"]["A"]["liters"] == 0.1


def test_delivery_checks_verified_upper_bound_even_without_known_map():
    result = {
        "nutrient_diagnostics": {
            "feasibility": {
                "application_status": "verified_targets",
                "constraint_checks": {"K": {"minimum_mg_per_l": 90, "maximum_mg_per_l": 110}},
            }
        }
    }
    report = {"status": "sampled_no_supersaturation"}
    plan = {
        "complete": True,
        "exportable": True,
        "findings": [],
        "ingredients": [],
        "final_solution": {"final_elements_verified_mg_per_l": {"K": 120}},
        "precipitation_chemistry": {
            "recipe_linked": {"carrier": report, "tanks": {}, "fully_mixed_final": report, "complete_mix": {}}
        },
    }
    checks = _delivery_checks(result, plan, None)
    assert not checks["can_apply"]
    assert checks["delivered_bound_violations_mg_per_l"] == {"K": 10}
    assert "delivered_target_outside_bounds" in checks["blocking_reasons"]


def test_recommendation_prices_equivalent_recipes_by_delivered_mass() -> None:
    from horticalc.nutrition.data_io import Fertilizer, load_molar_masses
    from horticalc.nutrition.recommendation import recommend_fertilizers

    materials = {
        "A": Fertilizer(name="A", liquid=False, weight_factor=1.0, comp={"K2O": 0.4}),
        "B": Fertilizer(name="B", liquid=True, weight_factor=2.0, comp={"K2O": 0.4}),
    }
    recipe = {
        "liters": 1000,
        "targets": {"K": 100},
        "nutrient_bounds_mg_per_l": {"K": {"minimum": 100, "maximum": 100}},
    }

    def recommend(prices):
        return recommend_fertilizers(
            {**recipe, "fertilizer_prices_per_kg": prices},
            ferts=materials,
            mm=load_molar_masses(),
            water_profile_data={"mg_per_l": {"K": 0}},
        )

    for preferred, prices in [("A", {"A": 2, "B": 10}), ("B", {"A": 10, "B": 2})]:
        result = recommend(prices)
        assert result["recommended_names"] == [preferred]
        assert result["result"]["achieved_elements_mg_per_l"]["K"] == pytest.approx(100)
        assert result["cost"]["total_cost"] == pytest.approx(0.6023, rel=1e-3)
        assert result["cost"]["total_cost"] == result["cost"]["cost_per_m3"]
    with pytest.raises(ValueError, match="price per kg"):
        recommend({"A": 2})

    unavailable = recommend_fertilizers(
        {**recipe, "fertilizer_stock_kg": {"A": 0}, "fertilizer_prices_per_kg": {"B": 2}},
        ferts=materials,
        mm=load_molar_masses(),
        water_profile_data={"mg_per_l": {"K": 0}},
    )
    assert unavailable["excluded"]["A"] == "out_of_stock"
    assert unavailable["recommended_names"] == ["B"]


@pytest.mark.parametrize("stock, reason", [({"A": 0}, "out_of_stock"), ({"A": 1}, "fixed_zero")])
def test_zero_fixed_dose_does_not_require_price_or_reenter_suggestions(stock, reason):
    from horticalc.nutrition.data_io import Fertilizer, load_molar_masses
    from horticalc.nutrition.recommendation import recommend_fertilizers

    materials = {name: Fertilizer(name=name, liquid=False, weight_factor=1.0, comp={"K2O": 0.4}) for name in ("A", "B")}
    result = recommend_fertilizers(
        {
            "liters": 1000,
            "targets": {"K": 100},
            "fertilizer_stock_kg": stock,
            "fixed_grams": {"A": 0},
            "fertilizer_prices_per_kg": {"B": 2},
        },
        ferts=materials,
        mm=load_molar_masses(),
        water_profile_data={"mg_per_l": {"K": 0}},
    )
    assert result["excluded"]["A"] == reason
    assert result["candidate_names"] == result["recommended_names"] == ["B"]


@pytest.mark.parametrize(
    "targets, unallocated",
    [
        ({"N_total": 100, "N_NO3": 80, "N_NH4": 20}, {"N_UREA"}),
        ({"N_total": 100, "N_NO3": 100}, {"N_NH4", "N_UREA"}),
        ({"N_total": 100, "N_NO3": 60, "N_NH4": 20, "N_UREA": 20}, set()),
        ({"N_total": 100, "N_NO3": 60}, set()),
        ({"N_total": 100}, set()),
        ({"N_total": 100, "N_NO3": 120}, set()),
    ],
)
def test_farmer_nitrogen_partition_only_infers_unallocated_forms_from_complete_budget(targets, unallocated):
    from horticalc.nutrition.solver import unallocated_nitrogen_forms

    assert unallocated_nitrogen_forms(targets) == unallocated


def test_farmer_form_review_preserves_fixed_doses_and_original_targets():
    from horticalc.nutrition.data_io import load_fertilizers, load_molar_masses
    from horticalc.nutrition.solver import solve_recipe_data

    materials = load_fertilizers()
    names = ["KNO₃", "NH₄NO₃", "CO(NH₂)₂", "KH₂PO₄"]
    targets = {"N_total": 100, "N_NO3": 80, "N_NH4": 20, "K": 160, "P": 16}
    recipe = {"liters": 1000, "targets": targets, "fertilizers_allowed": names}
    water = {"mg_per_l": {"NO3": 0, "NH4": 0, "P": 0, "K": 0}}
    kwargs = {
        "ferts": materials,
        "mm": load_molar_masses(),
        "water_profile_data": water,
        "balance_farmer_draft": True,
    }
    result = solve_recipe_data(recipe, **kwargs).to_dict()
    assert result["targets_mg_per_l"] == targets
    assert result["achieved_elements_mg_per_l"].get("N_UREA", 0) == pytest.approx(0, abs=1e-7)
    assert result["nutrient_diagnostics"]["farmer_form_review"]["unallocated_nitrogen_forms"] == ["N_UREA"]
    assert not result["nutrient_diagnostics"]["farmer_form_review"]["physical_approval"]
    fixed = solve_recipe_data({**recipe, "fixed_grams": {"CO(NH₂)₂": 5}}, **kwargs).to_dict()
    assert next(item["grams"] for item in fixed["fertilizers"] if item["name"] == "CO(NH₂)₂") == 5
    assert fixed["targets_mg_per_l"] == targets


@pytest.mark.parametrize("model", ["relative_minimax", "mass_nnls", "hierarchical"])
def test_farmer_review_does_not_replace_specialist_algorithm(model):
    from horticalc.nutrition.data_io import load_fertilizers, load_molar_masses
    from horticalc.nutrition.solver import solve_recipe_data

    recipe = {
        "liters": 1000,
        "targets": {"N_total": 100, "N_NO3": 80, "N_NH4": 20, "K": 160, "B": 0.1},
        "fertilizers_allowed": ["KNO₃", "NH₄NO₃", "CO(NH₂)₂"],
        "solver_config": {"solver_model": model, "nitrogen_objective_mode": "as_targets"},
    }
    kwargs = {
        "ferts": load_fertilizers(),
        "mm": load_molar_masses(),
        "water_profile_data": {"mg_per_l": {"NO3": 0, "NH4": 0, "K": 0, "B": 0.3}},
    }
    original = solve_recipe_data(recipe, **kwargs).to_dict()
    reviewed = solve_recipe_data(recipe, balance_farmer_draft=True, **kwargs).to_dict()
    assert reviewed["solver_model"] == original["solver_model"] == model
    assert reviewed["fertilizers"] == original["fertilizers"]
    assert reviewed["targets_mg_per_l"] == original["targets_mg_per_l"]


def test_farmer_recommendation_ranks_prepared_inventory_not_nominal_recipe():
    from horticalc.nutrition.recommendation import _delivered_fit_inventory, _farmer_rank

    result = {
        "targets_mg_per_l": {"K": 100},
        "ignored_elements": [],
        "fertilizers": [{"name": "A", "grams": 100}],
        "nutrient_diagnostics": {
            "feasibility": {
                "application_status": "verified_targets",
                "constraint_checks": {"K": {"basis": "declared", "minimum_mg_per_l": 90, "maximum_mg_per_l": 110}},
            },
            "elements": {
                "K": {
                    "target_mg_per_l": 100,
                    "water_mg_per_l": 20,
                    "water_known_contribution_mg_per_l": 20,
                    "fertilizer_mg_per_l": 80,
                    "final_mg_per_l": 100,
                    "final_known_contribution_mg_per_l": 100,
                }
            },
        },
    }
    delivery = {"can_apply": True, "blocking_reasons": []}

    def plan(water, verified=True):
        return {
            "complete": True,
            "final_solution": {
                "water_elements_verified_mg_per_l": {"K": water if verified else None},
                "water_elements_mg_per_l": {"K": water},
                "fertilizer_elements_mg_per_l": {"K": 80},
                "final_elements_verified_mg_per_l": {"K": water + 80 if verified else None},
                "elements_mg_per_l": {"K": water + 80},
            },
        }

    assert _farmer_rank(result, delivery, plan=plan(19)) < _farmer_rank(result, delivery, plan=plan(12))
    assert _farmer_rank(result, delivery, plan=plan(20)) == _farmer_rank(result, delivery)
    row = _delivered_fit_inventory(result, plan(12, False))["nutrient_diagnostics"]["elements"]["K"]
    assert row["water_mg_per_l"] is None and row["final_mg_per_l"] is None
    assert row["final_known_contribution_mg_per_l"] == 92
    assert result["nutrient_diagnostics"]["elements"]["K"]["final_mg_per_l"] == 100
    assert _delivered_fit_inventory(result, {"complete": False}) is result


def test_final_ab_solve_reconciles_carrier_water_like_bank_proposal(api_client):
    request = {
        "liters": 1000,
        "targets": {"K": 100},
        "water_profile": {"mg_per_l": {"K": 30}},
        "fertilizers_allowed": ["KNO₃"],
        "solver_config": {"solver_model": "relative_minimax"},
        "stock_settings": {
            "mode": "ab",
            "tanks": {"A": {"liters": 10, "factor": 100}, "B": {"liters": 10, "factor": 100}},
        },
    }
    proposal = api_client.post("/solve/recommend", json=request)
    assert proposal.status_code == 200, proposal.text
    final = api_client.post("/solve", json={**request, "fertilizers_allowed": proposal.json()["recommended_names"]})
    assert final.status_code == 200, final.text
    result = final.json()
    reconciliation = result["nutrient_diagnostics"]["delivery_water_reconciliation"]
    assert reconciliation["status"] == "converged"
    assert reconciliation["solver_carrier_fraction"] == pytest.approx(
        reconciliation["delivered_carrier_fraction"], abs=1e-10
    )
    assert not reconciliation["physical_approval"]
    assert result["delivery_plan"]["mode"] == "ab"
