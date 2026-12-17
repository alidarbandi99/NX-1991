import { optionalTranslationModule } from "./locale_columns.js";
const { default: nutritionExtras = {} } = await optionalTranslationModule("./nutrition/extended.js");
const { default: settingsMessages = {} } = await optionalTranslationModule("./settings/settings_messages.js");
import interfaceLabels from "./interface_labels.js";
import de from "./de.js";
import en from "./en.js";
import es from "./es.js";
import fa from "./fa.js";
import nl from "./nl.js";
import zh from "./zh.js";
const { default: solverAlternatives = {} } = await optionalTranslationModule("./nutrition/solver_alternatives.js");
const { default: solverReports = {} } = await optionalTranslationModule("./nutrition/solver_reports.js");
const { default: farmerNutritionMessages = {} } = await optionalTranslationModule("./nutrition/farmer_nutrition_messages.js");
import extendedMessages from "./extended_messages.js";
const { default: tissueMessages = {} } = await optionalTranslationModule("../app/tissue/tissue_messages.js");
const { default: soilContext = {} } = await optionalTranslationModule("../app/soil/context_messages.js");
const { default: tissueContext = {} } = await optionalTranslationModule("../app/tissue/context_messages.js");
import scienceMessages from "./science_messages.js";
const { default: landMessages = {} } = await optionalTranslationModule("./atlas/land_messages.js");
const { default: waterLabMessages = {} } = await optionalTranslationModule("../app/water/water_lab_messages.js");
const { default: dashboardMessages = {} } = await optionalTranslationModule("./dashboard/dashboard_messages.js");
const { default: nutritionWorkspaceMessages = {} } = await optionalTranslationModule("./nutrition/nutrition_workspace_messages.js");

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
      locale, Object.freeze(Object.assign({}, base, ...domains.map(domain => domain[locale]), finalMessages(locale))),
    ]),
  ));
}
