// Old saved solves can predate diagnostic rows. Only reconstruct missing
// fields for those records. An explicit null from the engine always wins.
function legacyDifference(value, target) {
  return Number.isFinite(value) && Number.isFinite(target) ? value - target : null;
}

export function solverTargetRow(result, key) {
  const targets = result.targets_mg_per_l || {};
  const hasTarget = Object.prototype.hasOwnProperty.call(targets, key);
  const target = Number.isFinite(targets[key]) ? targets[key] : null;
  const actual = Number.isFinite(result.achieved_elements_mg_per_l?.[key]) ? result.achieved_elements_mg_per_l[key] : null;
  const diagnostic = result.nutrient_diagnostics?.elements?.[key];
  if (diagnostic) return { hasTarget, target, actual, diagnostic,
    delta: diagnostic.delta_mg_per_l, percent: diagnostic.delta_percent };
  const error = result.errors_mg_per_l?.[key];
  const relative = result.errors_percent?.[key];
  return { hasTarget, target, actual, diagnostic,
    delta: Number.isFinite(error) ? error : legacyDifference(actual, target),
    percent: Number.isFinite(relative) ? relative : Number.isFinite(actual) && Number.isFinite(target) && target !== 0 ? (actual - target) / target * 100 : null };
}

export function inventoryRow(result, prepared, key) {
  const target = result?.targets_mg_per_l?.[key];
  const row = result?.nutrient_diagnostics?.elements?.[key] || {};
  const evidence = prepared ? result.delivery_checks?.delivered_target_deltas?.[key] : row;
  const final = prepared ? prepared.final_elements_verified_mg_per_l?.[key] : row.final_mg_per_l;
  const finalKnown = prepared ? prepared.elements_mg_per_l?.[key] ?? null : row.final_known_contribution_mg_per_l;
  const delta = evidence?.delta_mg_per_l === undefined ? legacyDifference(final, target) : evidence.delta_mg_per_l;
  const bound = evidence?.delta_known_contribution_mg_per_l === undefined
    ? legacyDifference(finalKnown, target) : evidence.delta_known_contribution_mg_per_l;
  return {
    target, final, finalKnown,
    water: prepared ? prepared.water_elements_verified_mg_per_l?.[key] : row.water_mg_per_l,
    waterKnown: prepared ? prepared.water_elements_mg_per_l?.[key] ?? null : row.water_known_contribution_mg_per_l,
    fertilizer: prepared ? prepared.fertilizer_elements_mg_per_l?.[key] ?? null : row.fertilizer_mg_per_l,
    deficit: Number.isFinite(delta) ? Math.max(0, -delta) : null,
    surplus: Number.isFinite(delta) ? Math.max(0, delta) : null,
    knownSurplus: bound > 0 ? bound : null,
  };
}
