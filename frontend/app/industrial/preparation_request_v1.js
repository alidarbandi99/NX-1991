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

// Keep the generic HTTP client independent of domain evidence and translation keys.
export function preparationClientV1(api, source, t) {
  return Object.freeze({
    ...api,
    async planStocks(payload, message) {
      const identity = payload.recipe?.calculation_identity;
      const fingerprint = identity?.input_fingerprint;
      const current = () => source.getRecipe()?.calculation_identity?.input_fingerprint === fingerprint;
      if (identity?.schema_version !== 1 || typeof fingerprint !== "string" ||
          !/^[a-f0-9]{64}$/.test(fingerprint) || !current()) throw new Error(t("stock.stale"));
      let result;
      try {
        result = await api.planStocks({ ...payload, preparation_version: 1 }, message);
      } catch (error) {
        if (error?.status === 409 && error.detail === "stock.stale") error.message = t("stock.stale");
        throw error;
      }
      const review = result?.preparation_review;
      if (!current() || review?.schema_version !== 1 || review.execution !== false ||
          review.input_fingerprint !== fingerprint || typeof review.reviewed_at !== "string" ||
          !Number.isFinite(Date.parse(review.reviewed_at))) throw new Error(t("stock.stale"));
      return result;
    },
  });
}
