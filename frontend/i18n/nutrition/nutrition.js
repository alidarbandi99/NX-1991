import { translate } from "../runtime.js";

// General controllers preserve their two-argument translation contract. The
// stock diagnostics adapter also forwards optional lookup options, as before.
export const createNutritionMessageTranslator = i18n => (key, params) => i18n.t(key, params);
export const createNutritionDiagnosticTranslator = i18n => (key, params, options) => i18n.t(key, params, options);

export const nutritionGuideTitle = locale => translate(locale, "nutritionGuide.title");
const directTranslationKeys = { roAnalysis: "water.roAnalysis", waterBreakdown: "water.sourceBreakdown", nutrientLimits: "solver.nutrientLimits", newFertilizer: "editor.labelTitle" };

export function createNutritionTranslator(i18n) {
  return (key, params = {}) => {
    if (key === "guide") return nutritionGuideTitle(i18n.getLocale());
    // Existing global keys have explicit ownership; no speculative lookup.
    if (Object.prototype.hasOwnProperty.call(directTranslationKeys, key)) return i18n.t(directTranslationKeys[key], params);
    const message = "nutritionWorkspace." + key;
    const value = i18n.t(message, params);
    // Keep the established unknown-key display and central missing-key registration.
    return value === message ? key : value;
  };
}

// Preserve the raw reason when an older or newer engine supplies an unknown code.
export const farmerReportPrefix = "solver.farmer.";

// All nutrition reports use the same domain-specific key construction. Keep
// required lookups so new or unknown engine codes remain visible to the audit.
export const materialQualityLabel = (t, code) => t("material.quality." + code);
export const solverAlternativeLabel = (t, code) => t("solver.alternative." + code);
export const solverRemedyStatusLabel = (t, code) => t("solver.remedy." + code);

// The calculator summary and its exported report resolve the same column labels.
export const nutritionIonColumnLabel = (t, column) => t(column.ionHeaderLabelKey || column.ionHeaderLabel);
export const nutritionOxideColumnLabel = (t, column) => t(column.oxideHeaderLabelKey || column.oxideHeaderLabel);

export function deliveryReasonLabel(t, reason) {
  const keys = [farmerReportPrefix + reason, "stock.finding." + reason, "stock.chemistryStatus." + reason];
  for (const key of keys) {
    const value = t(key, {}, { optional: true });
    if (value && value !== key) return value;
  }
  return reason;
}

export function deliveryBlockedText(t, reasons) {
  return t("solver.recommendationBlocked", {
    reasons: reasons.map(reason => deliveryReasonLabel(t, reason)).join(" · "),
  });
}
