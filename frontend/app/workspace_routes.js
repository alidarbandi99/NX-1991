import { preferencePages } from "./settings/settings_routes.js";
import { normalizeNutritionDetail } from "./nutrition/nutrition_routes.js";

// The shell supplies climate routes from the feature package.
export function createDetailRouter(climateDetailKeys) {
  const waterTabs = new Set(["overview", "analysis", "ions", "charts", "history", "compare", "report", "settings"]);
  const tissueTabs = new Set(["overview", "analysis", "diagnosis", "history", "diagnosticBank", "profileBank", "wueBank", "barsInfo", "radarInfo"]);
  const soilTabs = new Set(["overview", "analysis", "texture", "fertility", "history", "reference", "compare", "report", "fields", "physical", "cropBank", "stageBank", "fieldBank", "sampleBank", "compareBank"]);
  const workspaceTabs = new Map([["water-lab", waterTabs], ["tissue", tissueTabs], ["soil", soilTabs]]);
  workspaceTabs.set("map", new Set(["field", "layers", "scenes", "soil", "archive", "report"]));
  workspaceTabs.set("settings", new Set(Object.keys(preferencePages)));
  workspaceTabs.set("climate", climateDetailKeys);
  function normalizeDetail(view, detail) {
    if (view === "nutrition") return normalizeNutritionDetail(detail);
    const tabs = workspaceTabs.get(view);
    if (tabs) return tabs.has(detail) ? detail : "overview";
    return view === "stocks" && ["overview", "lab-review"].includes(detail) ? detail : null;
  }
  return normalizeDetail;
}
