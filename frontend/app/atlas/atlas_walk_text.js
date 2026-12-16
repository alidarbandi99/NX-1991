import { labelsFor } from "../../i18n/runtime.js";

export function walkText(locale) {
  const labels = labelsFor(locale).walkLabels;
  return key => labels[key];
}
