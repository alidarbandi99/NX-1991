"""Only matched, unambiguous method-specific evidence may influence priorities."""

from copy import deepcopy

from ..science_reference.soil_interpreter import diagnose_manual


def soil_diagnostic_context_v1(sample: dict) -> tuple[dict, ...]:
    report = diagnose_manual(deepcopy(sample))
    return tuple(
        deepcopy(row)
        for row in report["operational_assessment"]
        if row["mode"] == "matched_reference" and not row["disagreement"]
    )
