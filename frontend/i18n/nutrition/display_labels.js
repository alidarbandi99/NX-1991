import { registerLazyMessages, registerStructuredLabels } from "../runtime.js";
import { columns } from "../locale_columns.js";
import solver_alternatives from "./solver_alternatives.js";
import solver_reports from "./solver_reports.js";
import farmer_nutrition_messages from "./farmer_nutrition_messages.js";
import extended from "./extended.js";
import nutrition_workspace_messages from "./nutrition_workspace_messages.js";
import guidance from "./guidance.js";
import * as preparation from "./preparation_labels.js";
import * as fertilizer from "./fertilizer_labels.js";
import faFormulaNames from "./fa_formula_names.js";
const formulaNames = Object.freeze({});
const { acidNames, ...groups } = preparation;
async function loadNutritionBank(locale) {
  const index = columns.indexOf(locale);
  if (index < 0) throw new Error("Unsupported nutrition locale");
  const { default: base } = await import(new URL("./base_" + locale + ".js", import.meta.url).href);
  return { ...base, ...Object.fromEntries(Object.entries(guidance).map(([key, values]) => ["guidance." + key, values[index]])), ...solver_alternatives[locale], ...solver_reports[locale], ...farmer_nutrition_messages[locale], ...extended[locale], ...nutrition_workspace_messages[locale] };
}
let preparing;
export const prepareCatalog = () => preparing ??= registerLazyMessages(loadNutritionBank);
registerStructuredLabels(Object.fromEntries(columns.map((locale, index) => [locale, { ...Object.fromEntries(Object.entries({...groups, ...fertilizer}).map(([key, values]) => [key, values[locale]])), acidNames: Object.fromEntries(Object.entries(acidNames).map(([key, values]) => [key, values[index]])), formulaNames: locale === "fa" ? Object.freeze(faFormulaNames) : formulaNames }])));
