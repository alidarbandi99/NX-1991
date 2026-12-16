import * as preparation from "./industrial/preparation_labels.js";
import * as laboratory from "./laboratory_labels.js";
import * as crop from "./crop_labels.js";
import * as map from "./map_labels.js";
import * as fertilizer from "./nutrition/fertilizer_labels.js";
import { columns } from "./locale_columns.js";
import faFormulaNames from "./nutrition/fa_formula_names.js";

// Convert the source tables once. Callers use locale names and never infer column order.
const { acidNames, ...preparationLabels } = preparation;
const { soilStages, ...laboratoryLabels } = laboratory;
const { choiceLabels, ...cropNames } = crop;
const { walkLabels, ...mapLabels } = map;
const groups = { ...preparationLabels, ...laboratoryLabels, ...mapLabels, ...fertilizer, choiceLabels };
const byColumn = { ...cropNames, acidNames, soilStages };
function column(rows, index) {
  return Object.freeze(Object.fromEntries(Object.entries(rows).map(([name, values]) => [name, values[index]])));
}
export const structuredLabels = Object.freeze(Object.fromEntries(columns.map((locale, index) => [
  locale, Object.freeze({
    ...Object.fromEntries(Object.entries(groups).map(([key, values]) => [key, Object.freeze(values[locale])])),
    ...Object.fromEntries(Object.entries(byColumn).map(([key, rows]) => [key, column(rows, index)])),
    // The field-walk source lists Persian before English.
    walkLabels: column(walkLabels, index < 2 ? 1 - index : index),
    // Only documented translations; other locales display the original bank title.
    formulaNames: Object.freeze(locale === "fa" ? faFormulaNames : {}),
  }),
])));
