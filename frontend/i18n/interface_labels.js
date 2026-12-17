import { columns, optionalTranslationModule } from "./locale_columns.js";
const { default: atlas = {} } = await optionalTranslationModule("./atlas/guidance.js");
const { default: settings = {} } = await optionalTranslationModule("./settings/guidance.js");
const { default: nutrition = {} } = await optionalTranslationModule("./nutrition/guidance.js");
const { default: tissue = {} } = await optionalTranslationModule("../app/tissue/guidance.js");
const { default: waterGuidance = {} } = await optionalTranslationModule("../app/water/guidance.js");
const { default: waterCaptions = {} } = await optionalTranslationModule("../app/water/captions.js");
const { default: soilGuidance = {} } = await optionalTranslationModule("../app/soil/guidance.js");
const { default: soilCaptions = {} } = await optionalTranslationModule("../app/soil/captions.js");
const guidance = { ...atlas, ...settings, ...nutrition, ...tissue, ...soilGuidance, ...waterGuidance };
const labCaptions = { ...soilCaptions, ...waterCaptions };

export default Object.fromEntries(columns.map((locale, index) => [locale, Object.fromEntries([
  ...Object.entries(labCaptions).map(([key, texts]) => [key, texts[index]]),
  ...Object.entries(guidance).map(([key, texts]) => ["guidance." + key, texts[index]]),
])]));
