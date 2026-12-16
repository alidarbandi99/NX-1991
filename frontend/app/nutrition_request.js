import { readNutritionWater } from "./nutrition_water_payload.js";
import { farmerBatchLiters, farmerAutomaticStockSettings } from "./farmer_stock_settings.js";
import { scaleAmountsByVolume } from "./scaling.js";
import { buildSolvePayload as createSolvePayload } from "./solver_payload.js";
import { manualAcidSolveSettings } from "./stock_acid_model.js";

// Both proposal and final calculation consume the same projected stock draft.
// Industrial flow and prepared inventory remain owned by the stock controller.
export function nutritionDeliverySettings(settings, {
  farmer = false, adjusters = [], includeDelivery = false, explicitStock = false,
} = {}) {
  const draft = farmer ? farmerAutomaticStockSettings(settings, adjusters, true) : settings;
  // A saved industrial draft is not an instruction to change a nominal specialist solve.
  // Only an explicit delivery request or acid calculation may attach it.
  const delivery = manualAcidSolveSettings(draft, farmer ? [] : adjusters)
    || ((includeDelivery || explicitStock) ? draft : null)
    || (includeDelivery ? { schema_version: 2, mode: "direct", tanks: {} } : null);
  return includeDelivery && delivery ? { ...delivery, chemistry_screen_enabled: true } : delivery;
}

// Snapshot the actual doses and stock setup rather than the pre-reconciliation draft.
export function resolvedNutritionRequest(payload, data, stockSettings) {
  const acids = data.stock_acid_fixed_doses;
  const actual = acids ? {
    ...payload, fixed_grams: { ...payload.fixed_grams, ...acids },
    fertilizers_allowed: [...new Set([...payload.fertilizers_allowed, ...Object.keys(acids)])],
    ph_adjuster_names: Object.keys(acids),
  } : payload;
  return { ...actual, ...(stockSettings ? { stock_settings: data.delivery_plan?.settings || stockSettings } : {}) };
}

// Project the live inputs once for either operation. The solver owns validation
// of unfinished edits. The payload encoder owns the public API field names.
export function buildNutritionPayload({
  recommending, stockSettings, farmer, t, units, water, inventory, chemistry, economics,
  tissueContextView, buildNutrientLimits, buildCurrentSolverConfig,
  solverTargetValues, solverFixedGrams, solverAdjusters, solverAllowedFertilizers, ureaAsNh4,
}) {
  const liters = farmer ? farmerBatchLiters(stockSettings, units.liters) : units.liters;
  if (!Number.isFinite(liters) || liters <= 0) throw new RangeError(t("stock.invalidSettings"));
  const scaledFixed = liters === units.liters ? solverFixedGrams : scaleAmountsByVolume(solverFixedGrams, units.liters, liters);
  const fixedGrams = farmer ? Object.fromEntries(Object.entries(scaledFixed).filter(([name])=>!solverAdjusters.has(name))) : scaledFixed;
  const draft = tissueContextView.wueDraft();
  const allowed = farmer
    ? solverAllowedFertilizers.filter(name => !solverAdjusters.has(name))
    : solverAllowedFertilizers;
  return { ...createSolvePayload({
    nutrientLimits: buildNutrientLimits(),
    inventoryOptions: inventory.options(liters),
    solutionChemistry: chemistry.options(),
    fertilizerPrices: economics.prices(recommending ? null : allowed),
    fertilizerStock: economics.stock(),
    liters,
    targetValues: draft?.targets ?? solverTargetValues,
    ...readNutritionWater(water),
    allowedFertilizers: allowed,
    fixedGrams,
    phAdjusterNames: farmer ? [] : [...solverAdjusters],
    ureaAsNh4,
    solverConfig: buildCurrentSolverConfig(),
  }), ...(draft ? { tissue_wue: draft.input } : {}), ...tissueContextView.labPayload() };
}

export function nutritionApiRequest(payload, stockSettings, farmer, { recommending = false } = {}) {
  const request = {
    ...payload,
    balance_farmer_draft: farmer,
    ...(stockSettings ? { stock_settings: stockSettings } : {}),
  };
  // Keep the editable proposal detached from the live draft during the async call.
  if (recommending) return JSON.parse(JSON.stringify(request));
  return { ...request, evaluate_remedies: !farmer, auto_stock_acid: farmer };
}

// Shared HTTP projection for preparation, mitigation, receipt review and injection.
// Callers still own draft/current state and explicitly choose the operation.
export function buildStockPlanPayload(recipe, settings, assessChemistry, options = {}) {
  return { recipe, settings, assess_chemistry: assessChemistry, ...options };
}

// Shared calculation fields for the live calculator and reviewed solver report.
// A report uses its frozen request, never the current editable water controller.
export function buildNutritionCalculationPayload({ liters, fertilizers, phAdjusterNames, waterFields, ureaAsNh4, inventoryOptions, solutionChemistry }) {
  return {
    ...(inventoryOptions ? { inventory_uncertainty: inventoryOptions } : {}),
    ...(solutionChemistry ? { solution_chemistry: solutionChemistry } : {}),
    liters,
    fertilizers,
    ph_adjuster_names: phAdjusterNames,
    ...waterFields,
    urea_as_nh4: ureaAsNh4,
  };
}
