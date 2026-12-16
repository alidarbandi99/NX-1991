// Operator-selected preparation draft, without stock controller initialization.
export { farmerBatchLiters, farmerAutomaticStockSettings } from "./farmer_stock_settings.js";
export { manualAcidSolveSettings } from "./stock_acid_model.js";

// Nutrition can edit preparation drafts without acquiring the equipment controller.
export function preparationDraftV1(controller) {
  return Object.freeze({
    get attachment() { return controller.attachment; },
    load: value => controller.load(value),
    manualSetupNodes: action => controller.manualSetupNodes(action),
    mountManualPreparation: host => controller.mountManualPreparation(host),
    mountFarmerLiquidView: action => controller.mountFarmerLiquidView(action),
  });
}
