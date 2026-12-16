// Known acid diagnostics use the central catalog. Unknown field identifiers stay explicit.
export function stockAcidReasonLabel(t, reason) {
  if (reason == null) return "";
  if (Array.isArray(reason)) return reason.map(item => stockAcidReasonLabel(t, item)).filter(Boolean).join(" · ");
  const key = "stock.acidReason." + reason;
  // Legacy report adapters may index the base dictionary directly, without
  // the composed workspace or optional-key support. Preserve the evidence code.
  try {
    const label = t(key, {}, { optional: true });
    return !label || label === key ? reason : label;
  } catch (error) {
    if (!(error instanceof TypeError)) throw error;
    return reason;
  }
}

export const stockChemistryStatusLabel = (t, code) => t("stock.chemistryStatus." + code);
export const stockSolubilityStatusLabel = (t, code) => t("stock.solubility." + code);
export const stockSolubilityReasonLabel = (t, code) => t("stock.solubilityReason." + code);
export const stockChemistryAllocationLabel = (t, code) => t("stock.chemistryAllocation." + code);
export const stockCitricFormLabel = (t, code) => t("stock.citric." + code);
export const stockAcidTemperatureLabel = (t, code) => t("stock.acidTemperature." + code);
export const stockSeverityLabel = (t, code) => t("stock." + code);
export const stockModeLabel = (t, code) => t("stock.mode." + code);
export const stockWiredFieldLabel = (t, code) => t("stock.wired." + code);
export const stockSolubilitySourceBasisLabel = (t, code) => t("stock.solubilitySourceBasis." + code);
export const stockTemperatureCoverageLabel = (t, code) => t("stock.temperatureCoverage." + code);
export const stockInjectionFindingLabel = (t, code) => t("stock.injectionFinding." + code);
// Shared messages retain the caller's validated state and original display value.
export const stockAcidIncompleteText = (t, incomplete) => incomplete ? t("stock.acidIncomplete") : "";
export const stockPreparedProtectionText = (t, displayTanks) => t("stock.invalidSettings") + " — " + displayTanks + ": " + t("stock.preparedNote");

export function preparationFindingLabel(t, finding, separator = " ", optional = false) {
  if (finding.code === "pair_risk") {
    return (finding.risks || []).map(risk => t("stock.risk." + risk)).join(separator);
  }
  const key = "stock.finding." + finding.code;
  return optional ? t(key, {}, { optional: true }) : t(key);
}
