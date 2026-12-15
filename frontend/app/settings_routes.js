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
  batch: ["Default batch volume", "configLiters"],
  history: ["Solver history limit", "solverHistoryLimit", "clearSolverHistory", "solverHistorySettingsStatus"],
  clearhistory: ["Clear solver history", "clearSolverHistory", "solverHistorySettingsStatus"],
};

export const destinations = {
  farm: ["map"],
  activity: ["reports"], reports: ["reports"],
  ecalert: ["stocks", "stockIndustrialReview"], pumpalert: ["stocks", "stockIndustrialReview"], climatealert: ["climate"],
  calibration: ["stocks", "stockEquipmentProfilesPanel"], equipment: ["stocks", "stockEquipmentProfilesPanel"],
  equipmentio: ["stocks", "stockEquipmentProfilesPanel"], pumpcurve: ["stocks", "stockEquipmentPumpCurve"],
  flowmeter: ["stocks", "stockFlowmeterConversion"], sensors: ["stocks", "stockEquipmentProfilesPanel"],
  plc: ["stocks", "stockWiredConnection"], probe: ["stocks", "stockWiredConnection"],
  gateway: ["stocks", "stockGatewayConnection"], monitor: ["stocks", "stockSensorMonitor"],
  tanks: ["stocks", "stockDetails"], injection: ["stocks", "stockInjectionPanel"],
  safety: ["stocks", "stockIndustrialReview"]
};
