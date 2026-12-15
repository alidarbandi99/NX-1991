import { practicalMassParts } from "./formatting.js";
const key = name => "solver.farmer." + name;
const amount = (value, unit) => Number.isFinite(value) ? String(Number(value.toPrecision(8))) + " " + unit : "—";
const finalVolume = m3 => amount(m3,"m³")+" ("+amount(m3*1000,"L")+")";
function acidLines(advice, t) {
  if (!advice) return [];
  if (advice.status !== "estimated") return [t(key("prepAcidUnavailable"))];
  const quantities = [];
  if (Number.isFinite(advice.estimated_product_ml)) quantities.push(amount(advice.estimated_product_ml,"mL"), amount(advice.estimated_product_ml/1000,"L"));
  if (Number.isFinite(advice.estimated_product_g)) quantities.push(amount(advice.estimated_product_g,"g"));
  const product=advice.product_declaration;
  const lines=[t(key("prepAcidEstimate")) + ": " + advice.chemical + (Number.isFinite(product?.concentration_wt_percent) ? " · "+product.concentration_wt_percent+"%" : "") + " · " + quantities.join(" / ")];
  if (Number.isFinite(advice.water_liters)) lines.push(t("stock.acidPreparationWater")+": "+amount(advice.water_liters,"L"));
  if (advice.element && Number.isFinite(advice.estimated_final_mg_l)) lines.push(advice.element+" · "+amount(advice.estimated_final_mg_l,"mg/L"));
  return [...lines,t("stock.acidSafety")];
}
function ingredientAmount(value, unit) {
  if (unit==="g" && Number.isFinite(value) && value!==0) {
    const [display,symbol]=practicalMassParts(value);
    return display+" "+symbol;
  }
  return amount(value,unit);
}
function scopeLines(scope, items, plan, t) {
  const reading = plan.delivery?.manual_ph?.[scope] || {};
  const acid = plan.settings?.water_acid_advice?.[scope];
  const lines = [...acidLines(reading.water_treatment, t), ...items.map(item => item.name + " — " + ingredientAmount(item.stock_amount ?? item.separate_delivery_ml ?? item.recipe_amount, item.unit))];
  lines.push(t(key("prepMeasuredPh")) + ": " + (reading.measured_ph ?? "—"));
  if (Number.isFinite(acid?.residual_meq_l)) lines.push(t(key("prepResidual")) + ": " + acid.residual_meq_l);
  return [...lines, ...(!Number.isFinite(reading.measured_ph) ? [t(key("prepUnknownPh"))] : [t(key("prepRecheckPh"))])];
}
function tankUsageLines(tank, plan, t, verified) {
  if (!verified || !plan.complete || !(tank.dose_l_per_final_m3 > 0) || !Number.isFinite(tank.dose_l_per_final_m3)) return [];
  const capacity = tank.capacity_final_m3;
  const limiting = plan.delivery?.preparation?.limiting_stock_final_m3;
  const lines = Number.isFinite(capacity) && capacity >= 0 ? [t(key("prepTankYield"), {volume:finalVolume(capacity)})] : [];
  // Demonstrate a withdrawal supported by the entire active stock set.
  if (Number.isFinite(limiting) && limiting > 0) {
    const dose = Math.min(100, limiting * tank.dose_l_per_final_m3);
    if (dose > 0) lines.push(t(key("prepTankWithdrawal"), {dose:amount(dose,"L"),volume:finalVolume(dose / tank.dose_l_per_final_m3)}));
  }
  return lines;
}
function tankLines(plan, t, verified) {
  const lines = [];
  for (const id of Object.keys(plan.settings?.tanks || {}).sort()) {
    const tank = plan.tanks?.find(item => item.id === id);
    if (!tank) { lines.push(t(key("prepUnused"), { tank: id })); continue; }
    lines.push("", t(key("prepTank"), { tank: id }) + " · " + amount(tank.liters, "L"),
      ...(tank.prepared ? [t(key("prepExisting"))] : []),
      ...scopeLines(id, tank.ingredients || [], plan, t),
      t("stock.doseLabel") + ": " + amount(tank.dose_ml, "mL"), ...tankUsageLines(tank, plan, t, verified));
  }
  return lines;
}
export function farmerPreparationLines(plan, t, verified) {
  const lines = [t(key("prepTitle"))];
  if (!plan) return [...lines, t(key("prepDraft")), t(key("prepMissing"))];
  if (!verified) lines.push(t(key("prepDraft")));
  if (plan.mode !== "direct") {
    const capacity = plan.delivery?.preparation?.limiting_stock_final_m3;
    if (verified && plan.complete && Number.isFinite(capacity) && capacity >= 0) lines.push(t(key("prepSetYield"), {volume:finalVolume(capacity)}));
    lines.push(...tankLines(plan, t, verified));
  }
  const directAcid=plan.mode==="direct" && !plan.delivery?.acid_accounting?.requires_review
    ? plan.delivery?.manual_ph?.direct?.water_treatment?.matched_solver_product : null;
  const separate = (plan.ingredients || []).filter(item => item.assignment === "separate"
    && (item.separate_delivery_ml ?? item.recipe_amount) !== 0 && item.name!==directAcid);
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
