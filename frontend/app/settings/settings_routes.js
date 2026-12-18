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
};

// Navigation descriptors only. No private controller, data or DOM access.
export const destinations = {
  batch: ["nutrition", "method"], history: ["nutrition", "history"], clearhistory: ["nutrition", "history"],
  cultivation: ["nutrition", "cultivation"], substrate: ["nutrition", "substrates"],
  nutritionExpert: ["nutrition", "advanced"], nutritionLimits: ["nutrition", "nutrientLimits"],
  nutritionChemistry: ["nutrition", "chemistry"], nutritionUncertainty: ["nutrition", "inventory"],
  online: ["climate", "online"], cloudproviders: ["climate", "online"], consent: ["climate", "online"],
  farm: ["map"],
  activity: ["reports"], reports: ["reports"],
  climatealert: ["climate"],
  ecalert: ["industrial"], pumpalert: ["industrial"],
  calibration: ["industrial"], equipment: ["industrial"], equipmentio: ["industrial"],
  pumpcurve: ["industrial"], flowmeter: ["industrial"], sensors: ["industrial"],
  plc: ["industrial"], probe: ["industrial"], gateway: ["industrial"],
  monitor: ["industrial"], safety: ["industrial"],
};
