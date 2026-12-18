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
import climateUiMessages from "./climate_ui_messages.js";

const languages = { de, en, es, fa, nl, zh };
const [nutritionBases, soilMessages, climateMessages, equipmentMessages, nutritionExtras, settingsMessages, solverAlternatives, solverReports, farmerNutritionMessages, tissueMessages, soilContext, tissueContext, landMessages, waterLabMessages, dashboardMessages, nutritionWorkspaceMessages] = await Promise.all([
  Promise.all(Object.keys(languages).map(async locale =>
    [locale, await loadCatalog("./nutrition/base_" + locale + ".js")])),
  loadCatalog("./soil/science_messages.js"),
  loadCatalog("./climate/climate_messages.js"),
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
const nutrition = Object.fromEntries(nutritionBases);
const domains = [
  settingsMessages, interfaceLabels, solverAlternatives, solverReports, farmerNutritionMessages,
  extendedMessages, nutritionExtras, tissueMessages, soilMessages, climateMessages, scienceMessages, soilContext, tissueContext,
  landMessages, waterLabMessages, dashboardMessages, nutritionWorkspaceMessages,
];

export function buildCatalogs(finalMessages = locale => climateUiMessages[locale]) {
  return Object.freeze(Object.fromEntries(
    Object.entries(languages).map(([locale, base]) => [
      locale, Object.freeze(Object.assign({}, equipmentMessages[locale], nutrition[locale], base, ...domains.map(domain => domain[locale]), finalMessages(locale))),
    ]),
  ));
}
