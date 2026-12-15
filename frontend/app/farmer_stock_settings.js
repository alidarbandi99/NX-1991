// Farmer drafts reuse the stock planner, not saved manual pins. Preserve actual prepared inventory and explicit pH dosing.
export function farmerAutomaticStockSettings(settings, adjusters = [], stockOnly = false) {
  if (!settings) return settings;
  const assignments = Object.fromEntries(Object.entries(settings.assignments || {}).filter(([,id]) => Boolean(settings.tanks?.[id]?.prepared)));
  for (const name of adjusters) {
    if (!Object.prototype.hasOwnProperty.call(assignments, name)) assignments[name] = "separate";
  }
  // Farmer recipes are volume-based. Keep industrial flow on the original draft.
  const result = { ...settings, assignments };
  delete result.fractions;
  delete result.final_flow_l_per_h;
  if (settings.tanks) result.tanks = Object.fromEntries(Object.entries(settings.tanks).map(([id, tank]) => {
    const copy = { ...tank };
    delete copy.injection_flow_l_per_h;
    return [id, copy];
  }));
  if (settings.mode === "direct") {
    // The editor retains the stock draft for switching back to A/B; a direct
    // farmer calculation does not use or approve any stock tank inventory.
    result.tanks = {};
    result.assignments = Object.fromEntries(Object.entries(assignments).filter(([,id])=>id==="separate"));
    if (settings.water_acid_advice) result.water_acid_advice = Object.fromEntries(
      Object.entries(settings.water_acid_advice).filter(([id])=>id==="direct"),
    );
  }
  if (stockOnly) {
    // The nutrition workspace prepares stock tanks, not irrigation water.
    delete result.irrigation_acid;
    delete result.acid_targets_mg_l;
    for(const name of adjusters) delete result.assignments[name];
  } else if (settings.irrigation_acid) {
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

// Conservative recipe batch from configured capacity. The existing stock
// planner determines actual active tanks, compatibility and usable capacity.
export function farmerBatchLiters(settings, directLiters) {
  if (!["ab", "multi"].includes(settings?.mode)) return directLiters;
  const tanks = Object.values(settings.tanks || {});
  if (!tanks.length) return null;
  const capacities = [];
  for (const tank of tanks) {
    if (!Number.isFinite(tank.liters) || tank.liters <= 0 || !Number.isFinite(tank.factor) || tank.factor <= 1) return null;
    const available = tank.prepared == null ? tank.liters : tank.prepared.available_liters;
    if (!Number.isFinite(available) || available < 0 || available > tank.liters) return null;
    const capacity = available * tank.factor;
    if (!Number.isFinite(capacity)) return null;
    // Preserve empty/inactive tanks for the planner's independent safety checks.
    if (tank.role !== "inactive" && capacity > 0) capacities.push(capacity);
  }
  return capacities.length ? Math.min(...capacities) : null;
}
