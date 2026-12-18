import { labelsFor, registerStructuredLabels, registerMessages } from "../../i18n/runtime.js";
import { waterReportLabels, waterAdvisory } from "../../i18n/water/laboratory_labels.js";

import waterMessages from "../../i18n/water/water_lab_messages.js";

import guidance from "../../i18n/water/guidance.js";
import captions from "../../i18n/water/captions.js";
import { columns } from "../../i18n/locale_columns.js";
const title = ["Water laboratory", "آزمایشگاه آب", "Wasserlabor", "Laboratorio de agua", "Waterlaboratorium", "水质实验室"];
registerMessages(Object.fromEntries(columns.map((locale, index) => [locale, {
  ...Object.fromEntries(Object.entries(captions).map(([key, texts]) => [key, texts[index]])),
  ...Object.fromEntries(Object.entries(guidance).map(([key, texts]) => ["guidance." + key, texts[index]])),
  ...waterMessages[locale],
  "waterLab.title": title[index],
}])));
registerStructuredLabels(Object.fromEntries(Object.keys(waterReportLabels).map(locale => [
  locale, { waterReportLabels: waterReportLabels[locale], waterAdvisory: waterAdvisory[locale] },
])));

const keys = ["standard", "title", "partial", "scope", "sar", "balance", "hardness", "unrated"];

export function waterDocumentWords(locale) {
  const values = labelsFor(locale).waterReportLabels;
  return Object.fromEntries(keys.map((key, index) => [key, values[index]]));
}
