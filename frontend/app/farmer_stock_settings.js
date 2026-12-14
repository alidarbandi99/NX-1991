// Farmer drafts reuse the stock planner, not saved manual pins. Preserve actual prepared inventory and explicit pH dosing.
export function farmerAutomaticStockSettings(settings, adjusters = []) {
  if (!settings) return settings;
  const assignments = Object.fromEntries(Object.entries(settings.assignments || {}).filter(([,id]) => Boolean(settings.tanks?.[id]?.prepared)));
  for (const name of adjusters) {
    if (!Object.prototype.hasOwnProperty.call(assignments, name)) assignments[name] = "separate";
  }
  const result = { ...settings, assignments };
  if (settings.irrigation_acid) {
    const advice = { ...settings.irrigation_acid };
    const temperature = settings.carrier_temperature?.temperature_c;
    delete advice.water_temperature_c;
    delete advice.water_temperature_source;
    if (Number.isFinite(temperature)) {
      advice.water_temperature_c = temperature;
      advice.water_temperature_source = "measured";
    }
    result.irrigation_acid = advice;
  }
  return result;
}
