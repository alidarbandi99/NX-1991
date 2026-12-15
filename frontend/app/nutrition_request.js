import { farmerAutomaticStockSettings } from "./farmer_stock_settings.js";
import { manualAcidSolveSettings } from "./stock_acid_view.js";

// Both proposal and final calculation consume the same projected stock draft.
// Industrial flow and prepared inventory remain owned by the stock controller.
export function nutritionDeliverySettings(settings, {
  farmer = false, adjusters = [], includeDelivery = false, recommending = false,
} = {}) {
  const draft = farmer ? farmerAutomaticStockSettings(settings, adjusters, true) : settings;
  const needsStock = ["ab", "multi"].includes(draft?.mode);
  const delivery = manualAcidSolveSettings(draft, farmer ? [] : adjusters)
    || ((includeDelivery || needsStock || recommending) ? draft : null)
    || (includeDelivery ? { schema_version: 2, mode: "direct", tanks: {} } : null);
  return includeDelivery && delivery ? { ...delivery, chemistry_screen_enabled: true } : delivery;
}
