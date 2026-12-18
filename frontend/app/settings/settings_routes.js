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

// Navigation only: each installed owner declares its own optional destinations.
// A short detail string refers to the owner's root route; an explicit pair
// supports owners that expose more than one public navigation route.
export function ownerDestinations(root = document) {
  const result = Object.create(null);
  for (const owner of root.querySelectorAll('[data-module-name][data-settings-destinations]')) {
    const routes = JSON.parse(owner.dataset.settingsDestinations);
    for (const [key, detail] of Object.entries(routes)) {
      if (Object.hasOwn(result, key)) throw new Error('Duplicate settings destination');
      const target = Array.isArray(detail) ? detail : [owner.dataset.workspaceOwner, detail];
      if (!/^[a-z][a-z0-9_-]*$/.test(target[0]) || target.length > 2 ||
          (target[1] != null && typeof target[1] !== "string")) throw new Error("Invalid settings destination");
      result[key] = target;
    }
  }
  return result;
}

export const workspaceRoutes = { settings: ["settings", "mobile-settings", Object.keys(preferencePages), { label: "config.settings", top: true }] };
