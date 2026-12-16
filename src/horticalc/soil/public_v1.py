"""Only matched, unambiguous method-specific evidence may influence priorities."""

from copy import deepcopy

from .soil_interpreter import diagnose_manual


def soil_diagnostic_context_v1(sample: dict) -> tuple[dict, ...]:
    report = diagnose_manual(deepcopy(sample))
    return tuple(
        {
            **deepcopy(row),
            "schema_version": 1,
            "sampling_depth_cm": deepcopy(report.get("sample_depth_cm")),
            "method_reported": report["measurements"][row["key"]].get("method"),
            "advisory_only": True,
        }
        for row in report["operational_assessment"]
        if row["mode"] == "matched_reference" and not row["disagreement"]
    )
