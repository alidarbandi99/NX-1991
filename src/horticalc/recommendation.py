"""Read-only, editable fertilizer proposals using the existing scientific engine."""

import math

from .material_quality import audit_material, material_family
from .nutrient_diagnostics import target_deltas
from .solver import solve_recipe_data
from .solver_problem import _fertilizer_element_contrib_per_g, _fertilizer_stock_kg
from .solver_review import farmer_fit_score, farmer_form_review_enabled, unallocated_nitrogen_forms
from .stock_acid import AcidProduct
from .stock_models import StockSettings, StockWater
from .stock_compatibility import CHELATES, METAL_SALTS, metal_form
from .stock_delivery_balance import dilute_stock_water
from .stock_solutions import plan_stock_solutions
from .validation import non_negative_float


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


def _delivery_inputs(recipe, result, settings):
    if settings.mode in ("ab", "multi"):
        settings = settings.model_copy(update={"fractional_allocation": True})
    if settings.irrigation_acid:
        settings = settings.model_copy(update={"acid_targets_mg_l": recipe.get("targets", {})})
    delivery_recipe = {
        "liters": result["liters"],
        "fertilizers": result["fertilizers"],
        "ph_adjuster_names": recipe.get("ph_adjuster_names", []),
        "urea_as_nh4": recipe.get("urea_as_nh4", False),
        "inventory_uncertainty": recipe.get("inventory_uncertainty"),
    }
    return delivery_recipe, settings


def solve_with_delivery_water(
    recipe, *, ferts, mm, water_profile_data, stock_settings, evaluate_remedies=False, balance_farmer_draft=False
):
    """Reconcile the existing solver's water inventory with actual stock withdrawal volumes.

    Only the original water sample is diluted; fixed acid doses remain ordinary
    solver materials. Empty tanks are not counted. Unknown evidence stays unknown.
    A nonconvergent or incomplete plan is never an approved delivery.
    """
    source_water = StockWater(
        mg_per_l=water_profile_data.get("mg_per_l") or {},
        ro_mg_per_l=water_profile_data.get("ro_mg_per_l"),
        osmosis_percent=water_profile_data.get("osmosis_percent", 0),
    )
    fraction = 1.0
    status = "not_converged"
    actual_fraction = None
    for attempt in range(1, 7):
        result = solve_recipe_data(
            recipe,
            ferts=ferts,
            mm=mm,
            water_profile_data=dilute_stock_water(source_water, fraction, mm),
            evaluate_remedies=evaluate_remedies,
            balance_farmer_draft=balance_farmer_draft,
        ).to_dict()
        delivery_recipe, settings = _delivery_inputs(recipe, result, stock_settings)
        try:
            plan = plan_stock_solutions(
                delivery_recipe,
                source_water,
                settings,
                ferts,
                mm,
                suggest_assignments=settings.mode != "direct",
                assess_chemistry=False,
            )
        except (ValueError, OverflowError):
            status = "delivery_unavailable"
            break
        if not plan["complete"]:
            status = "delivery_unavailable"
            break
        actual_fraction = plan["delivery"]["carrier_water_liters"] / result["liters"]
        if math.isclose(fraction, actual_fraction, rel_tol=0, abs_tol=1e-10):
            status = "converged"
            break
        if attempt < 6:
            fraction = actual_fraction
    result["nutrient_diagnostics"]["delivery_water_reconciliation"] = {
        "status": status,
        "iterations": attempt,
        "solver_carrier_fraction": fraction,
        "delivered_carrier_fraction": actual_fraction,
        "basis": "finished_solution_additive_volume",
        "physical_approval": False,
    }
    return result


def solve_nutrition(
    recipe,
    *,
    ferts,
    mm,
    water_profile_data,
    stock_settings=None,
    evaluate_remedies=False,
    balance_farmer_draft=False,
    reconcile_delivery=False,
):
    """Single dispatch for bank proposals and final nutrition calculations.

    Ordinary A/B and multi-tank solves always reconcile the actual carrier
    water. Callers must omit stock settings for advisory-only lab drafts.
    Direct delivery is reconciled when explicitly requested or balancing.
    """
    if stock_settings is not None and (
        reconcile_delivery or balance_farmer_draft or stock_settings.mode in ("ab", "multi")
    ):
        if water_profile_data is None:
            raise ValueError("Provide the resolved water profile for delivery reconciliation")
        return solve_with_delivery_water(
            recipe,
            ferts=ferts,
            mm=mm,
            water_profile_data=water_profile_data,
            stock_settings=stock_settings,
            evaluate_remedies=evaluate_remedies,
            balance_farmer_draft=balance_farmer_draft,
        )
    return solve_recipe_data(
        recipe,
        ferts=ferts,
        mm=mm,
        water_profile_data=water_profile_data,
        evaluate_remedies=evaluate_remedies,
        balance_farmer_draft=balance_farmer_draft,
    ).to_dict()


def review_solved_delivery(recipe, result, settings, source_water, ferts, mm):
    """Use the same delivered inventory and bounds review for manual and bank-assisted solves."""
    delivery_recipe, settings = _delivery_inputs(recipe, result, settings)
    plan = None
    error = None
    try:
        plan = plan_stock_solutions(
            delivery_recipe, source_water, settings, ferts, mm, suggest_assignments=settings.mode != "direct"
        )
    except (ValueError, OverflowError) as exc:
        error = str(exc)
    checks = _delivery_checks(result, plan, error)
    reconciliation = result["nutrient_diagnostics"].get("delivery_water_reconciliation")
    if reconciliation is not None and (
        reconciliation["status"] != "converged"
        or not plan
        or not math.isclose(
            reconciliation["solver_carrier_fraction"],
            plan["delivery"]["carrier_water_liters"] / result["liters"],
            rel_tol=0,
            abs_tol=1e-10,
        )
    ):
        checks["blocking_reasons"] = sorted({*checks["blocking_reasons"], "delivery_incomplete"})
        checks["can_apply"] = False
        if "can_export_manual" in checks:
            checks["can_export_manual"] = False
    if recipe.get("ph_adjuster_names") and (plan or {}).get("delivery", {}).get("acid_accounting", {}).get(
        "requires_review"
    ):
        checks["blocking_reasons"] = sorted({*checks["blocking_reasons"], "manual_acid_reconciliation"})
        checks["can_apply"] = False
        if "can_export_manual" in checks:
            checks["can_export_manual"] = False
    delivery = (plan or {}).get("delivery", {})
    numeric = (
        delivery.get("mass_balance", {}).get("status") == "balanced"
        and not set(checks["blocking_reasons"]).intersection(
            {
                "manual_acid_reconciliation",
                "nutrient_targets_unverified",
                "delivered_target_outside_bounds",
                "delivered_targets_unverified",
            }
        )
        and (not reconciliation or reconciliation["status"] == "converged")
    )
    # can_apply transfers a draft to the editor. It never signs off a physical delivery.
    screened = bool(plan and plan["complete"] and "solubility_not_checked" not in checks["review_reasons"])
    checks["metal_forms"] = {
        i["name"]: metal_form(ferts[i["name"]])
        for i in (plan or {}).get("ingredients", [])
        if metal_form(ferts[i["name"]])
    }
    if "unknown" in checks["metal_forms"].values():
        checks["review_reasons"] = sorted({*checks["review_reasons"], "metal_form_unknown"})
    checks["can_apply_scope"] = "recipe_editor_only"
    checks["acceptance"] = {
        "numerical": numeric,
        "screening_complete": screened and "chemistry_incomplete" not in checks["review_reasons"],
        "scientific_conditional": bool(
            numeric
            and screened
            and checks["can_apply"]
            and not checks["review_reasons"]
            and delivery.get("mixed_stock_solubility") == "not_applicable"
        ),
        "operational": False,
    }
    checks["physical_approval"] = False
    return {
        "delivery_plan": plan,
        "delivery_error": error,
        "delivery_checks": checks,
    }


def farmer_stock_only(recipe, settings):
    """Exclude the previous irrigation-adjuster declarations from this calculation only."""
    roles = set(recipe.get("ph_adjuster_names") or [])
    recipe = {
        **recipe,
        "fertilizers_allowed": [name for name in recipe["fertilizers_allowed"] if name not in roles],
        "fixed_grams": {name: dose for name, dose in (recipe.get("fixed_grams") or {}).items() if name not in roles},
        "ph_adjuster_names": [],
    }
    if recipe.get("fertilizer_prices_per_kg") is not None:
        recipe["fertilizer_prices_per_kg"] = {
            name: price for name, price in recipe["fertilizer_prices_per_kg"].items() if name not in roles
        }
    settings = settings.model_copy(
        update={
            "irrigation_acid": None,
            "acid_targets_mg_l": {},
            "assignments": {name: scope for name, scope in settings.assignments.items() if name not in roles},
            "water_acid_advice": {
                scope: advice
                for scope, advice in settings.water_acid_advice.items()
                if scope in ({"direct"} if settings.mode == "direct" else settings.tanks.keys())
            },
        }
    )
    return recipe, settings


def _stock_acid_doses(plan, register_products):
    """Use only the existing planner's measured-water pretreatment estimates."""
    if not plan or not plan["complete"]:
        return None
    treatments = [
        reading["water_treatment"] for reading in plan["delivery"]["manual_ph"].values() if "water_treatment" in reading
    ]
    if any(
        row.get("status") != "estimated"
        or not math.isfinite(row.get("delivered_product_ml", math.nan))
        or row["delivered_product_ml"] < 0
        for row in treatments
    ):
        return None
    positive = [row for row in treatments if row["delivered_product_ml"] > 0]
    if not positive:
        return {}
    declarations = [AcidProduct(**row["product_declaration"]) for row in positive]
    # Explicit Calculate with user-declared assay uses the same user catalogue registration
    # as the existing manual confirmation workflow. Reference-bank materials are unchanged.
    names = register_products(declarations)
    return {
        name: math.fsum(
            row["delivered_product_ml"] for product, row in zip(names, positive, strict=False) if product == name
        )
        for name in dict.fromkeys(names)
    }


def reconcile_farmer_stock_acid(
    recipe, settings, result_data, *, resolve_water_profile, get_fertilizers, get_molar_masses, register_products
):
    """Repeat the single existing solver with the planner's fixed acid doses, not a second chemistry engine."""
    source_water = StockWater(**resolve_water_profile())
    base_recipe, base_settings = recipe, settings
    doses = {}
    for attempt in range(4):
        result_data.update(
            review_solved_delivery(recipe, result_data, settings, source_water, get_fertilizers(), get_molar_masses())
        )
        plan = result_data.get("delivery_plan")
        proposed = _stock_acid_doses(plan, register_products)
        accounted = not ((plan or {}).get("delivery", {}).get("acid_accounting") or {}).get("requires_review")
        if (
            proposed is not None
            and proposed.keys() == doses.keys()
            and all(math.isclose(value, doses[name], rel_tol=1e-8, abs_tol=1e-9) for name, value in proposed.items())
            and accounted
        ):
            result_data["stock_acid_fixed_doses"] = doses
            return recipe, settings, result_data
        if proposed is None or attempt == 3 or set(proposed) & set(base_recipe["fixed_grams"]):
            break
        doses = proposed
        recipe = {
            **base_recipe,
            "fertilizers_allowed": list(dict.fromkeys([*base_recipe["fertilizers_allowed"], *doses])),
            "fixed_grams": {**base_recipe["fixed_grams"], **doses},
            "ph_adjuster_names": list(doses),
        }
        settings = base_settings.model_copy(
            update={
                "assignments": {
                    **base_settings.assignments,
                    **dict.fromkeys(doses, "separate"),
                }
            }
        )
        declared_prices = recipe.get("fertilizer_prices_per_kg")
        missing_prices = sorted(set(recipe["fertilizers_allowed"]) - set(declared_prices or {}))
        incomplete_prices = declared_prices is not None and bool(missing_prices)
        calculation_recipe = {**recipe, "fertilizer_prices_per_kg": None} if incomplete_prices else recipe
        result_data = solve_nutrition(
            calculation_recipe,
            ferts=get_fertilizers(),
            mm=get_molar_masses(),
            water_profile_data=resolve_water_profile(),
            stock_settings=settings,
            balance_farmer_draft=True,
        )
        if incomplete_prices:
            result_data["nutrient_diagnostics"]["economics"] = {
                "status": "acid_price_missing",
                "total_cost": None,
                "cost_per_m3": None,
                "missing_price_names": missing_prices,
            }
    # Unknown, incompatible, conflicting or non-converged demand is never an approved recipe.
    checks = result_data["delivery_checks"]
    checks["blocking_reasons"] = sorted(set(checks["blocking_reasons"]) | {"manual_acid_reconciliation"})
    checks["can_apply"] = False
    if "acceptance" in checks:
        checks["acceptance"].update(numerical=False, scientific_conditional=False)
    checks["can_export_manual"] = False
    result_data["stock_acid_fixed_doses"] = doses
    return recipe, settings, result_data


def recommend_fertilizers(recipe, *, ferts, mm, water_profile_data, stock_settings=None, balance_farmer_draft=False):
    """Compare bank, focused bank and farmer-selected candidates using one solver."""
    if water_profile_data is None:
        raise ValueError("Provide the current water analysis for an automatic proposal")
    if not recipe.get("targets"):
        raise ValueError("Select or enter nutrient targets first")
    prices = recipe.get("fertilizer_prices_per_kg")
    stock = _fertilizer_stock_kg(recipe.get("fertilizer_stock_kg"), ferts)
    declared_fixes = recipe.get("fixed_grams") or {}
    unknown = set(declared_fixes) - ferts.keys()
    if unknown:
        raise ValueError(f"Unknown fixed fertilizers: {sorted(unknown)}")
    fixed_doses = {name: non_negative_float(value, f"fixed dose for {name}") for name, value in declared_fixes.items()}
    zero_fixed = {name for name, value in fixed_doses.items() if value == 0}
    fixed = {name: value for name, value in fixed_doses.items() if value > 0}
    if zero_fixed:
        recipe = {
            **recipe,
            "fixed_grams": fixed,
            "ph_adjuster_names": [name for name in recipe.get("ph_adjuster_names", []) if name not in zero_fixed],
        }
    candidates = []
    excluded = {}
    for name, material in ferts.items():
        family = material_family(material) or {}
        if name in fixed:
            candidates.append(name)
        elif stock.get(name) == 0:
            excluded[name] = "out_of_stock"
        elif name in zero_fixed:
            excluded[name] = "fixed_zero"
        elif material.solver_max_dose_per_l == 0 or family.get("manual_only"):
            excluded[name] = "manual_only"
        elif not material.comp or not audit_material(material, mm)["nominal_assay_valid"]:
            excluded[name] = "invalid_or_empty_assay"
        else:
            candidates.append(name)
    if not candidates:
        raise ValueError("No usable fertilizer candidates in the active bank")
    if prices is not None:
        missing = sorted(set(candidates) - prices.keys())
        if missing:
            raise ValueError(f"A price per kg is required for every eligible fertilizer. Missing: {', '.join(missing)}")
        prices = {name: non_negative_float(prices[name], f"price per kg for {name}") for name in candidates}

    settings = stock_settings if stock_settings is not None else StockSettings(mode="direct")
    source_water = StockWater(
        mg_per_l=water_profile_data.get("mg_per_l") or {},
        ro_mg_per_l=water_profile_data.get("ro_mg_per_l"),
        osmosis_percent=water_profile_data.get("osmosis_percent", 0),
    )

    scientific_review = balance_farmer_draft and farmer_form_review_enabled(recipe)

    def evaluate(names, result=None):
        candidate = {**recipe, "fertilizers_allowed": names}
        if prices is not None:
            candidate["fertilizer_prices_per_kg"] = {name: prices[name] for name in names}
        if result is None:
            result = solve_nutrition(
                candidate,
                ferts=ferts,
                mm=mm,
                water_profile_data=water_profile_data,
                stock_settings=settings,
                balance_farmer_draft=scientific_review,
                reconcile_delivery=balance_farmer_draft,
            )
        delivery = review_solved_delivery(candidate, result, settings, source_water, ferts, mm)
        cost = None
        if prices is not None:
            materials = result["nutrient_diagnostics"]["contribution_balance"]["material_sources"]
            total = sum(material["product_mass_g"] * prices[name] / 1000 for name, material in materials.items())
            cost = {"total_cost": total, "cost_per_m3": total * 1000 / result["liters"]}
        return {
            "result": result,
            **delivery,
            **({"cost": cost} if cost is not None else {}),
            "rank": _farmer_rank(result, delivery["delivery_checks"], cost, plan=delivery["delivery_plan"])
            if scientific_review
            else _rank(result, delivery["delivery_checks"], cost),
        }

    bank = evaluate(candidates)
    focused, screening = _screen_candidates(recipe, ferts, mm, candidates, bank["result"])
    alternatives = {"all_bank": bank}
    if focused and set(focused) != set(candidates):
        alternatives["focused_bank"] = evaluate(focused)
    if scientific_review:
        # Use the same chemical-form policy as the final solve.
        unallocated = unallocated_nitrogen_forms(recipe["targets"])
        if unallocated:
            form_pool = [
                name
                for name in candidates
                if name in fixed
                or not any(_fertilizer_element_contrib_per_g(ferts[name], mm).get(key, 0.0) > 0 for key in unallocated)
            ]
            if form_pool and set(form_pool) != set(candidates):
                alternatives["specified_n_forms"] = evaluate(form_pool)
    selected = recipe.get("fertilizers_allowed") or []
    comparison = None
    if selected and set(selected) != set(candidates) and set(fixed) <= set(selected) <= set(candidates):
        alternatives["farmer_selected"] = evaluate(selected)
        comparison = {
            "selected": selected,
            "result": alternatives["farmer_selected"]["result"],
            "all_bank_result": bank["result"],
        }
    # Feedback from the real stock plan. Keep the unconstrained bank for comparison.
    # Bounded by two further solves. No edits to fixed products, inventory or targets.
    if settings.mode in ("ab", "multi"):
        plan = bank["delivery_plan"] or {}
        findings = plan.get("findings", [])
        used_names = [row["name"] for row in bank["result"]["fertilizers"]]
        retained = set(fixed) | set(settings.fractions) | {k for k, v in settings.assignments.items() if v}
        risk_materials = {
            name
            for issue in findings
            if issue["code"] in {"solubility_exceeds_screen", "chelate_low_ph", "unassigned"}
            for name in issue["materials"]
        }
        has_phosphate = any(ferts[n].comp.get("P2O5", 0) > 0 for n in used_names)
        if has_phosphate and any(metal_form(ferts[n]) in METAL_SALTS for n in used_names):
            chelated = [n for n in candidates if n in retained or metal_form(ferts[n]) in CHELATES | {None}]
            if chelated and any(metal_form(ferts[n]) in CHELATES for n in chelated):
                alternatives["chelated"] = evaluate(chelated)
        # Re-solve with other magnesium sources when the conditional pair persists.
        # Keep the original sulfate option when its removal would violate targets.
        trial_pool = candidates
        trial_plan = plan
        if "chelated" in alternatives:
            trial_pool = chelated
            trial_plan = alternatives["chelated"]["delivery_plan"] or {}
        if any(
            "magnesium_phosphorus" in issue.get("risks", []) and issue.get("ph_condition") != "met"
            for issue in trial_plan.get("findings", [])
        ):
            risk_materials.update(
                n for n in trial_pool if (material_family(ferts[n]) or {}).get("id") == "magnesium_sulfate"
            )
        if risk_materials - retained:
            reduced = [n for n in trial_pool if n in retained or n not in risk_materials]

            # Never remove the last supplier of a requested element merely to
            # eliminate a pair warning. The same guard covers fixed stock shortages.
            def supplies(pool):
                return {
                    key
                    for name in pool
                    for key, value in _fertilizer_element_contrib_per_g(ferts[name], mm).items()
                    if value > 0 and recipe["targets"].get(key, 0) > 0
                }

            if reduced and supplies(trial_pool) <= supplies(reduced):
                alternatives["stock_review"] = evaluate(reduced)
        for option in alternatives.values():
            current = option["delivery_plan"] or {}
            issues = current.get("findings", [])
            hard = (
                not current.get("complete")
                or not current.get("exportable")
                or any(set(i.get("risks", [])) & {"calcium_sulfate", "calcium_phosphorus"} for i in issues)
                or "supersaturation_detected" in option["delivery_checks"]["blocking_reasons"]
            )
            risk = sum(
                i["code"] in {"pair_risk", "solubility_exceeds_screen"} and i.get("ph_condition") != "met"
                for i in issues
            )
            rank = option["rank"]
            # Keep declared bounds and nitrogen form ahead of soft preferences.
            cut = 8 if scientific_review else 4
            unknown = "metal_form_unknown" in option["delivery_checks"]["review_reasons"]
            # Nutrient feasibility and declared bounds precede conditional stock preferences.
            prefix = 2 if scientific_review else 1
            # Among drafts already outside the verified window, preserve minimax
            # fit before conditional preferences. A missing nutrient must not win.
            fit = rank[cut : cut + 2]
            verified = option["delivery_checks"]["acceptance"]["numerical"]
            loads = [t["total_solid_grams_per_l"] for t in current.get("tanks", [])]
            peak = max(loads, default=0)
            option["rank"] = (
                hard,
                not verified,
                *rank[prefix:cut],
                *((0, 0) if verified else fit),
                *rank[:prefix],
                risk,
                unknown,
                *fit,
                peak,
                *rank[cut + 2 :],
            )
    winner = min(alternatives, key=lambda key: alternatives[key]["rank"])
    best = alternatives[winner]
    result = best["result"]
    used = list(dict.fromkeys([*(item["name"] for item in result["fertilizers"]), *fixed]))
    deltas = best["delivery_checks"]["delivered_target_deltas"]
    deviations = {key: row["delta_mg_per_l"] for key, row in deltas.items()}
    return {
        **best,
        "candidate_names": candidates,
        "excluded": excluded,
        "screening": screening,
        "recommended_names": used,
        "comparison": comparison,
        "selected_alternative": winner,
        "alternatives": {
            key: {
                "rank": value["rank"],
                "delivery_checks": value["delivery_checks"],
                "fertilizers": value["result"]["fertilizers"],
                **({"cost": value["cost"]} if "cost" in value else {}),
            }
            for key, value in alternatives.items()
        },
        "delivered_target_deviations_mg_per_l": deviations,
        "physical_approval": False,
        "proposal_only": True,
    }
