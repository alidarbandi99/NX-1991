import { createTextElement as chartText } from "../dom.js";
import { svgNode as chartSvg, drawRectAndMarker } from "../graphics.js";
import { createTextElement } from "../dom.js";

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

export function reportVisuals(root, visuals) {
  const available = visuals.filter(Boolean);
  if (!available.length) return;
  const panel = document.createElement("div");
  panel.className = "lab-visuals nutrition-visuals";
  panel.dataset.reportExclude = "true";
  panel.append(...available);
  root.append(panel);
}

export function figureCard(label) {
  const result = document.createElement("figure");
  result.className = "lab-visual nutrition-visual";
  result.append(chartText("figcaption", label));
  return result;
}

export function pairedValueBars(label, rows, seriesLabels, format, unit, { sharedScale = false } = {}) {
  const valid = rows.filter(row => row.values.some(value => Number.isFinite(value) && value >= 0));
  if (!valid.length) return null;
  const figure = figureCard(label);
  figure.classList.add("lab-reference-bars");
  const colors = ["var(--ag-blue)", "var(--ag-green)", "var(--ag-amber)"];
  const allValues = valid.flatMap(row=>row.values).filter(value=>Number.isFinite(value)&&value>=0);
  const sharedMaximum = Math.max(0,...allValues);
  for (const row of valid) {
    const group = document.createElement("div");
    group.dataset.numericSeries = row.name;
    group.append(chartText("strong", row.name));
    const max = sharedScale ? sharedMaximum : Math.max(0, ...row.values.filter(value => Number.isFinite(value) && value >= 0));
    const graph = chartSvg("svg", { viewBox: "0 0 300 " + (row.values.length * 17), preserveAspectRatio: "none", "aria-hidden": "true" }, group);
    for (const [index, value] of row.values.entries()) {
      if (!Number.isFinite(value) || value < 0) continue;
      drawRectAndMarker(graph, { x: 0, y: index * 17 + 2, width: max === 0 ? 0 : 300 * value / max, height: 12, rx: 3, fill: colors[index % colors.length] }, { cx: max === 0 ? 2 : Math.max(2, 300 * value / max - 2), cy: index * 17 + 8, r: 2, fill: colors[index % colors.length] });
    }
    const detail = chartText("small", row.values.map((value, i) => seriesLabels[i] + ": " + (Number.isFinite(value) && value >= 0 ? format(value) + " " + unit : "—")).join(" · "));
    group.append(detail,chartText("small","0–"+format(max)+" "+unit));
    figure.append(group);
  }
  return figure;
}
