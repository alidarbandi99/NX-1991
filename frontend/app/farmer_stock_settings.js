// Farmer drafts reuse the stock planner, not saved manual pins. Preserve actual prepared inventory and explicit pH dosing.
export function farmerAutomaticStockSettings(settings, adjusters = []) {
  if (!settings) return settings;
  const assignments = Object.fromEntries(Object.entries(settings.assignments || {}).filter(([,id]) => Boolean(settings.tanks?.[id]?.prepared)));
  for (const name of adjusters) {
    if (!Object.prototype.hasOwnProperty.call(assignments, name)) assignments[name] = "separate";
  }
  return { ...settings, assignments };
}
