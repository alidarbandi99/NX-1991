// Shared navigation destinations only; no dispatch or approval is performed here.
export const industrialRoutes = Object.freeze({
  plc: "stockWiredConnection", ble: "stockGatewayConnection", monitor: "stockSensorMonitor",
  session: "stockSessionPreview", tanks: "stockDetails", equipment: "stockEquipmentProfilesPanel",
  safety: "stockIndustrialReview", automatic: "stockIndustrialReview", manual: "stockObservationForm",
  recipe: "stockContext", proportional: "stockSessionMode", fixed_session: "stockSessionMode",
  target_ec: "stockSessionMode", hybrid: "stockSessionMode"
});
