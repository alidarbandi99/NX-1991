import "../../i18n/nutrition/navigation.js";
// OWNER LAW — MODULE REMOVABILITY (AGENTS.md): every function must preserve other domains when this domain or its UI is physically removed. Cross-domain runtime coupling is forbidden; violations block acceptance.
// Navigation and panel rendering share one list of valid nutrient targets.
export const elements = Object.freeze(["N_total", "P", "K", "Ca", "Mg", "S", "Fe", "Mn", "Zn", "Cu", "B", "Mo"]);
export const cropKeys = Object.freeze(["cultivation", "substrates", "crop", "stage"]);
const banks = new Set(["waterBank", "formula", "fertilizer", "crop"]);
const popups = new Set(["cultivation", "substrates", "stage", "prepAcid", "irrigationAcid", "method", "prepPlan"]);
const pages = new Set([
  "guide", "water", "ro", "targets", "report", "history", "comparison", "inventory",
  "chemistry", "lot", "economics", "overrides", "advanced", "waterBreakdown", "nutrientLimits", "newFertilizer", "specialist", "tankChemistry", "residualAcid",
]);
const aliases = new Map([
  ["tankSettings", "method"],
  ["newFormula", "formula"],
  ["acid", "prepAcid"],
  ["mode", "fertilizer"],
  ["roAnalysis", "ro"],
  ["waterSettings", "water"],
  ["fertilizerTools", "fertilizer"],
  ["temperatureEvidence", "overview"],
  ["volume", "method"],
  ["temperature", "water"],
]);

export const targetKey = key => elements.find(element => key === "target-" + element);
export function presentationFor(key) {
  if (banks.has(key)) return "bank";
  if (popups.has(key)) return "popup";
  return targetKey(key) ? "number" : "page";
}
export const isCompact = key => presentationFor(aliases.get(key) ?? key) !== "page";

export function normalizeNutritionDetail(detail) {
  const key = aliases.get(detail) ?? detail;
  return pages.has(key) || isCompact(key) ? key : "overview";
}

export const workspaceRoutes = {
      fertilizers: ["calculator", "fertilizers", null, { tab: "solver" }], stocks: ["stocks", "stocks", ["overview"], { tab: "solver" }],
      water: ["water", "water"], solver: ["solver", "profile", null, { tab: "solver" }], editor: ["editor", "editor"],
      "nutrition-history": ["nutrition", "nutrition", null, { redirect: { view: "nutrition", detail: "history" } }],
      nutrition: ["nutrition", "nutrition", normalizeNutritionDetail, { label: "home.nutrition", tab: "solver", top: true }],
    };
