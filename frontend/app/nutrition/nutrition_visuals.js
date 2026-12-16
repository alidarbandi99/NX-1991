import { createTextElement } from "../dom.js";
import { pairedValueBars, reportVisuals } from "../report_visuals.js";

// Use only the server's declared, verified result. An unknown final is not zero.
export function solverVisualRows(result, keys) {
  return keys.flatMap(key => {
    const row = result?.nutrient_diagnostics?.elements?.[key];
    const target = result?.targets_mg_per_l?.[key];
    const achieved = row ? row.final_mg_per_l : null;
    if (!Number.isFinite(target) || target < 0) return [];
    return [{ name: key, values: [target, Number.isFinite(achieved) && achieved >= 0 ? achieved : null],
      delta: Number.isFinite(row?.delta_percent) ? row.delta_percent : null,
      sources: [row?.water_mg_per_l, row?.fertilizer_mg_per_l].map(value => Number.isFinite(value) && value >= 0 ? value : null) }];
  });
}
export function calculatorVisualRows(result) {
  return Object.entries(result?.final_elements_verified_mg_per_l || {}).filter(([, value]) => Number.isFinite(value) && value >= 0)
    .map(([name,value]) => ({ name, values: [value] }));
}
export function renderNutritionVisuals(root, result, keys, t, format) {
  root.replaceChildren();
  if (!result) return;
  const rows = solverVisualRows(result, keys);
  const target = pairedValueBars(t("solver.resultsTitle"), rows, [t("common.target"), t("common.achieved")], format, "mg/L");
  const source = pairedValueBars(t("solver.contributions"), rows.map(row => ({ name: row.name, values: row.sources })), ["H₂O", t("common.fertilizer")], format, "mg/L");
  if (target) {
    const items = new Map(Array.from(target.querySelectorAll("[data-numeric-series]"), node => [node.dataset.numericSeries, node]));
    for (const row of rows) {
      if (row.delta === null) continue;
      const item = items.get(row.name);
      const delta = createTextElement("small", t("common.delta") + ": " + format(row.delta) + "%");
      item?.append(delta);
    }
  }
  reportVisuals(root, [target, source]);
}
export function renderCalculatorVisuals(root, result, t, format) {
  root.replaceChildren();
  if (!result) return;
  const rows=calculatorVisualRows(result);
  const groups=[["N_total","N","P","K","Ca","Mg","S"],["Fe","Mn","Zn","Cu","B","Mo","Ni"]];
  const used=new Set(groups.flat());
  const sets=[...groups.map(keys=>rows.filter(row=>keys.includes(row.name))),rows.filter(row=>!used.has(row.name))];
  const solution=result.water_calculation_provisional?{}:result.ec?.ec_mS_per_cm||{};
  const water=result.water_calculation_provisional?{}:result.ec_water?.ec_mS_per_cm||{};
  const ec=pairedValueBars(t("live.ec"),["25.0","18.0"].map(key=>({name:Number(key)+" °C",values:[solution[key],water[key]]})),[t("live.solution"),t("live.water")],format,"mS/cm",{sharedScale:true});
  reportVisuals(root,[...sets.map(group=>pairedValueBars(t("common.achieved")+" · "+group.map(row=>row.name).join(" / "),group,[t("common.achieved")],format,"mg/L",{sharedScale:true})),ec]);
}
