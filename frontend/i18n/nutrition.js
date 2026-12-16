import { translate } from "./runtime.js";

export const nutritionGuideTitle = locale => translate(locale, "nutritionGuide.title");
const directTranslationKeys = { roAnalysis: "water.roAnalysis", waterBreakdown: "water.sourceBreakdown", nutrientLimits: "solver.nutrientLimits", newFertilizer: "editor.labelTitle" };

export function createNutritionTranslator(i18n) {
  return (key, params = {}) => {
    if (key === "guide") return nutritionGuideTitle(i18n.getLocale());
    // Existing global keys have explicit ownership; no speculative lookup.
    if (Object.hasOwn(directTranslationKeys, key)) return i18n.t(directTranslationKeys[key], params);
    const message = "nutritionWorkspace." + key;
    const value = i18n.t(message, params);
    // Keep the established unknown-key display and central missing-key registration.
    return value === message ? key : value;
  };
}
