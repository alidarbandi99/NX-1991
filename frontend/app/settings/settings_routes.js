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

// Optional owner-declared navigation; no private imports.
export function ownerDestinations(root = document) {
  const result = Object.create(null);
  for (const owner of root.querySelectorAll('[data-module-name][data-settings-destinations]')) {
    const routes = JSON.parse(owner.dataset.settingsDestinations);
    for (const [key, detail] of Object.entries(routes)) {
      if (Object.hasOwn(result, key) || Object.hasOwn(destinations, key)) throw new Error('Duplicate settings destination');
      result[key] = [owner.dataset.moduleName, detail];
    }
  }
  return result;
}
