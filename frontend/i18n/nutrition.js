import { translate } from "./runtime.js";

export const nutritionGuideTitle = locale => translate(locale, "nutritionGuide.title");
const directTranslationKeys = { roAnalysis: "water.roAnalysis", waterBreakdown: "water.sourceBreakdown", nutrientLimits: "solver.nutrientLimits", prepAcid: "stock.waterAcidAdvice", newFertilizer: "editor.labelTitle" };

export function createNutritionTranslator(i18n) {
  return key => {
    if (key === "guide") return nutritionGuideTitle(i18n.getLocale());
    const message = "nutritionWorkspace." + key;
    const value = i18n.t(message, {}, { optional: true });
    // The optional probe checks ownership; a real read registers missing locale coverage.
    if (value !== message) return i18n.t(message);
    if (Object.hasOwn(directTranslationKeys, key)) return i18n.t(directTranslationKeys[key]);
    // Preserve the visible fallback while registering missing keys centrally.
    i18n.t(message);
    return key;
  };
}
