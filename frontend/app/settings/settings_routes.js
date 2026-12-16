import { industrialRoutes } from "../industrial/industrial_routes.js";

// Batch volume is a scientific input, not a display preference for backup.
export const batchVolumeControlId = "configLiters";

// Only display and unit preferences participate in backup and restore.
export const preferenceIds = Object.freeze({
  theme: "themeSelect",
  locale: "languageSelect",
  ui_scale: "uiScaleSelect",
  volume_unit: "configVolumeUnit",
  solid_dose_unit: "configSolidDoseUnit",
  liquid_dose_unit: "configLiquidDoseUnit",
});

export const preferencePages = {
  language: ["Language", preferenceIds.locale],
  theme: ["Theme", preferenceIds.theme],
  scale: ["UI scale", preferenceIds.ui_scale],
  units: ["Units", preferenceIds.volume_unit, preferenceIds.solid_dose_unit, preferenceIds.liquid_dose_unit],
  batch: ["Default batch volume", batchVolumeControlId],
  history: ["Solver history limit", "solverHistoryLimit", "clearSolverHistory", "solverHistorySettingsStatus"],
  clearhistory: ["Clear solver history", "clearSolverHistory", "solverHistorySettingsStatus"],
};

export const destinations = {
  farm: ["map"],
  activity: ["reports"], reports: ["reports"],
  ecalert: ["stocks", industrialRoutes.safety], pumpalert: ["stocks", industrialRoutes.safety], climatealert: ["climate"],
  calibration: ["stocks", industrialRoutes.equipment], equipment: ["stocks", industrialRoutes.equipment],
  equipmentio: ["stocks", industrialRoutes.equipment], pumpcurve: ["stocks", "stockEquipmentPumpCurve"],
  flowmeter: ["stocks", "stockFlowmeterConversion"], sensors: ["stocks", industrialRoutes.equipment],
  plc: ["stocks", industrialRoutes.plc], probe: ["stocks", industrialRoutes.plc],
  gateway: ["stocks", industrialRoutes.ble], monitor: ["stocks", industrialRoutes.monitor],
  tanks: ["stocks", industrialRoutes.tanks], injection: ["stocks", "stockInjectionPanel"],
  safety: ["stocks", industrialRoutes.safety]
};
