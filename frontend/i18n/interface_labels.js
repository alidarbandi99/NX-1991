import atlas from "./atlas/guidance.js";
import settings from "./settings/guidance.js";
import labels from "./industrial/overview_labels.js";
import nutrition from "./nutrition/guidance.js";
import industrial from "./industrial/guidance.js";
import tissue from "../app/tissue/guidance.js";
import { columns } from "./locale_columns.js";
import waterGuidance from "../app/water/guidance.js";
import waterCaptions from "../app/water/captions.js";
import soilGuidance from "../app/soil/guidance.js";
import soilCaptions from "../app/soil/captions.js";
const guidance = { ...atlas, ...settings, ...nutrition, ...industrial, ...tissue, ...soilGuidance, ...waterGuidance };
const labCaptions = { ...soilCaptions, ...waterCaptions };

export const hasIndustrialLabel = value => Object.prototype.hasOwnProperty.call(labels, value);
export default Object.fromEntries(columns.map((locale, index) => [locale, Object.fromEntries([
  ...Object.entries(labCaptions).map(([key, texts]) => [key, texts[index]]),
  ...Object.entries(guidance).map(([key, texts]) => ["guidance." + key, texts[index]]),
  ...Object.entries(labels).map(([key, texts]) => ["industrialOverview." + key, index ? texts[index - 1] : key]),
])]));
