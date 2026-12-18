import { labelsFor, registerStructuredLabels } from "../../i18n/runtime.js";
import { waterReportLabels, waterAdvisory } from "../../i18n/water/laboratory_labels.js";

registerStructuredLabels(Object.fromEntries(Object.keys(waterReportLabels).map(locale => [
  locale, { waterReportLabels: waterReportLabels[locale], waterAdvisory: waterAdvisory[locale] },
])));

const keys = ["standard", "title", "partial", "scope", "sar", "balance", "hardness", "unrated"];

export function waterDocumentWords(locale) {
  const values = labelsFor(locale).waterReportLabels;
  return Object.fromEntries(keys.map((key, index) => [key, values[index]]));
}
