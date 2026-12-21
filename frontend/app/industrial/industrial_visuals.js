import { createTextElement as chartText } from "../dom.js";
import { svgNode as chartSvg, drawRectAndMarker } from "../graphics.js";
import { createTextElement } from "../dom.js";
import { roundDisplaySignificant } from "../formatting.js";
import { industrialText } from "./industrial_display.js";

const numeric = value => Number.isFinite(value) && value >= 0 ? value : null;

// Session observations are read-only, not an assertion of a live connection or authorization.
export function industrialVisualRows(report) {
  const feedback = report?.feedback;
  if (!feedback) return { flows: [], volumes: [] };
  const flows = Object.entries(feedback.channels || {}).map(([name, row]) => ({
    name, values: [numeric(row.target_l_per_h), numeric(row.actual_l_per_h)],
    deviation: Number.isFinite(row.difference_percent) ? row.difference_percent : null, status: row.status,
  }));
  const volumes = Object.entries(report.mode_review?.fixed_session || {}).map(([name, row]) => ({
    name, values: [numeric(row.target_liters), numeric(row.measured_liters), numeric(row.remaining_liters)],
  }));
  return { flows, volumes };
}

export function renderIndustrialVisuals(root, report, t) {
  const format = value => roundDisplaySignificant(value, 6).toString();
  const label = (value, params) => industrialText(t, value, params);
  const { flows, volumes } = industrialVisualRows(report);
  const flow = pairedValueBars(label("Independent sensor observations"), flows, [label("Target L/h"), label("Measured L/h")], format, "L/h");
  if (flow) {
    const groups = new Map(Array.from(flow.querySelectorAll("[data-numeric-series]"), node => [node.dataset.numericSeries, node]));
    for (const row of flows) {
      const group = groups.get(row.name);
      const note = createTextElement("small", [row.status ? label(row.status) : "—", row.deviation === null ? "—" : format(row.deviation) + "%"].join(" · "));
      group?.append(note);
    }
  }
  const ec = report.mode_review?.ec;
  const chemistry = ec ? pairedValueBars("EC · 25 °C", [{ name: "EC", values: [numeric(ec.target_mS_cm), numeric(ec.measured_mS_cm), numeric(ec.expected_estimate_mS_cm)] }], [t("common.target"),
      t("industrial.observed"),
      t("industrial.estimate")], format, "mS/cm") : null;
  reportVisuals(root, [flow, pairedValueBars(label("Volume per irrigation · {status}", { status: "" }), volumes, [label("Target L"),label("Delivered L"),label("Remaining dose L")],format,"L"), chemistry]);
}

export function reportVisuals(root, visuals) {
  const available = visuals.filter(Boolean);
  if (!available.length) return;
  const panel = document.createElement("div");
  panel.className = "lab-visuals industrial-visuals";
  panel.dataset.reportExclude = "true";
  panel.append(...available);
  root.append(panel);
}

export function figureCard(label) {
  const result = document.createElement("figure");
  result.className = "lab-visual industrial-visual";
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
