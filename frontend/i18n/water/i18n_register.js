import { registerStructuredLabels, registerMessages } from "../runtime.js";
import { waterReportLabels, waterAdvisory } from "./laboratory_labels.js";

import waterMessages from "./water_lab_messages.js";

import guidance from "./guidance.js";
import captions from "./captions.js";
import { columns } from "../locale_columns.js";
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
