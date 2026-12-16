// Shared HTTP projection for preparation, mitigation, receipt review and injection.
// Callers still own draft/current state and explicitly choose the operation.
export function buildStockPlanPayload(recipe, settings, assessChemistry, options = {}) {
  // Optional preview flags cannot replace the calculation or preparation settings.
  return { ...options, recipe, settings, assess_chemistry: assessChemistry };
}

// Compare exact, isolated inputs. Losing the source calculation also invalidates a preview.
export function preparationSourceV1(recipe, targets) {
  if (!recipe) return null;
  return JSON.stringify({ recipe, targets }, (key, value) => {
    if (typeof value === "number" && !Number.isFinite(value)) throw new TypeError("Non-finite preparation input");
    return value;
  });
}
