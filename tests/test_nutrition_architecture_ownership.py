"""Regression of canonical ownership after nutrition source transfers."""

from horticalc import (
    injection_acid_review,
    injection_gateway,
    injection_session,
    recommendation,
    recommendation_review,
    solver,
    solver_result,
    solver_review,
    solver_selection,
    solver_variants,
    stock_mitigation,
    stock_solutions,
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
