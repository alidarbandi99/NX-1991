import { DEFAULT_LITERS } from "../constants.js";
import { readNutritionWater } from "./nutrition_water_payload.js";
import { buildNutrientSolutionPayload, nutrientSolutionHasSetup } from "./solver_payload.js";
import { formatDisplayList } from "../formatting.js";

// Coordinate existing owners of the same saved recipe, target profile and
// history setup. No second draft, catalogue, solver or storage is created.
export function createNutritionProfileState({ i18n, units, water, solver, calculator, stocks, getShell }) {
  async function restoreSolverHistorySetup(setup = {}, { inline = false } = {}) {
    const missing = solver.missingFertilizers([...new Set([
      ...(setup.fertilizers_allowed || []),
      ...Object.keys(setup.fixed_grams || {}),
    ])]);
    if (missing.length) {
      throw new Error(i18n.t("errors.solverHistoryMissingFertilizers", { names: formatDisplayList(missing, i18n.getLocale()) }));
    }

    const waterProfile = setup.water_profile || {};
    units.setLiters(setup.liters || DEFAULT_LITERS, {
      scaleBatch: false,
      recalculate: false,
      invalidateSolver: false,
    });
    water.setSelectedProfile("");
    water.applyProfile({
      name: "",
      mg_per_l: waterProfile.mg_per_l || {},
      ro_mg_per_l: waterProfile.ro_mg_per_l,
      osmosis_percent: waterProfile.osmosis_percent || 0,
    });
    solver.applyNutrientSolution({
      targets_mg_per_l: setup.targets || {},
      nutrient_bounds_mg_per_l: setup.nutrient_bounds_mg_per_l,
      inventory_uncertainty: setup.inventory_uncertainty,
      fertilizer_prices_per_kg: setup.fertilizer_prices_per_kg,
      fertilizer_stock_kg: setup.fertilizer_stock_kg,
      solution_chemistry: setup.solution_chemistry,
      solver_config: setup.solver_config || {},
    });
    solver.setAllowedFertilizers(setup.fertilizers_allowed || [], "replace");
    solver.setFixedGrams(setup.fixed_grams || {});
    solver.setPhAdjusters(setup.ph_adjuster_names || []);
    solver.setUreaAsNh4(setup.urea_as_nh4);
    stocks.load(setup.stock_settings || null);
    if (!inline) getShell().show("solver");
  }

  function getSavedRecipeWater(recipe) {
    if (recipe.water_mg_l == null && recipe.ro_mg_per_l == null) {
      return recipe.stock_solution?.source_water ?? null;
    }
    return {
      mg_per_l: recipe.water_mg_l || {},
      ro_mg_per_l: recipe.ro_mg_per_l ?? null,
      osmosis_percent: recipe.osmosis_percent ?? 0,
    };
  }

  async function applyRecipeProfile(recipe, context, isCurrent = () => true) {
    const missing = solver.missingFertilizers([...new Set([
      ...(recipe.fertilizers || []).map(({ name }) => name),
      ...(recipe.fertilizers_allowed || []),
    ])]);
    if (missing.length) {
      throw new Error(i18n.t("errors.recipeMissingFertilizers", { names: formatDisplayList(missing, i18n.getLocale()) }));
    }
    let profile = null;
    let filename = "";
    const savedWater = getSavedRecipeWater(recipe);
    if (recipe.water_profile && !savedWater) {
      filename = recipe.water_profile.endsWith(".yml") ? recipe.water_profile : `${recipe.water_profile}.yml`;
      profile = await water.loadProfile(recipe.water_profile);
    }
    if (!isCurrent()) return false;
    const allowedContext = context || recipe?.filename || recipe?.name || "global";
    calculator.applyRecipe(recipe);
    solver.renderResults(null);
    if (recipe?.solver_config && Object.keys(recipe.solver_config).length) {
      solver.applyConfig({ ...solver.buildConfigPayload(), ...recipe.solver_config });
    }
    const restored = solver.setAllowedContext(allowedContext);
    if (!restored) {
      solver.setAllowedFertilizers(
        Array.isArray(recipe?.fertilizers_allowed)
          ? recipe.fertilizers_allowed
          : calculator.collectSelectedFertilizerNames(),
        "replace",
      );
    }
    if (profile) {
      water.setSelectedProfile(filename);
      water.applyProfile(profile);
    }
    if (recipe.osmosis_percent !== undefined && recipe.osmosis_percent !== null) {
      water.setOsmosisPercent(recipe.osmosis_percent);
    }
    if (savedWater) {
      water.setSelectedProfile("");
      water.applyProfile(savedWater);
    }
    calculator.scheduleRecalculate();
    return true;
  }

  function hasOwn(object, field) {
    return Boolean(object) && Object.prototype.hasOwnProperty.call(object, field);
  }

  async function loadReferencedSolverWater(profileName) {
    try {
      return await water.loadProfile(profileName);
    } catch (error) {
      throw new Error(i18n.t("errors.solverSetupMissingWater", { name: profileName }), { cause: error });
    }
  }

  function restoreProfileWater(appliedSolution, hasWaterSnapshot, profile, filename) {
    if (hasWaterSnapshot) {
      water.restoreSnapshot({
        water_profile_value: filename,
        water_unit: water.inputUnit,
        water_values: appliedSolution.water_mg_l,
        ro_mg_per_l: appliedSolution.ro_mg_per_l,
        osmosis_percent: appliedSolution.osmosis_percent,
      });
    } else if (profile) {
      water.setSelectedProfile(filename);
      water.applyProfile(profile);
    }
    if (hasOwn(appliedSolution, "osmosis_percent")) {
      water.setOsmosisPercent(appliedSolution.osmosis_percent);
    }
  }

  function selectProfileFields(solution, includeSetup) {
    return includeSetup
      ? solution
      : {
          targets_mg_per_l: solution?.targets_mg_per_l || solution?.targets || {},
          nutrient_bounds_mg_per_l: solution?.nutrient_bounds_mg_per_l || {},
        };
  }

  async function applyNutrientSolutionProfile(
    solution,
    { includeSetup = true, isCurrent = () => true } = {},
  ) {
    const appliedSolution = selectProfileFields(solution, includeSetup);
    // Target-only selections carry nutrient bounds, not a saved preparation setup.
    const restoreSetup = includeSetup && nutrientSolutionHasSetup(appliedSolution);
    const allowed = hasOwn(appliedSolution, "fertilizers_allowed")
      ? appliedSolution.fertilizers_allowed || []
      : null;
    const missing = solver.missingFertilizers([...new Set([...(allowed || []), ...Object.keys(appliedSolution.fixed_grams || {})])]);
    if (missing.length) {
      throw new Error(i18n.t("errors.solverSetupMissingFertilizers", { names: formatDisplayList(missing, i18n.getLocale()) }));
    }

    let profile = null;
    let filename = "";
    const hasWaterSnapshot = hasOwn(appliedSolution, "water_mg_l");
    if (hasOwn(appliedSolution, "water_profile")) {
      filename = appliedSolution.water_profile.endsWith(".yml")
        ? appliedSolution.water_profile
        : `${appliedSolution.water_profile}.yml`;
      if (!hasWaterSnapshot) profile = await loadReferencedSolverWater(appliedSolution.water_profile);
    }
    if (!isCurrent()) return false;

    if (hasOwn(appliedSolution, "liters")) {
      units.setLiters(appliedSolution.liters, {
        scaleBatch: false,
        recalculate: false,
        invalidateSolver: false,
      });
    }
    solver.applyNutrientSolution(restoreSetup
      ? { nutrient_bounds_mg_per_l: {}, inventory_uncertainty: null, fertilizer_prices_per_kg: null, fertilizer_stock_kg: null, solution_chemistry: null, ...appliedSolution }
      : appliedSolution);
    if (allowed) solver.setAllowedFertilizers(allowed, "replace");
    if (hasOwn(appliedSolution, "fixed_grams")) solver.setFixedGrams(appliedSolution.fixed_grams || {});
    if (hasOwn(appliedSolution, "ph_adjuster_names") || hasOwn(appliedSolution, "fixed_grams")) {
      solver.setPhAdjusters(appliedSolution.ph_adjuster_names || []);
    }
    if (hasOwn(appliedSolution, "urea_as_nh4")) solver.setUreaAsNh4(appliedSolution.urea_as_nh4);
    restoreProfileWater(appliedSolution, hasWaterSnapshot, profile, filename);
    if (restoreSetup) {
      stocks.load(appliedSolution.stock_solution || null);
      calculator.scheduleRecalculate();
    }
    if (!allowed) solver.scheduleRecommendation();
    return true;
  }

  function buildTargetProfile(name, includeSetup) {
    if (solver.hasWueDraft) throw new Error(i18n.t("tissue.wueDraft"));
    solver.requireValidInputs();
    return buildNutrientSolutionPayload({
      name,
      targets: solver.targets,
      includeSetup,
      liters: units.liters,
      waterProfile: water.selectedProfile,
      ...readNutritionWater(water, { osmosis: includeSetup ? "required" : "omitted" }),
      allowedFertilizers: solver.allowedFertilizers,
      fixedGrams: solver.fixedGrams,
      phAdjusterNames: solver.phAdjusterNames,
      ureaAsNh4: solver.ureaAsNh4,
      solverConfig: solver.buildConfigPayload(),
      nutrientLimits: includeSetup ? solver.buildNutrientLimits() : {},
      inventoryOptions: includeSetup ? solver.buildInventoryOptions() : null,
      fertilizerPrices: includeSetup ? solver.buildFertilizerPrices() : null,
      fertilizerStock: includeSetup ? solver.buildFertilizerStock() : {},
      solutionChemistry: includeSetup ? solver.buildSolutionChemistry() : null,
      stockSettings: includeSetup ? stocks.attachment : null,
    });
  }

  return { restoreSolverHistorySetup, applyRecipeProfile, applyNutrientSolutionProfile, buildTargetProfile };
}
