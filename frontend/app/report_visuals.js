import { createTextElement as reportElement } from "./dom.js";
import { svgNode } from "./graphics.js";

export function reportVisuals(root, visuals) {
  const available = visuals.filter(Boolean);
  if (!available.length) return;
  const panel = document.createElement("div");
  panel.className = "lab-visuals";
  panel.dataset.reportExclude = "true";
  panel.append(...available);
  root.append(panel);
}

export function figureCard(label) {
  const result = document.createElement("figure");
  result.className = "lab-visual";
  result.append(reportElement("figcaption", label));
  return result;
}

export function reportDial({ label, value, unit, low, high, format, note, bands = [] }) {
  if (![value, low, high].every(Number.isFinite) || high <= low) return null;
  low = Math.min(low, value);
  high = Math.max(high, value);
  const fraction = Math.PI * (1 - (value - low) / (high - low));
  const result = figureCard(label);
  const graph = svgNode("svg", { viewBox: "0 0 160 91", "aria-hidden": "true", class: "lab-gauge" }, result);
  svgNode("path", { d: "M12 79a68 68 0 0 1 136 0", fill: "none", stroke: "currentColor", "stroke-width": 9, "stroke-linecap": "round", opacity: 0.26 }, graph);
  const colors = {"cool": "var(--ag-cyan)", "warm": "var(--ag-amber)", "green": "var(--ag-green)", "adequate": "var(--ag-green)", "low": "var(--ag-amber)", "high": "var(--ag-amber)"};
  let start = low;
  for (const band of bands) {
    const end = Math.min(high, band.upper ?? high);
    if (end > start) {
      const angle = x => Math.PI * (1 - (x - low) / (high - low));
      const a = angle(start), b = angle(end);
      svgNode("path", { d: "M" + (80 + 68 * Math.cos(a)) + " " + (79 - 68 * Math.sin(a)) + " A68 68 0 0 1 " + (80 + 68 * Math.cos(b)) + " " + (79 - 68 * Math.sin(b)), fill: "none", stroke: band.color || colors[band.status] || "var(--ag-muted)", "stroke-width": 9 }, graph);
    }
    start = Math.max(start, end);
  }
  svgNode("circle", { cx: 80 + 68 * Math.cos(fraction), cy: 79 - 68 * Math.sin(fraction), r: 6, fill: "currentColor" }, graph);
  const measured = reportElement("strong", format(value) + (unit ? " " + unit : ""));
  measured.dir = "ltr";
  graph.after(measured);
  const range = reportElement("small", format(low) + " – " + format(high));
  range.dir = "ltr";
  result.append(range);
  if (note) result.append(reportElement("span", note));
  return result;
}

export function referenceBars(label, rows, format) {
  const valid = rows.filter(row => [row.value, row.min, row.max].every(Number.isFinite) && row.min >= 0 && row.max > row.min);
  if (!valid.length) return null;
  const result = figureCard(label);
  result.classList.add("lab-reference-bars");
  for (const { name, value, unit, min, max } of valid) {
    const row = document.createElement("div");
    const scale = Math.max(max, value) * 1.15;
    row.append(reportElement("strong", name), reportElement("span", format(value) + " " + unit));
    const graph = svgNode("svg", { viewBox: "0 0 300 18", preserveAspectRatio: "none", "aria-hidden": "true" }, row);
    svgNode("rect", { x: 0, y: 3, width: 300, height: 12, rx: 5, fill: "var(--ag-surface-soft)" }, graph);
    // Purple band represents the actual laboratory reference interval, not a universal target.
    svgNode("rect", { x: min / scale * 300, y: 2, width: (max - min) / scale * 300, height: 14, rx: 4, fill: "var(--ag-chart-reference)" }, graph);
    // Keep the band visible behind the measured bar and preserve the original units.
    svgNode("rect", { x: 0, y: 5, width: Math.max(0, value) / scale * 300, height: 8, rx: 3, fill: "var(--ag-green)" }, graph);
    svgNode("circle", { cx: Math.max(0, value) / scale * 300, cy: 9, r: 3, fill: "var(--ag-green-active)" }, graph);
    const interval = reportElement("small", format(min) + "–" + format(max) + " " + unit);
    interval.dir = "ltr";
    row.append(interval);
    result.append(row);
  }
  return result;
}

/* Each row has its own labelled scale. No inferred zero or tolerance. */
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
    group.append(reportElement("strong", row.name));
    const max = sharedScale ? sharedMaximum : Math.max(0, ...row.values.filter(value => Number.isFinite(value) && value >= 0));
    const graph = svgNode("svg", { viewBox: "0 0 300 " + (row.values.length * 17), preserveAspectRatio: "none", "aria-hidden": "true" }, group);
    for (const [index, value] of row.values.entries()) {
      if (!Number.isFinite(value) || value < 0) continue;
      svgNode("rect", { x: 0, y: index * 17 + 2, width: max === 0 ? 0 : 300 * value / max, height: 12, rx: 3, fill: colors[index % colors.length] }, graph);
      svgNode("circle", { cx: max === 0 ? 2 : Math.max(2, 300 * value / max - 2), cy: index * 17 + 8, r: 2, fill: colors[index % colors.length] }, graph);
    }
    const detail = reportElement("small", row.values.map((value, i) => seriesLabels[i] + ": " + (Number.isFinite(value) && value >= 0 ? format(value) + " " + unit : "—")).join(" · "));
    group.append(detail,reportElement("small","0–"+format(max)+" "+unit));
    figure.append(group);
  }
  return figure;
}
