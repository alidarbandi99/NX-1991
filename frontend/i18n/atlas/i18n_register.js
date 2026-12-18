import { registerMessages, registerStructuredLabels } from "../runtime.js";
import { columns } from "../locale_columns.js";
import bank0 from "./land_messages.js";
import guidance from "./guidance.js";
import * as structured from "./map_labels.js";
registerMessages(bank0, 110);
registerMessages(Object.fromEntries(columns.map((locale, index) => [locale, Object.fromEntries(Object.entries(guidance).map(([key, texts]) => ["guidance." + key, texts[index]]))])), 30);
const { walkLabels, ...groups } = structured;
registerStructuredLabels(Object.fromEntries(columns.map((locale, index) => [locale, { ...Object.fromEntries(Object.entries(groups).map(([key, values]) => [key, values[locale]])), walkLabels: Object.fromEntries(Object.entries(walkLabels).map(([key, values]) => [key, values[index < 2 ? 1 - index : index]])) }])));
