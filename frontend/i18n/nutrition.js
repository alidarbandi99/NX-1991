import { translate } from "./runtime.js";

export const nutritionGuideTitle = locale => translate(locale, "nutritionGuide.title");
const directTranslationKeys = { roAnalysis: "water.roAnalysis", waterBreakdown: "water.sourceBreakdown", nutrientLimits: "solver.nutrientLimits", prepAcid: "stock.waterAcidAdvice", newFertilizer: "editor.labelTitle" };

export function createNutritionTranslator(i18n) {
  return key => {
    if (key === "guide") return nutritionGuideTitle(i18n.getLocale());
    const message = "nutritionWorkspace." + key;
    const value = i18n.t(message, {}, { optional: true });
    return value !== message ? value : directTranslationKeys[key] ? i18n.t(directTranslationKeys[key]) : key;
  };
}
