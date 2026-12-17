import { columns, optionalTranslationModule } from "./locale_columns.js";
const preparation = await optionalTranslationModule("./nutrition/preparation_labels.js");
const soil = await optionalTranslationModule("../app/soil/laboratory_labels.js");
const water = await optionalTranslationModule("../app/water/laboratory_labels.js");
import * as crop from "./crop_labels.js";
const map = await optionalTranslationModule("./atlas/map_labels.js");
const fertilizer = await optionalTranslationModule("./nutrition/fertilizer_labels.js");

// Convert the source tables once. Callers use locale names and never infer column order.
const { acidNames, ...preparationLabels } = preparation;
const { soilStages, ...soilLabels } = soil;
const { choiceLabels, ...cropNames } = crop;
const { walkLabels, ...mapLabels } = map;
const groups = { ...preparationLabels, ...soilLabels, ...water, ...mapLabels, ...fertilizer, choiceLabels };
const byColumn = { ...cropNames, acidNames, soilStages };
function column(rows, index) {
  return Object.freeze(Object.fromEntries(Object.entries(rows ?? {}).map(([name, values]) => [name, values[index]])));
}
export const structuredLabels = Object.freeze(Object.fromEntries(columns.map((locale, index) => [
  locale, Object.freeze({
    ...Object.fromEntries(Object.entries(groups).map(([key, values]) => [key, Object.freeze(values[locale])])),
    ...Object.fromEntries(Object.entries(byColumn).map(([key, rows]) => [key, column(rows, index)])),
    // The field-walk source lists Persian before English.
    walkLabels: column(walkLabels, index < 2 ? 1 - index : index),
  }),
])));
