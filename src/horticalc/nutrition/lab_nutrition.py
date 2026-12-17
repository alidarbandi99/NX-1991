"""Nutrition-owned, data-only laboratory inputs. Both bridges are locked OFF."""

from copy import deepcopy
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, FiniteFloat

from .chemistry import ALLOWED_TARGET_KEYS


class LabAssay(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    value: FiniteFloat | None = Field(ge=0)
    unit: Literal["mg/kg_dry_soil", "mg/kg_dry_tissue", "%_dry_mass"]


class LabNutritionContext(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    soil: dict[str, LabAssay] | None = Field(default=None, max_length=24)
    tissue: dict[str, LabAssay] | None = Field(default=None, max_length=24)

    # No diagnostics, WUE, solver configuration, or calculated dose is accepted.
    def model_post_init(self, __context: Any) -> None:
        for values, allowed_units in (
            (self.soil, {"mg/kg_dry_soil", "%_dry_mass"}),
            (self.tissue, {"mg/kg_dry_tissue", "%_dry_mass"}),
        ):
            if values is None:
                continue
            if set(values) - (ALLOWED_TARGET_KEYS | {"N"}):
                raise ValueError("Unknown laboratory element")
            for assay in values.values():
                if assay.unit not in allowed_units:
                    raise ValueError("Laboratory unit does not match sample type")
                if assay.value is not None and assay.unit == "%_dry_mass" and assay.value > 100:
                    raise ValueError("Invalid dry-mass percentage")


def apply_lab_priorities(recipe: dict, context: LabNutritionContext) -> dict:
    """Retired diagnostic bridge: never call an external laboratory or modify a recipe."""
    raise ValueError("Soil and tissue nutrition contributions are not enabled")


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


def mark_tissue_wue_draft(result_data: dict[str, Any], source: Any) -> None:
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


def restrict_tissue_wue_proposal(proposal: dict[str, Any], source: Any) -> None:
    mark_tissue_wue_draft(proposal["result"], source)
    for result in (proposal.get("comparison") or {}).values():
        if isinstance(result, dict) and "nutrient_diagnostics" in result:
            mark_tissue_wue_draft(result, source)
    _lock_scientific_proposal(proposal, "scientific_wue_draft")
