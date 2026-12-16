"""Scientific review of fertilizer alternatives and the actual delivered inventory."""

from .nutrient_diagnostics import target_deltas
from .solver_problem import _fertilizer_element_contrib_per_g
from .solver_review import farmer_fit_score


def _screen_candidates(recipe, ferts, mm, candidates, result):
    """Screen a useful subset; never remove a grade from the full-bank alternative."""
    diagnostics = result["nutrient_diagnostics"]
    rows = diagnostics["elements"]
    checks = diagnostics["feasibility"]["constraint_checks"]
    fixed = recipe.get("fixed_grams") or {}
    assay = {
        name: _fertilizer_element_contrib_per_g(ferts[name], mm, urea_as_nh4=bool(recipe.get("urea_as_nh4")))
        for name in candidates
    }
    bases = {
        key: rows[key]["water_known_contribution_mg_per_l"]
        + sum(assay[name].get(key, 0) * dose / result["liters"] for name, dose in fixed.items())
        for key in checks
    }
    needs = {
        key
        for key, check in checks.items()
        if check["minimum_mg_per_l"] is not None and bases[key] < check["minimum_mg_per_l"]
    }
    focused = []
    report = {}
    for name in candidates:
        supplies = sorted(key for key in needs if assay[name].get(key, 0) > 0)
        limiting = sorted(
            key
            for key, check in checks.items()
            if check["maximum_mg_per_l"] is not None
            and bases[key] >= check["maximum_mg_per_l"]
            and assay[name].get(key, 0) > 0
        )
        keep = name in fixed or (bool(supplies) and not limiting)
        if keep:
            focused.append(name)
        report[name] = {
            "supplies_needed": supplies,
            "adds_to_exhausted_budget": limiting,
            "included_in_focused_alternative": keep,
        }
    return focused, report


def _delivery_checks(result, plan, error):
    """Use existing stock findings and target bounds, not a second chemistry model."""
    blockers = []
    review = []
    checks = result["nutrient_diagnostics"]["feasibility"]["constraint_checks"]
    delivered = (plan or {}).get("final_solution") or {}
    verified = delivered.get("final_elements_verified_mg_per_l") or {}
    known = delivered.get("elements_mg_per_l") or {}
    if error or plan is None:
        blockers.append("delivery_error")
    else:
        if not plan["complete"] or not plan["exportable"]:
            blockers.append("delivery_incomplete")
        for finding in plan["findings"]:
            code = finding["code"]
            if code == "pair_risk" and finding.get("ph_condition") == "met":
                review.append("magnesium_phosphorus_conditional")
            elif code in {
                "chelate_low_ph",
                "material_changed",
                "insufficient_stock",
                "injection_flow_mismatch",
                "unassigned",
                "pair_risk",
                "solubility_exceeds_screen",
            }:
                blockers.append(code)
            else:
                review.append(code)
        for item in (i for tank in plan.get("tanks", []) for i in tank["ingredients"]):
            screen = item.get("solubility", {})
            if (
                not screen.get("qualification", {}).get("qualified_reference_screen")
                or screen.get("temperature_range", {}).get("status") == "not_checked"
            ):
                review.append("solubility_not_checked")
        chemistry = plan["precipitation_chemistry"]["recipe_linked"]
        reports = [chemistry["carrier"], *chemistry["tanks"].values(), chemistry["fully_mixed_final"]]
        for report in reports:
            if report["status"] == "supersaturation_detected":
                blockers.append("supersaturation_detected")
            elif report["status"] != "sampled_no_supersaturation":
                review.append("chemistry_incomplete")
        if chemistry["complete_mix"].get("status") == "inconsistent_final_evidence":
            blockers.append("inconsistent_final_evidence")
    violations = {}
    for key, check in checks.items():
        low, high = check["minimum_mg_per_l"], check["maximum_mg_per_l"]
        value = verified.get(key)
        lower_bound = value if value is not None else known.get(key)
        if value is None:
            review.append("delivered_water_unknown")
        if high is not None and lower_bound is not None and lower_bound > high + 1e-12 * abs(high):
            violations[key] = lower_bound - high
        elif value is not None and low is not None and value < low - 1e-12 * abs(low):
            violations[key] = value - low
    if violations:
        blockers.append("delivered_target_outside_bounds")
    if result["nutrient_diagnostics"]["feasibility"]["application_status"] != "verified_targets":
        blockers.append("nutrient_targets_unverified")
    if any(verified.get(key) is None for key in checks):
        blockers.append("delivered_targets_unverified")
    manual = result["nutrient_diagnostics"].get("manual_nutrient_limits", {})
    can_export_manual = (
        bool(manual.get("can_export_with_warning"))
        and set(blockers) <= {"nutrient_targets_unverified", "delivered_target_outside_bounds"}
        and all(checks[key]["basis"] == "declared" for key in violations)
    )
    return {
        "can_apply": not blockers,
        **({"can_export_manual": can_export_manual} if manual else {}),
        "blocking_reasons": sorted(set(blockers)),
        "review_reasons": sorted(set(review)),
        "delivered_bound_violations_mg_per_l": violations,
        "delivered_target_deltas": {
            key: target_deltas(target, verified.get(key), known.get(key))
            for key, target in result.get("targets_mg_per_l", {}).items()
        },
    }


def _rank(result, delivery, cost=None):
    """Compare only evaluated alternatives; retain existing user priorities and bounds."""
    feasibility = result["nutrient_diagnostics"]["feasibility"]
    rows = result["nutrient_diagnostics"]["elements"]
    violations = []
    errors = []
    for key, check in feasibility["constraint_checks"].items():
        row = rows[key]
        target = row["target_mg_per_l"]
        final = row["final_known_contribution_mg_per_l"]
        low, high = check["minimum_mg_per_l"], check["maximum_mg_per_l"]
        scale = max(abs(target or 0), abs(low or 0), abs(high or 0), 1e-7)
        violation = max(0, final - high) if high is not None else 0
        if low is not None and row["water_mg_per_l"] is not None:
            violation = max(violation, low - final)
        violations.append(violation / scale)
        if key in result["objective_elements"] and target is not None:
            delta = final - target
            priorities = result["target_priorities"].get(key, {})
            weight = priorities.get("over" if delta > 0 else "under", 1)
            errors.append(abs(delta) / scale * weight)
    return (
        not delivery["can_apply"],
        feasibility["application_status"] != "verified_targets",
        max(violations, default=0),
        sum(violations),
        max(errors, default=0),
        sum(errors),
        len(delivery["blocking_reasons"]),
        *((cost["total_cost"],) if cost is not None else ()),
        len(result["fertilizers"]),
    )


def _delivered_fit_inventory(result, plan):
    """Use the stock planner's computed final inventory for ranking, not a second solver."""
    if not plan or not plan.get("complete") or not plan.get("final_solution"):
        return result
    final = plan["final_solution"]
    diagnostics = result["nutrient_diagnostics"]
    rows = {}
    for key, row in diagnostics["elements"].items():
        # Known contributions and verified values have distinct meanings.
        # Never replace an unknown verified concentration with zero.
        if key not in final["final_elements_verified_mg_per_l"]:
            rows[key] = row
            continue
        rows[key] = {
            **row,
            "water_mg_per_l": final["water_elements_verified_mg_per_l"].get(key),
            "water_known_contribution_mg_per_l": final["water_elements_mg_per_l"].get(key, 0.0),
            "fertilizer_mg_per_l": final["fertilizer_elements_mg_per_l"].get(key, 0.0),
            "final_mg_per_l": final["final_elements_verified_mg_per_l"][key],
            "final_known_contribution_mg_per_l": final["elements_mg_per_l"].get(key, 0.0),
        }
    return {**result, "nutrient_diagnostics": {**diagnostics, "elements": rows}}


def _farmer_rank(result, delivery, cost=None, *, plan=None):
    """Keep safety and declared constraints ahead of avoidable nutritional error."""
    blockers = set(delivery["blocking_reasons"]) - {
        "nutrient_targets_unverified",
        "delivered_targets_unverified",
        "delivered_target_outside_bounds",
    }
    return (
        not delivery["can_apply"],
        len(blockers),
        *farmer_fit_score(_delivered_fit_inventory(result, plan)),
        *((cost["total_cost"],) if cost is not None else ()),
        len(result["fertilizers"]),
    )
