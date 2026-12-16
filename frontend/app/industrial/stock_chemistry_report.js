import { roundDisplaySignificant } from "../formatting.js";
import { stockAcidReasonLabel, stockChemistryStatusLabel } from "../../i18n/industrial/industrial_labels_v1.js";
function sourceWaterLines(water, t) {
  const lines = [];
  if (water) {
    lines.push(t("stock.waterBalance") + ": " + stockChemistryStatusLabel(t, water.status));
    if (water.status === "calculated") {
      lines.push(`pH ${water.measured_ph} · ${t("stock.waterImbalance")}: ${roundDisplaySignificant(water.imbalance_percent, 5)}%`);
      lines.push(`${t("stock.chemistryCarbon")}: ${roundDisplaySignificant(water.derived_evidence.inorganic_carbon_mmol_per_l, 5)}`);
    } else if (water.details || water.reason) lines.push(water.details || stockAcidReasonLabel(t, water.reason));
  }
  return lines;
}

function appendChemistrySampleDetails(lines, sample, t) {
  const allocation = sample.solid_equilibrium;
  if (allocation) {
    lines.push(`${t("stock.chemistryAllocation")}: ${allocation.status}`);
    for (const [name, amount] of Object.entries(allocation.solid_mol_per_kg_water || {})) {
      if (amount > 0) lines.push(`${name}: ${roundDisplaySignificant(amount, 5)} mol/kg water`);
    }
    if (allocation.reason) lines.push(allocation.reason);
  }
  if (sample.phase_coverage?.unassessed?.length) {
    lines.push(`${t("stock.chemistryMissing")}: ${sample.phase_coverage.unassessed.join(", ")}`);
  }
  for (const [name, item] of Object.entries(sample.additional_supersaturation || {})) {
    lines.push(`${t("stock.additionalSI")} · ${name}: SI ${roundDisplaySignificant(item.saturation_index, 5)} · ${item.basis}`);
  }
  for (const advice of sample.advisories || []) lines.push(advice);
  for (const limit of sample.model_limitations || []) {
    lines.push(`${t("stock.chemistryLimit")}: ${limit.code}`);
  }
}

export function stockChemistryLines(report, t) {
  if (!report) return [];
  const lines = [stockChemistryStatusLabel(t, report.status), t("stock.chemistryNotApproval")];
  if (report.reason) lines.push(stockAcidReasonLabel(t, String(report.reason)));
  lines.push(...sourceWaterLines(report.source_water_balance, t));
  if (report.missing?.length) lines.push(`${t("stock.chemistryMissing")}: ${report.missing.join(", ")}`);
  for (const sample of report.samples || (report.temperature_c != null ? [report] : [])) {
    const phases = Object.entries(sample.phases || {}).filter(([, item]) => Number.isFinite(item.saturation_index));
    const values = phases.map(([name, item]) => `${name}: SI ${roundDisplaySignificant(item.saturation_index, 5)}`);
    const supersaturated = phases.filter(([, item]) => item.saturation_index > 0).map(([name]) => name);
    const reason = sample.reason ? stockAcidReasonLabel(t, sample.reason) : sample.missing?.join(", ") || sample.components?.join(", ");
    const status = stockChemistryStatusLabel(t, sample.status);
    if (Number.isFinite(sample.ph)) lines.push(
      `${t(sample.ph_basis?.startsWith("measured") ? "stock.chemistryPh" : "chemistry.modelPh")}: ${roundDisplaySignificant(sample.ph, 5)}`,
    );
    if (sample.model_domain) lines.push(`${t("stock.chemistryLimit")}: ${JSON.stringify(sample.model_domain)}`);
    lines.push(`${sample.temperature_c} °C · ${status}${values.length ? " · " + values.join("; ") : ""}${reason ? " · " + reason : ""}`);
    if (supersaturated.length) lines.push(t("stock.supersaturationAdvice", { phases: supersaturated.join(", ") }));
    appendChemistrySampleDetails(lines, sample, t);
  }
  for (const [phase, item] of Object.entries(report.worst_checked_by_phase || {})) {
    lines.push(`${t("stock.worstTemperature")} · ${phase}: ${item.temperature_c} °C · SI ${roundDisplaySignificant(item.saturation_index, 5)}`);
  }
  return lines;
}
