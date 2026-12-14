import { mountSoilWorkspace } from "./soil_workspace.js";
import { mountClimateWorkspace } from "./climate_workspace.js";
import { exportReport } from "./science_report_export.js";

// Compose independent controllers without sharing their state or scientific logic.
export function mountScienceModules({ api, i18n, onNutritionContext, onClimateReading, onClimateProfiles, onSoilReport, onSoilNavigate, onSoilBack, onClimateNavigate, onClimateBack }) {
  const soil = mountSoilWorkspace({ api, i18n, onNutritionContext, onSoilReport, onSoilNavigate, onSoilBack });
  const climate = mountClimateWorkspace({ api, i18n, exportReport, onReading: onClimateReading, onProfiles: onClimateProfiles, onNavigate: onClimateNavigate, onBack: onClimateBack });
  return { ...soil, renderClimateTab: climate.renderDetail };
}
