import { columns } from "./locale_columns.js";
import atlas from "./atlas/guidance.js";
import settings from "./settings/guidance.js";
import nutrition from "./nutrition/guidance.js";
import tissue from "./tissue/guidance.js";
import waterGuidance from "./water/guidance.js";
import waterCaptions from "./water/captions.js";
import soilGuidance from "./soil/guidance.js";
import soilCaptions from "./soil/captions.js";
const guidance = { ...atlas, ...settings, ...nutrition, ...tissue, ...soilGuidance, ...waterGuidance };
const labCaptions = { ...soilCaptions, ...waterCaptions };

export default Object.fromEntries(columns.map((locale, index) => [locale, Object.fromEntries([
  ...Object.entries(labCaptions).map(([key, texts]) => [key, texts[index]]),
  ...Object.entries(guidance).map(([key, texts]) => ["guidance." + key, texts[index]]),
])]));
