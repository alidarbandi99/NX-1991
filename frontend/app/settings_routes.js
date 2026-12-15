export const preferencePages = {
  language: ["Language", "languageSelect"],
  theme: ["Theme", "themeSelect"],
  scale: ["UI scale", "uiScaleSelect"],
  units: ["Units", "configVolumeUnit", "configSolidDoseUnit", "configLiquidDoseUnit"],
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
