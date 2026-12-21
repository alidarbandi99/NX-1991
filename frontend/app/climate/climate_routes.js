import "../../i18n/climate/settings_navigation.js";
// The climate feature owns its navigation contract; the shared shell only delegates.
export const detailRoutes = {
  context: "climateContextPanel", zone: "climateContextPanel", crop: "climateChoiceBank", period: "climateChoiceBank",
  readings: "climateMeasurementPanel", calculate: "climateMeasurementPanel",
  reference: "climateV4References", targets: "climateTargetsPanel",
  planning: "climateLightPlanner", light: "climateLightPlanner",
  engineering: "climateEngineeringPlanner", ventilation: "climateVentPlanner",
  scenario: "climateDynamicPlanner", thermal: "climateThermalPlanner",
  history: "climateHistory", sensors: "climateSensorsPlanner", online: "climateCloudPlanner",
  reports: "climateSimpleReport", report: "climateResult", vpd: "climateVpdGuide", equipment: "climateEquipmentPanel", outside: "climateExtraPanel",
};
export const measurementActions = new Set(["air_temp_c", "rh_percent", "co2_ppm", "ppfd_umol_m2_s", "leaf_temp_c"]);

export const climateDetailKeys = [...Object.keys(detailRoutes), ...measurementActions];

export function setClimateModuleView(doc, mode, detail) {
  const active = mode === "climate";
  doc.getElementById("climateModule").hidden = !active;
  const overview = doc.getElementById("climateV4");
  const showOverview = active && (!detail || detail === "overview");
  overview.classList.toggle("is-hidden", !showOverview);
  overview.hidden = !showOverview;
  doc.getElementById("climateDetailPanel").hidden = !active || showOverview;
}

export const workspaceRoutes = { climate: ["climate", "climate-overview", climateDetailKeys, { label: "contextTools.climate", tab: "climate", top: true }] };
