import interfaceLabels from "./interface_labels.js";
import de from "./de.js";
import en from "./en.js";
import es from "./es.js";
import fa from "./fa.js";
import nl from "./nl.js";
import zh from "./zh.js";
import extendedMessages from "./extended_messages.js";
import scienceMessages from "./science_messages.js";
import { loadCatalog } from "./load_catalog.js";
const [equipmentMessages, nutritionExtras, settingsMessages, solverAlternatives, solverReports, farmerNutritionMessages, tissueMessages, soilContext, tissueContext, landMessages, waterLabMessages, dashboardMessages, nutritionWorkspaceMessages] = await Promise.all([
  loadCatalog("./industrial/catalog.js"),
  loadCatalog("./nutrition/extended.js"),
  loadCatalog("./settings/settings_messages.js"),
  loadCatalog("./nutrition/solver_alternatives.js"),
  loadCatalog("./nutrition/solver_reports.js"),
  loadCatalog("./nutrition/farmer_nutrition_messages.js"),
  loadCatalog("./tissue/tissue_messages.js"),
  loadCatalog("./soil/context_messages.js"),
  loadCatalog("./tissue/context_messages.js"),
  loadCatalog("./atlas/land_messages.js"),
  loadCatalog("./water/water_lab_messages.js"),
  loadCatalog("./dashboard/dashboard_messages.js"),
  loadCatalog("./nutrition/nutrition_workspace_messages.js"),
]);

// Later domains take precedence, in the same order for every language.
const languages = { de, en, es, fa, nl, zh };
const domains = [
  settingsMessages, interfaceLabels, solverAlternatives, solverReports, farmerNutritionMessages,
  extendedMessages, nutritionExtras, tissueMessages, scienceMessages, soilContext, tissueContext,
  landMessages, waterLabMessages, dashboardMessages, nutritionWorkspaceMessages,
];

export function buildCatalogs(finalMessages) {
  return Object.freeze(Object.fromEntries(
    Object.entries(languages).map(([locale, base]) => [
      locale, Object.freeze(Object.assign({}, equipmentMessages[locale], base, ...domains.map(domain => domain[locale]), finalMessages(locale))),
    ]),
  ));
}
