import { columns } from "./locale_columns.js";
import { loadCatalog } from "./load_catalog.js";
const [atlas, settings, nutrition, tissue, waterGuidance, waterCaptions, soilGuidance, soilCaptions] = await Promise.all([
  loadCatalog("./atlas/guidance.js"),
  loadCatalog("./settings/guidance.js"),
  loadCatalog("./nutrition/guidance.js"),
  loadCatalog("./tissue/guidance.js"),
  loadCatalog("./water/guidance.js"),
  loadCatalog("./water/captions.js"),
  loadCatalog("./soil/guidance.js"),
  loadCatalog("./soil/captions.js"),
]);
const guidance = { ...atlas, ...settings, ...nutrition, ...tissue, ...soilGuidance, ...waterGuidance };
const labCaptions = { ...soilCaptions, ...waterCaptions };

export default Object.fromEntries(columns.map((locale, index) => [locale, Object.fromEntries([
  ...Object.entries(labCaptions).map(([key, texts]) => [key, texts[index]]),
  ...Object.entries(guidance).map(([key, texts]) => ["guidance." + key, texts[index]]),
])]));
