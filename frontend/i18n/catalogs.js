import interfaceLabels from "./interface_labels.js";
import de from "./de.js";
import en from "./en.js";
import es from "./es.js";
import fa from "./fa.js";
import nl from "./nl.js";
import zh from "./zh.js";
import extendedMessages from "./extended_messages.js";
import scienceMessages from "./science_messages.js";

const languages = { de, en, es, fa, nl, zh };
export const publicCatalogLayers = [
  [10, languages], [30, interfaceLabels], [40, extendedMessages], [80, scienceMessages],
];
export function buildCatalogs() {
  return Object.freeze(Object.fromEntries(Object.keys(languages).map(locale => [
    locale, Object.freeze(Object.assign({}, ...publicCatalogLayers.map(([, layer]) => layer[locale]))),
  ])));
}
