"""Validated diagnostic evidence for optional advisory consumers."""

from copy import deepcopy

from .plant_tissue import TissueRequest as TissueRequest
from .tissue_diagnosis import DiagnosisRequest as DiagnosisRequest
from .tissue_diagnosis import diagnose


def tissue_diagnostic_context_v1(sample: DiagnosisRequest) -> dict:
    report = diagnose(DiagnosisRequest.model_validate(sample.model_dump()))
    return {
        **deepcopy({key: report[key] for key in ("reference_id", "source", "rows", "context", "evidence")}),
        "schema_version": 1,
        "advisory_only": True,
        "possible_spray_contamination": sample.possible_spray_contamination,
    }
