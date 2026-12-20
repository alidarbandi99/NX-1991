"""Regression of canonical ownership after nutrition source transfers."""

from horticalc.nutrition import (
    stock_mitigation,
    stock_solutions,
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
    import importlib.util
    from horticalc.industrial import injection_gateway, injection_acid_review
    assert stock_solutions._preview_separation is stock_mitigation._preview_separation
    assert stock_solutions._preview_dilution is stock_mitigation._preview_dilution
    assert importlib.util.find_spec("horticalc.industrial.injection_session") is None
    assert importlib.util.find_spec("horticalc.industrial.stock_solutions") is None
    for name in ("GatewayFrame", "review_gateway_frame", "accept_gateway_frame"):
        assert getattr(injection_gateway, name).__module__ == injection_gateway.__name__
    assert injection_acid_review.acid_sensor_evidence.__module__ == injection_acid_review.__name__


def test_api_uses_same_nutrition_contracts():
    from api.nutrition import solver_v1, payload_v1, preparation_v1, preparation_payload_v1
    assert solver_v1.SolveRequest is payload_v1.SolveRequest
    assert solver_v1.SolveResponse is payload_v1.SolveResponse
    assert preparation_v1.StockPlanRequest is preparation_payload_v1.StockPlanRequest
    assert preparation_v1.StockPlanResponse is preparation_payload_v1.StockPlanResponse


def test_catalogue_screening_has_one_owner():
    assert solver._screen_fertilizer_selection is solver_selection._screen_fertilizer_selection
    assert solver.screen_fertilizer_selection is solver_selection.screen_fertilizer_selection


def test_scientific_draft_delivery_policy_belongs_to_core(api_client):
    # The former live laboratory proposal path is forbidden by the current owner law.
    # Verify both old inputs fail closed, instead of restoring the removed lab module.
    from api.nutrition.payload_v1 import SolveRequest
    from api.nutrition.preparation_payload_v1 import StockPlanRequest
    assert {"lab_context", "tissue_wue"}.isdisjoint(SolveRequest.model_fields)
    assert {"injection", "session_preview", "session_trace"}.isdisjoint(StockPlanRequest.model_fields)
    base = {"targets": {"K": 50}, "fertilizers_allowed": ["KNO₃"], "liters": 10}
    for key, value in (("lab_context", {"decisions": []}), ("tissue_wue", {"composition": {"N": 2.0}, "wue_g_dry_per_l": 1.0})):
        verdict = api_client.post("/solve", json={**base, key: value})
        assert verdict.status_code == 422, verdict.text
    for key in ("injection", "session_preview", "session_trace"):
        verdict = api_client.post("/stock-solutions/plan", json={"recipe": {"liters": 10, "fertilizers": []}, key: {}})
        assert verdict.status_code == 422, verdict.text


def test_nutrition_and_industrial_share_snapshot_identity():
    from horticalc import snapshot_identity
    from horticalc.industrial import industrial_runner, injection_equipment, injection_gateway, injection_report
    from horticalc.nutrition import solver_history, stock_preparation_evidence, public_v1, nutrient_profiles
    for owner in (industrial_runner, injection_equipment, injection_gateway, injection_report,
                  solver_history, stock_preparation_evidence, public_v1, nutrient_profiles):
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


def test_domain_router_owns_moved_routes(api_client):
    from api.science_modules import owners, _under
    expected = {
        "/schema/preferences": "settings", "/preferences": "settings",
        "/schema/fertilizer-comp-keys": "nutrition", "/schema/solver-config": "nutrition",
        "/fertilizers/families": "nutrition", "/fertilizers/chemistry-identities": "nutrition",
        "/schema/acid-bank": "nutrition", "/stock-solutions/migrate-settings": "nutrition",
    }
    for path, owner in expected.items():
        matches = [decl.DOMAIN_NAME for decl, prefixes in owners if any(_under(path, prefix) for prefix in prefixes)]
        assert matches == [owner], path
        method = "POST" if path.endswith("migrate-settings") else "GET"
        response = api_client.request(method, path, **({"json": {"settings": {"mode": "direct"}}} if method == "POST" else {}))
        assert response.status_code == 200, (path, response.text)
