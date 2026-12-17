import equipmentMessages from "./industrial/catalog.js";
import nutritionExtras from "./nutrition/extended.js";
import settingsMessages from "./settings/settings_messages.js";
import interfaceLabels from "./interface_labels.js";
import de from "./de.js";
import en from "./en.js";
import es from "./es.js";
import fa from "./fa.js";
import nl from "./nl.js";
import zh from "./zh.js";
import solverAlternatives from "./nutrition/solver_alternatives.js";
import solverReports from "./nutrition/solver_reports.js";
import farmerNutritionMessages from "./nutrition/farmer_nutrition_messages.js";
import extendedMessages from "./extended_messages.js";
import tissueMessages from "./tissue/tissue_messages.js";
import soilContext from "./soil/context_messages.js";
import tissueContext from "./tissue/context_messages.js";
import scienceMessages from "./science_messages.js";
import landMessages from "./atlas/land_messages.js";
import waterLabMessages from "./water/water_lab_messages.js";
import dashboardMessages from "./dashboard/dashboard_messages.js";
import nutritionWorkspaceMessages from "./nutrition/nutrition_workspace_messages.js";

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
