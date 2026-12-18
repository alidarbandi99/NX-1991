import { columns } from "./locale_columns.js";
import * as crop from "./crop_labels.js";
const { choiceLabels, ...cropNames } = crop;
function column(rows, index) {
  return Object.freeze(Object.fromEntries(Object.entries(rows ?? {}).map(([name, values]) => [name, values[index]])));
}
export const structuredLabels = Object.freeze(Object.fromEntries(columns.map((locale, index) => [
  locale, Object.freeze({
    choiceLabels: Object.freeze(choiceLabels[locale]),
    ...Object.fromEntries(Object.entries(cropNames).map(([key, rows]) => [key, column(rows, index)])),
  }),
])));
