import "../../i18n/water/i18n_register.js";
import { labelsFor } from "../../i18n/runtime.js";

const keys = ["standard", "title", "partial", "scope", "sar", "balance", "hardness", "unrated"];

export function waterDocumentWords(locale) {
  const values = labelsFor(locale).waterReportLabels;
  return Object.fromEntries(keys.map((key, index) => [key, values[index]]));
}
