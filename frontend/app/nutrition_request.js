import { farmerAutomaticStockSettings } from "./farmer_stock_settings.js";
import { manualAcidSolveSettings } from "./stock_acid_view.js";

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
