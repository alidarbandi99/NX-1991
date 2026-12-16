"""Review resolved nutrition inputs without access to the solver or application globals."""

from horticalc.industrial.injection_session import preview_injection_session
from horticalc.industrial.injection_trace import preview_session_trace
from horticalc.industrial.stock_injection import plan_stock_injection
from horticalc.industrial.stock_preparation_evidence import verify_prepared_acid_receipt
from horticalc.industrial.stock_solutions import plan_stock_solutions


def plan_preparation_v1(
    recipe,
    water,
    settings,
    materials,
    molar_masses,
    *,
    suggest_assignments,
    assess_chemistry,
    preview_separation,
    preview_dilution,
    acid_receipt_fingerprint,
    injection,
    session_preview,
    session_trace,
) -> dict:
    result = plan_stock_solutions(
        recipe,
        water,
        settings,
        materials,
        molar_masses,
        suggest_assignments=suggest_assignments,
        assess_chemistry=assess_chemistry,
        preview_separation=preview_separation,
        preview_dilution=preview_dilution,
    )
    if acid_receipt_fingerprint is not None:
        result["delivery"]["confirmed_acid_receipt_fingerprint"] = verify_prepared_acid_receipt(
            result, acid_receipt_fingerprint
        )
    if sum(item is not None for item in (injection, session_preview, session_trace)) > 1:
        raise ValueError("Choose manual injection planning, session preview or session trace")
    if injection is not None:
        result["injection_plan"] = plan_stock_injection(result, injection)
    if session_preview is not None:
        result["session_preview"] = preview_injection_session(result, session_preview)
    if session_trace is not None:
        result["session_trace"] = preview_session_trace(result, session_trace)
    return result
