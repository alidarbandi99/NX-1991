"""Use laboratory findings in the existing optimizer, never as an inferred field dose."""

from copy import deepcopy
from typing import Any

from pydantic import BaseModel, ConfigDict, Field, model_validator

from horticalc.nutrition.chemistry import ALLOWED_TARGET_KEYS
from horticalc.nutrition.priority_solver import MIN_PRIORITY
from horticalc.nutrition.solver_config import DEFAULT_TARGET_PRIORITY
from horticalc.soil.public_v1 import soil_diagnostic_context_v1
from horticalc.tissue.public_v1 import DiagnosisRequest, TissueRequest, tissue_diagnostic_context_v1


class LabNutritionContext(BaseModel):
    model_config = ConfigDict(extra="forbid")
    soil: dict[str, Any] | None = Field(default=None, max_length=24)
    tissue: DiagnosisRequest | None = None
    tissue_priority: int | None = Field(default=None, ge=1, le=3, strict=True)

    @model_validator(mode="after")
    def validate_tissue_priority(self):
        if self.tissue_priority is not None and self.tissue is None:
            raise ValueError("Tissue priority requires tissue diagnostic context")
        return self


def _soil_findings(data):
    for row in soil_diagnostic_context_v1(data):
        if row.get("schema_version") != 1 or row.get("advisory_only") is not True:
            raise ValueError("Unsupported soil advisory context")
        key = {"NO3_N": "N_NO3", "NH4_N": "N_NH4"}.get(row["key"], row["key"])
        if key == "N_total":  # total soil nitrogen is a reserve, not available N
            continue
        if key == "N":
            continue
        status = row["status"]
        direction = {"low": "under", "high": "over"}.get(status)
        if direction and key in ALLOWED_TARGET_KEYS:
            yield {
                "element": key,
                "direction": direction,
                "laboratory": "soil",
                "status": status,
                "value": row["value"],
                "unit": row["unit"],
                "reference": row["selected_rule"],
                "method_reported": row["method_reported"],
                "sampling_depth_cm": row["sampling_depth_cm"],
                "source": row["source"],
            }


def _tissue_findings(data):
    report = tissue_diagnostic_context_v1(data)
    if report.get("schema_version") != 1 or report.get("advisory_only") is not True:
        raise ValueError("Unsupported tissue advisory context")
    for row in report["rows"]:
        key = "N_total" if row["element"] == "N" else row["element"]
        direction = {
            "deficient": "under",
            "below": "under",
            "excess": "over",
            "above": "over",
            "toxicity": "over",
        }.get(row["status"])
        if direction and key in ALLOWED_TARGET_KEYS:
            yield {
                "element": key,
                "direction": direction,
                "laboratory": "tissue",
                "status": row["status"],
                "value": row["value"],
                "unit": row["unit"],
                "reference": report["reference_id"],
                "context": deepcopy(report["context"]),
                "possible_spray_contamination": report["possible_spray_contamination"],
                "source": report["source"],
            }


def apply_lab_priorities(recipe: dict, context: LabNutritionContext) -> dict:
    """Prioritize residuals around existing targets; no soil/tissue-to-dose coefficient.

    The first optimizer tier is a review policy, not a crop-response model.
    Both laboratories remain independent; conflicting evidence is retained but
    not applied. The result is a non-executable scientific draft.
    """
    findings = []
    if context.soil is not None:
        findings.extend(_soil_findings(context.soil))
    if context.tissue is not None:
        findings.extend(_tissue_findings(context.tissue))
    config = deepcopy(recipe["solver_config"])
    priorities = deepcopy(config.get("target_priorities", {}))
    decisions = []
    for key in sorted({row["element"] for row in findings}):
        rows = [row for row in findings if row["element"] == key]
        directions = {row["direction"] for row in rows}
        decision = {"element": key, "evidence": rows, "applied": False}
        if len(directions) != 1:
            decision["reason"] = "conflicting_evidence"
        elif key not in recipe["targets"] or key in config.get("ignored_elements", []):
            decision["reason"] = "no_active_target"
        else:
            direction = next(iter(directions))
            current = priorities.get(key, {}).get(direction, DEFAULT_TARGET_PRIORITY)
            if current == 0:
                decision["reason"] = "report_only_target"
            elif direction == "under" and recipe["targets"][key] == 0:
                decision["reason"] = "zero_target"
            else:
                requested = min(
                    MIN_PRIORITY if row["laboratory"] == "soil" else (context.tissue_priority or MIN_PRIORITY)
                    for row in rows
                )
                effective = min(current, requested)
                priorities.setdefault(key, {})[direction] = effective
                decision.update(applied=True, direction=direction, priority=effective)
        decisions.append(decision)
    if any(row["applied"] for row in decisions):
        # Reuse the existing relative staged optimizer, not a second solver.
        config.update(solver_model="relative_minimax", balanced_nutrients=False, target_priorities=priorities)
        recipe["solver_config"] = config
    return {
        "method": "diagnostic_directional_priority_v1",
        "soil_linked": context.soil is not None,
        "tissue_linked": context.tissue is not None,
        "tissue_priority": (context.tissue_priority or MIN_PRIORITY) if context.tissue is not None else None,
        "decisions": decisions,
        "field_use_approved": False,
        "automatic_actuator_commands": [],
        "numeric_fertilizer_adjustment_mg_per_l": None,
        "sources": [
            "https://ask.ifas.ufl.edu/publication/SS621",
            "https://licultures.omafra.gov.on.ca/en-ca/soil-diagnostics/plant-tissue-analysis",
        ],
    }


def mark_lab_draft(result: dict, review: dict) -> None:
    diagnostics = result["nutrient_diagnostics"]
    feasibility = diagnostics["feasibility"]
    actual = result.get("target_priorities", {})
    review = deepcopy(review)
    for row in review["decisions"]:
        if row["applied"] and actual.get(row["element"], {}).get(row["direction"]) != row["priority"]:
            row.update(applied=False, reason="inactive_solver_objective")
    review["mathematical_application_status"] = feasibility["application_status"]
    diagnostics["lab_priority_review"] = review
    _lock_scientific_draft(diagnostics, feasibility)


def restrict_lab_proposal(proposal: dict, review: dict) -> None:
    mark_lab_draft(proposal["result"], review)
    for result in (proposal.get("comparison") or {}).values():
        if isinstance(result, dict) and "nutrient_diagnostics" in result:
            mark_lab_draft(result, review)
    _lock_scientific_proposal(proposal, "scientific_lab_draft")


def _lock_scientific_draft(diagnostics: dict, feasibility: dict) -> None:
    """Keep a laboratory-derived numerical result non-executable."""
    if feasibility["application_status"] == "verified_targets":
        feasibility["application_status"] = "draft_only"
    if diagnostics.get("manual_nutrient_limits") is not None:
        diagnostics["manual_nutrient_limits"]["can_export_with_warning"] = False


def _lock_scientific_proposal(proposal: dict, reason: str) -> None:
    """Apply the same fail-closed delivery policy to every scientific draft."""
    checks = [proposal["delivery_checks"]]
    checks.extend(item["delivery_checks"] for item in proposal.get("alternatives", {}).values())
    for check in checks:
        check["can_apply"] = False
        if "acceptance" in check:
            check["acceptance"]["scientific_conditional"] = False
        check["can_export_manual"] = False
        check["blocking_reasons"] = sorted({*check["blocking_reasons"], reason})
    proposal["delivery_plan"] = None
    proposal["physical_approval"] = False


def mark_tissue_wue_draft(result_data: dict[str, Any], source: TissueRequest) -> None:
    # Preserve the numerical solver result and record why it is not a field prescription.
    diagnostics = result_data["nutrient_diagnostics"]
    feasibility = diagnostics["feasibility"]
    if "tissue_wue_draft" not in diagnostics:
        diagnostics["tissue_wue_draft"] = {
            "method": "hydrobuddy-tissue-wue-dry-mass",
            "input": source.model_dump(),
            "field_use_approved": False,
            "mathematical_application_status": feasibility["application_status"],
        }
    _lock_scientific_draft(diagnostics, feasibility)


def restrict_tissue_wue_proposal(proposal: dict[str, Any], source: TissueRequest) -> None:
    mark_tissue_wue_draft(proposal["result"], source)
    for result in (proposal.get("comparison") or {}).values():
        if isinstance(result, dict) and "nutrient_diagnostics" in result:
            mark_tissue_wue_draft(result, source)
    _lock_scientific_proposal(proposal, "scientific_wue_draft")
