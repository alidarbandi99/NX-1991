const key = name => "solver.farmer." + name;
const amount = (value, unit) => Number.isFinite(value) ? String(Number(value.toPrecision(8))) + " " + unit : "—";
function acidLines(advice, t) {
  if (!advice) return [];
  if (advice.status !== "estimated") return [t(key("prepAcidUnavailable"))];
  const dose = Number.isFinite(advice.estimated_product_ml) ? amount(advice.estimated_product_ml, "mL") : amount(advice.estimated_product_g, "g");
  return [t(key("prepAcidEstimate")) + ": " + advice.chemical + " · " + dose, t("stock.acidSafety")];
}
function scopeLines(scope, items, plan, t) {
  const reading = plan.delivery?.manual_ph?.[scope] || {};
  const acid = plan.settings?.water_acid_advice?.[scope];
  const lines = items.map(item => item.name + " — " + amount(item.stock_amount ?? item.separate_delivery_ml ?? item.recipe_amount, item.unit));
  lines.push(t(key("prepMeasuredPh")) + ": " + (reading.measured_ph ?? "—"));
  if (Number.isFinite(acid?.residual_meq_l)) lines.push(t(key("prepResidual")) + ": " + acid.residual_meq_l);
  return [...lines, ...(!Number.isFinite(reading.measured_ph) ? [t(key("prepUnknownPh"))] : [t(key("prepRecheckPh"))]), ...acidLines(reading.water_treatment, t)];
}
function tankLines(plan, t) {
  const lines = [];
  for (const id of Object.keys(plan.settings?.tanks || {}).sort()) {
    const tank = plan.tanks?.find(item => item.id === id);
    if (!tank) { lines.push(t(key("prepUnused"), { tank: id })); continue; }
    lines.push("", t(key("prepTank"), { tank: id }) + " · " + amount(tank.liters, "L"),
      ...(tank.prepared ? [t(key("prepExisting"))] : []),
      ...scopeLines(id, tank.ingredients || [], plan, t),
      t("stock.doseLabel") + ": " + amount(tank.dose_ml, "mL"));
  }
  return lines;
}
export function farmerPreparationLines(plan, t, verified) {
  const lines = [t(key("prepTitle"))];
  if (!plan) return [...lines, t(key("prepDraft")), t(key("prepMissing"))];
  if (!verified) lines.push(t(key("prepDraft")));
  if (plan.mode !== "direct") lines.push(...tankLines(plan, t));
  const separate = (plan.ingredients || []).filter(item => item.assignment === "separate");
  lines.push("", t(key("prepDirect")), ...scopeLines(plan.mode === "direct" ? "direct" : "final", separate, plan, t));
  for (const item of (plan.ingredients || []).filter(item => item.assignment == null)) lines.push(item.name + " — " + t("stock.finding.unassigned"));
  const acid = plan.delivery?.irrigation_acid;
  if (acid) {
    if (Number.isFinite(acid.target_ph)) lines.push(t(key("prepTargetPh")) + ": " + acid.target_ph);
    lines.push(...acidLines(acid, t));
  } else if (!Object.keys(plan.settings?.water_acid_advice || {}).length) lines.push(t(key("prepNoAcid")));
  if (verified) {
    lines.push(t(key("prepSequence")), t(key("prepCheckBeforeUse")));
    if (plan.mode !== "direct") lines.push(t(key("prepSeparate")));
  }
  return lines;
}
