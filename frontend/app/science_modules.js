import { listAtlasFieldsV1 } from "./atlas/land_fields_v1.js";
import { mountSoilWorkspace } from "./soil/soil_workspace.js";
import { mountClimateWorkspace } from "./climate/index.js";
import { exportReport } from "./science_report_export.js";

// Compose independent controllers without sharing their state or scientific logic.
export function mountScienceModules({ api, i18n, onNutritionContext, onClimateReading, onClimateProfiles, onSoilReport, onSoilNavigate, onSoilBack, onClimateNavigate, onClimateBack }) {
  const soil = mountSoilWorkspace({ listAtlasFieldsV1, api, i18n, onNutritionContext, onSoilReport, onSoilNavigate, onSoilBack });
  const climate = mountClimateWorkspace({ api, i18n, exportReport, onReading: onClimateReading, onProfiles: onClimateProfiles, onNavigate: onClimateNavigate, onBack: onClimateBack });
  return { ...soil, renderClimateTab: climate.renderDetail };
}
