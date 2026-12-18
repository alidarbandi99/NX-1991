"""Read-only, editable fertilizer proposals using the existing scientific engine."""

import math

from .material_quality import audit_material, material_family
from .nutrient_diagnostics import target_deltas as target_deltas
from .public_v1 import delivery_snapshot_v1
from .recommendation_review import _delivered_fit_inventory as _delivered_fit_inventory
from .recommendation_review import _delivery_checks as _delivery_checks
from .recommendation_review import _farmer_rank as _farmer_rank
from .recommendation_review import _rank as _rank
from .recommendation_review import _screen_candidates as _screen_candidates
from .solver import solve_recipe_data
from .solver_problem import _fertilizer_element_contrib_per_g, _fertilizer_stock_kg
from .solver_review import farmer_fit_score as farmer_fit_score
from .solver_review import farmer_form_review_enabled, unallocated_nitrogen_forms
from .validation import non_negative_float


def _delivery_inputs(recipe, result, settings, water, ferts):
    if settings.mode in ("ab", "multi"):
        settings = settings.model_copy(update={"fractional_allocation": True})
    if settings.irrigation_acid:
        settings = settings.model_copy(update={"acid_targets_mg_l": recipe.get("targets", {})})
    return delivery_snapshot_v1(recipe, result, water=water.model_dump(mode="json"), materials=ferts), settings


def solve_with_delivery_water(
    recipe, *, ferts, mm, water_profile_data, stock_settings, evaluate_remedies=False, balance_farmer_draft=False
):
    """Reconcile the existing solver's water inventory with actual stock withdrawal volumes.

    Only the original water sample is diluted; fixed acid doses remain ordinary
    solver materials. Empty tanks are not counted. Unknown evidence stays unknown.
    A nonconvergent or incomplete plan is never an approved delivery.
    """
    from .stock_delivery_balance import dilute_stock_water
    from .stock_models import StockWater
    from .stock_solutions import review_recipe_v1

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
        delivery_recipe, settings = _delivery_inputs(recipe, result, stock_settings, source_water, ferts)
        try:
            plan = review_recipe_v1(
                delivery_recipe,
                delivery_recipe.fingerprint,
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
    from .stock_compatibility import metal_form
    from .stock_solutions import review_recipe_v1

    delivery_recipe, settings = _delivery_inputs(recipe, result, settings, source_water, ferts)
    plan = None
    error = None
    try:
        plan = review_recipe_v1(
            delivery_recipe,
            delivery_recipe.fingerprint,
            source_water,
            settings,
            ferts,
            mm,
            suggest_assignments=settings.mode != "direct",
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
    from .stock_acid import AcidProduct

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
    from .stock_models import StockWater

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
    from .stock_compatibility import CHELATES, METAL_SALTS, metal_form
    from .stock_models import StockSettings, StockWater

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


def solve_recipe_delivery(recipe, water_profile, settings, *, stock_acid, evaluate_remedies,
                          balance_farmer_draft, materials, masses, resolve_water, register_products):
    """Solve against one water snapshot. Acid registration may replace the active bank."""
    from .stock_models import StockWater

    if stock_acid and settings is not None:
        recipe, settings = farmer_stock_only(recipe, settings)
    if settings is not None:
        water_profile = resolve_water(water_profile)
    result = solve_nutrition(
        recipe, ferts=materials(), mm=masses(), water_profile_data=water_profile,
        stock_settings=settings, evaluate_remedies=evaluate_remedies,
        balance_farmer_draft=balance_farmer_draft, reconcile_delivery=stock_acid,
    )
    if settings is not None:
        if stock_acid and settings.water_acid_advice:
            recipe, settings, result = reconcile_farmer_stock_acid(
                recipe, settings, result, resolve_water_profile=lambda: resolve_water(water_profile),
                get_fertilizers=materials, get_molar_masses=masses, register_products=register_products,
            )
        else:
            source = StockWater(**resolve_water(water_profile))
            result.update(review_solved_delivery(recipe, result, settings, source, materials(), masses()))
        recipe["stock_settings"] = settings.model_dump()
    return recipe, result, water_profile


def preview_ph_fits(recipe, water, ferts, mm, product, volumes_ml, ph_range):
    """Refit nutrients for explicit acid trials using the existing solver and equilibrium only.

    Adapted from the FlahaX ph_adjustment candidate workflow (Apache-2.0).
    This is a finite comparison, never a global optimum or delivery approval.
    """
    from .solution_equilibrium import number

    chemistry = recipe.get("solution_chemistry")
    if not water or not recipe["targets"] or not chemistry or chemistry.get("measured_final_ph") is not None:
        raise ValueError("Supply source water, nutrient targets and predictive solution chemistry")
    if recipe["ph_adjuster_names"] or chemistry.get("allocate_solids"):
        raise ValueError("Requires a dissolved-state preview without other pH corrections")
    if not isinstance(ph_range, list) or len(ph_range) != 2:
        raise ValueError("Supply a bounded pH interval")
    low, high = (number(v, "pH limit", maximum=14) for v in ph_range)
    if low > high or not 1 <= len(volumes_ml) <= 8:
        raise ValueError("Supply ordered pH limits and one to eight explicit trial volumes")
    volumes = sorted({number(v, "trial_ml") for v in volumes_ml} | {0.0})
    name = product.matching_product(ferts, mm)
    if not name or name in recipe["fixed_grams"] or name in recipe["fertilizers_allowed"]:
        raise ValueError("Choose a matching catalogue acid outside the existing nutrient selection")
    cap = ferts[name].solver_max_dose_per_l
    if cap is not None and cap > 0 and max(volumes) > cap * recipe["liters"]:
        raise ValueError("Trial exceeds the declared product limit")
    trials = []
    ranked = []
    for volume in volumes:
        trial = dict(recipe)
        if volume:
            trial.update(
                fertilizers_allowed=[*recipe["fertilizers_allowed"], name],
                fixed_grams={**recipe["fixed_grams"], name: volume},
                ph_adjuster_names=[name],
            )
        result = solve_nutrition(trial, ferts=ferts, mm=mm, water_profile_data=water)
        emitted = sum(row["grams"] for row in result["fertilizers"] if row["name"] == name)
        if not math.isclose(emitted, volume, rel_tol=1e-10):
            raise ValueError("Trial dose was not reconstructed")
        diagnostics = result["nutrient_diagnostics"]
        state = diagnostics.get("solution_chemistry") or {}
        ph = state.get("ph")
        within = (
            state.get("status") == "screened" and state.get("ph_basis") == "closed_carbon_charge_balance"
            and ph is not None and low <= ph <= high
        )
        fit = diagnostics["feasibility"].get("application_status")
        row = {
            "trial_ml": volume, "ph": ph, "ph_in_range": within, "nutrient_fit": fit,
            "chemistry_status": state.get("status"), "reason": state.get("reason"),
            "errors_mg_per_l": result["errors_mg_per_l"],
            "supersaturated": sorted(k for k, v in state.get("all_phase_saturation_indices", {}).items() if v > 1e-7),
        }
        if within and fit == "verified_targets" and not row["supersaturated"] and not state["phase_coverage"]["unassessed"]:
            ranked.append((farmer_fit_score(result), volume, len(trials)))
        trials.append(row)
    return {
        "mode": "explicit_dissolved_trials", "product": name, "trials": trials,
        "best_fit_index": min(ranked)[2] if ranked else None, "execution": False, "can_apply": False,
    }


def reviewed_budget_preview(recipe, evidence, *, ferts, mm, water_profile_data):
    """Manual one-batch what-if. Only documented fertilizer-equivalent masses
    for this batch are admissible. No access to other owners or their history.
    """
    def identity(value):
        return isinstance(value, str) and 1 <= len(value.strip()) <= 200

    if not isinstance(evidence, dict) or set(evidence) - {"field_id", "period", "confirmed", "water", "soil", "tissue", "reference"} or evidence.get("confirmed") is not True:
        raise ValueError("Confirm the sample and batch scope")
    original = recipe["targets"]
    adjusted = dict(original)
    credits = {}
    liters = recipe["liters"]
    if not any(k in evidence for k in ("soil", "tissue", "water")):
        raise ValueError("No assay selected")
    if "water" in evidence:
        from .chemistry import ALLOWED_WATER_KEYS

        sample = evidence["water"]
        if not isinstance(sample, dict) or sample.get("schema") != "water-assay-v1" or not identity(sample.get("sample")):
            raise ValueError("Invalid water assay")
        values = sample.get("mg_per_l")
        if not isinstance(values, dict) or "KH" in values or set(values) - ALLOWED_WATER_KEYS:
            raise ValueError("Unsupported water measurement")
        if sample.get("kh_dkh") is not None and not {"CaCO3", "HCO3", "CO3"}.intersection(values):
            values = {**values, "KH": sample["kh_dkh"]}
        if not values:
            raise ValueError("No dissolved water measurements")
        for value in values.values():
            if type(value) not in (int, float):
                raise ValueError("Water concentration must be numeric")
            non_negative_float(value, "water")
        water_profile_data = {**(water_profile_data or {}), "mg_per_l": values}
    if "soil" in evidence or "tissue" in evidence:
        for key in ("field_id", "period", "reference"):
            value = evidence.get(key)
            if not isinstance(value, str) or not 1 <= len(value.strip()) <= 200:
                raise ValueError("Field, allocation period and calibration reference are required")

    def credit(key, grams):
        dose = non_negative_float(grams, key) * 1000 / liters
        targets = [key]
        if key in ("N_NO3", "N_NH4") and "N_total" in original:
            targets = ["N_total", key] if key in original else ["N_total"]
        if key == "N_total" and any(n in original for n in ("N_NO3", "N_NH4", "N_UREA")):
            raise ValueError("Cannot infer fertilizer N forms from foliar N")
        for target in targets:
            if target not in adjusted or adjusted[target] < dose:
                raise ValueError("Replacement lacks a matching target or exceeds the remaining budget")
            adjusted[target] -= dose
            credits[target] = credits.get(target, 0) + dose

    if "soil" in evidence:
        layer = evidence["soil"]
        if not isinstance(layer, dict) or layer.get("field_id") != evidence["field_id"] or not identity(layer.get("sample")):
            raise ValueError("Soil field or sample mismatch")
        if layer.get("schema") != "soil-mineral-v1" or layer.get("status") != "measured_layer":
            raise ValueError("Measured mineral N inventory required")
        if any(type(layer.get(k)) not in (int, float) for k in ("area_ha", "batch_fraction")):
            raise ValueError("Soil allocation must be numeric")
        area = non_negative_float(layer.get("area_ha"), "area_ha")
        fraction = non_negative_float(layer.get("batch_fraction"), "batch_fraction")
        stock = layer.get("kg_n_per_ha")
        if not area or not 0 < fraction <= 1 or not isinstance(stock, dict) or not stock or set(stock) - {"NO3_N", "NH4_N"}:
            raise ValueError("Specify measured N, area and calibrated fraction for just this batch")
        for species, mass in stock.items():
            if type(mass) not in (int, float):
                raise ValueError("Invalid soil mass")
            non_negative_float(mass, species)
            if mass:
                credit({"NO3_N": "N_NO3", "NH4_N": "N_NH4"}[species], mass * area * fraction * 1000)
    if "tissue" in evidence:
        leaf = evidence["tissue"]
        if not isinstance(leaf, dict) or leaf.get("schema") != "tissue-assay-v1" or not identity(leaf.get("sample")) or not identity(leaf.get("reference")) or leaf.get("spray_checked") is not True:
            raise ValueError("A matching uncontaminated diagnostic sample is required")
        element = leaf.get("element")
        assays = leaf.get("dry_matter_mg_per_kg")
        if element not in ("N", "P", "K", "Ca", "Mg", "S", "B", "Fe", "Mn", "Cu", "Zn", "Mo") or not isinstance(assays, dict):
            raise ValueError("Unsupported tissue measurement")
        value = assays.get(element)
        if type(value) not in (int, float) or not 0 <= value <= 1e6:
            raise ValueError("Missing or invalid dry matter assay")
        if not isinstance(leaf.get("status_by_element"), dict) or leaf["status_by_element"].get(element) != "sufficient":
            raise ValueError("Only a matched sufficient sample may support a reviewed offset")
        # A leaf concentration is not a mass input. Accept only the separate,
        # documented root-fertilizer replacement equivalent for this batch.
        if type(leaf.get("replacement_g")) not in (int, float):
            raise ValueError("Replacement mass must be numeric")
        mass = non_negative_float(leaf.get("replacement_g"), "replacement_g")
        if not mass:
            raise ValueError("Independent replacement mass required")
        credit("N_total" if element == "N" else element, mass)
    if "N_total" in adjusted and sum(adjusted.get(n, 0) for n in ("N_NO3","N_NH4","N_UREA")) > adjusted["N_total"] + 1e-8:
        raise ValueError("Remaining N forms exceed total nitrogen")
    result = solve_nutrition({**recipe, "targets": adjusted}, ferts=ferts, mm=mm, water_profile_data=water_profile_data)
    diagnostics = result["nutrient_diagnostics"]
    diagnostics["reviewed_budget"] = {"original_mg_per_l": original, "replacement_mg_per_l": credits,
                                       "remaining_mg_per_l": adjusted, "evidence": evidence, "automatic": False}
    diagnostics["feasibility"]["application_status"] = "draft_only"
    return result
