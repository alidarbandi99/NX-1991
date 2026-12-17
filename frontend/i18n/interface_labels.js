import atlas from "./atlas/guidance.js";
import settings from "./settings/guidance.js";
import nutrition from "./nutrition/guidance.js";
import tissue from "../app/tissue/guidance.js";
import { columns } from "./locale_columns.js";
import waterGuidance from "../app/water/guidance.js";
import waterCaptions from "../app/water/captions.js";
import soilGuidance from "../app/soil/guidance.js";
import soilCaptions from "../app/soil/captions.js";
const guidance = { ...atlas, ...settings, ...nutrition, ...tissue, ...soilGuidance, ...waterGuidance };
const labCaptions = { ...soilCaptions, ...waterCaptions };

export default Object.fromEntries(columns.map((locale, index) => [locale, Object.fromEntries([
  ...Object.entries(labCaptions).map(([key, texts]) => [key, texts[index]]),
  ...Object.entries(guidance).map(([key, texts]) => ["guidance." + key, texts[index]]),
])]));
