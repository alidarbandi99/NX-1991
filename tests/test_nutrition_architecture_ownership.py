"""Regression of canonical ownership after nutrition source transfers."""

from horticalc.industrial import (
    injection_acid_review,
    injection_gateway,
    injection_session,
    stock_mitigation,
    stock_solutions,
)
from horticalc.nutrition import (
    recommendation,
    recommendation_review,
    solver,
    solver_result,
    solver_review,
    solver_selection,
    solver_variants,
)


def test_solver_result_and_variant_owners():
    assert solver.SolveResult is solver_result.SolveResult
    assert solver._build_solve_result is solver_result._build_solve_result
    assert solver._validate_solve_result is solver_result._validate_solve_result
    assert solver._VariantRunner is solver_variants._VariantRunner
    assert solver._select_solver_variant is solver_variants._select_solver_variant
    assert solver.farmer_fit_score is solver_review.farmer_fit_score


def test_recommendation_uses_same_review():
    assert recommendation._delivery_checks is recommendation_review._delivery_checks
    assert recommendation._farmer_rank is recommendation_review._farmer_rank
    assert recommendation._rank is recommendation_review._rank


def test_stock_mitigation_and_gateway_owners():
    assert stock_solutions._preview_separation is stock_mitigation._preview_separation
    assert stock_solutions._preview_dilution is stock_mitigation._preview_dilution
    assert injection_session.GatewayFrame is injection_gateway.GatewayFrame
    assert injection_session.review_gateway_frame is injection_gateway.review_gateway_frame
    assert injection_session.accept_gateway_frame is injection_gateway.accept_gateway_frame
    assert injection_session.acid_sensor_evidence is injection_acid_review.acid_sensor_evidence


def test_api_uses_same_nutrition_contracts():
    from api import app, nutrition_payload

    assert app.SolveRequest is nutrition_payload.SolveRequest
    assert app.SolveResponse is nutrition_payload.SolveResponse
    assert app.StockPlanRequest is nutrition_payload.StockPlanRequest
    assert app.StockPlanResponse is nutrition_payload.StockPlanResponse


def test_catalogue_screening_has_one_owner():
    assert solver._screen_fertilizer_selection is solver_selection._screen_fertilizer_selection
    assert solver.screen_fertilizer_selection is solver_selection.screen_fertilizer_selection


def test_scientific_draft_delivery_policy_belongs_to_core():
    from api import app
    from horticalc.nutrition import lab_nutrition
    from horticalc.tissue.plant_tissue import TissueRequest

    assert app._mark_tissue_wue_draft is lab_nutrition.mark_tissue_wue_draft
    assert app._restrict_tissue_wue_proposal is lab_nutrition.restrict_tissue_wue_proposal
    for reason, restrict, source in (
        (
            "scientific_wue_draft",
            lab_nutrition.restrict_tissue_wue_proposal,
            TissueRequest(composition={"N": 2.0}, wue_g_dry_per_l=1.0),
        ),
        ("scientific_lab_draft", lab_nutrition.restrict_lab_proposal, {"decisions": []}),
    ):

        def result():
            return {
                "nutrient_diagnostics": {
                    "feasibility": {"application_status": "verified_targets"},
                    "manual_nutrient_limits": {"can_export_with_warning": True},
                }
            }

        def checks():
            return {
                "can_apply": True,
                "can_export_manual": True,
                "acceptance": {"scientific_conditional": True},
                "blocking_reasons": ["existing"],
            }

        proposal = {
            "result": result(),
            "comparison": {"other": result()},
            "delivery_checks": checks(),
            "alternatives": {"other": {"delivery_checks": checks()}},
            "delivery_plan": {"existing": True},
            "physical_approval": True,
        }
        restrict(proposal, source)
        for item in (proposal["result"], proposal["comparison"]["other"]):
            assert item["nutrient_diagnostics"]["feasibility"]["application_status"] == "draft_only"
            assert item["nutrient_diagnostics"]["manual_nutrient_limits"]["can_export_with_warning"] is False
        for check in (proposal["delivery_checks"], proposal["alternatives"]["other"]["delivery_checks"]):
            assert check["can_apply"] is False
            assert check["can_export_manual"] is False
            assert check["acceptance"]["scientific_conditional"] is False
            assert check["blocking_reasons"] == sorted(["existing", reason])
        assert proposal["delivery_plan"] is None
        assert proposal["physical_approval"] is False


def test_nutrition_and_industrial_share_snapshot_identity():
    from api import app
    from horticalc import snapshot_identity
    from horticalc.industrial import (
        industrial_control,
        industrial_runner,
        industrial_session,
        injection_equipment,
        injection_trace,
        stock_injection,
        stock_preparation_evidence,
    )
    from horticalc.nutrition import solver_history

    for owner in (
        app,
        solver_history,
        industrial_control,
        industrial_runner,
        industrial_session,
        injection_acid_review,
        injection_equipment,
        injection_gateway,
        injection_session,
        injection_trace,
        stock_injection,
        stock_preparation_evidence,
    ):
        assert owner.snapshot_fingerprint is snapshot_identity.snapshot_fingerprint
    assert snapshot_identity.snapshot_fingerprint({}) == (
        "44136fa355b3678a1146ad16f7e8649e94fb4fc21fe77e8310c060f61caaff8a"
    )


def test_metrics_accepts_a_projection_without_the_calculation_builder():
    from horticalc.nutrition.metrics import format_npks

    class Concentrations:
        __slots__ = ("elements_mg_l", "oxides_mg_l")

    source = Concentrations()
    source.elements_mg_l = {"N_NO3": 120.0, "N_NH4": 11.0}
    source.oxides_mg_l = {"P2O5": 35.0, "K2O": 190.0}
    assert format_npks(source) == format_npks(
        {"elements_mg_per_l": source.elements_mg_l, "oxides_mg_per_l": source.oxides_mg_l}
    )


def test_domain_router_owns_moved_routes():
    from api import app

    expected = {
        ("GET", "/schema/preferences"): "api.settings",
        ("GET", "/preferences"): "api.settings",
        ("PUT", "/preferences"): "api.settings",
        ("GET", "/schema/fertilizer-comp-keys"): "api.nutrition",
        ("GET", "/schema/solver-config"): "api.nutrition",
        ("GET", "/fertilizers/families"): "api.nutrition",
        ("GET", "/fertilizers/chemistry-identities"): "api.nutrition",
        ("GET", "/schema/acid-bank"): "api.industrial",
        ("POST", "/stock-solutions/migrate-settings"): "api.industrial",
    }
    for (method, path), owner in expected.items():
        matches = [
            route
            for route in app.app.routes
            if getattr(route, "path", None) == path and method in (getattr(route, "methods", None) or ())
        ]
        assert len(matches) == 1, (method, path)
        assert matches[0].endpoint.__module__ == owner
