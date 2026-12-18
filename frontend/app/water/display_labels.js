import { labelsFor, registerStructuredLabels, registerMessages } from "../../i18n/runtime.js";
import { waterReportLabels, waterAdvisory } from "../../i18n/water/laboratory_labels.js";

import waterMessages from "../../i18n/water/water_lab_messages.js";

registerMessages(waterMessages);
registerStructuredLabels(Object.fromEntries(Object.keys(waterReportLabels).map(locale => [
  locale, { waterReportLabels: waterReportLabels[locale], waterAdvisory: waterAdvisory[locale] },
])));

const keys = ["standard", "title", "partial", "scope", "sar", "balance", "hardness", "unrated"];

export function waterDocumentWords(locale) {
  const values = labelsFor(locale).waterReportLabels;
  return Object.fromEntries(keys.map((key, index) => [key, values[index]]));
}
