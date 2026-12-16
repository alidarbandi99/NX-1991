import { bindScientificViewport } from "./gestures.js";
const ns = "http://www.w3.org/2000/svg";
const ringColors = ["var(--ag-chart-soil-sand)", "var(--ag-chart-soil-silt)", "var(--ag-chart-soil-clay)"];

export function svgNode(tag, attrs, parent) {
  const node = document.createElementNS(ns, tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  if (parent) parent.append(node);
  return node;
}

export function reportElement(tag, text, cls) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (cls) node.className = cls;
  return node;
}

export function reportVisuals(root, visuals) {
  const available = visuals.filter(Boolean);
  if (!available.length) return;
  const panel = document.createElement("div");
  panel.className = "lab-visuals";
  panel.dataset.reportExclude = "true";
  panel.append(...available);
  root.append(panel);
}

function card(label) {
  const result = document.createElement("figure");
  result.className = "lab-visual";
  result.append(reportElement("figcaption", label));
  return result;
}

export function reportDial({ label, value, unit, low, high, format, note, bands = [] }) {
  if (!Number.isFinite(value)) return null;
  low = Math.min(low, value);
  high = Math.max(high, value);
  const fraction = Math.PI * (1 - (value - low) / (high - low));
  const result = card(label);
  const graph = svgNode("svg", { viewBox: "0 0 160 91", "aria-hidden": "true", class: "lab-gauge" }, result);
  svgNode("path", { d: "M12 79a68 68 0 0 1 136 0", fill: "none", stroke: "currentColor", "stroke-width": 9, "stroke-linecap": "round", opacity: 0.26 }, graph);
  const colors = { cool: "var(--ag-cyan)", warm: "var(--ag-amber)", green: "var(--ag-green)", adequate: "var(--ag-green)", slightly_alkaline: "var(--ag-green-active)", non_saline: "var(--ag-green)", slight_salinity: "var(--ag-climate)", moderate_salinity: "var(--ag-amber)", strong_salinity: "var(--ag-danger)", extreme_salinity: "var(--ag-danger-strong)", acidic: "var(--ag-amber)", alkaline: "var(--ag-amber)", low: "var(--ag-amber)", high: "var(--ag-amber)" };
  let start = low;
  for (const band of bands) {
    const end = Math.min(high, band.upper ?? high);
    if (end > start) {
      const angle = x => Math.PI * (1 - (x - low) / (high - low));
      const a = angle(start), b = angle(end);
      svgNode("path", { d: "M" + (80 + 68 * Math.cos(a)) + " " + (79 - 68 * Math.sin(a)) + " A68 68 0 0 1 " + (80 + 68 * Math.cos(b)) + " " + (79 - 68 * Math.sin(b)), fill: "none", stroke: colors[band.status] || "var(--ag-muted)", "stroke-width": 9 }, graph);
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

export function reportDonut(label, series, format) {
  if (!series.every(([, value]) => Number.isFinite(value) && value >= 0)) return null;
  const total = series.reduce((sum, [, value]) => sum + value, 0);
  if (total <= 0) return null;
  const result = card(label);
  const graph = svgNode("svg", { viewBox: "0 0 100 100", "aria-hidden": "true", class: "lab-ring" }, result);
  const circumference = 2 * Math.PI * 37;
  let offset = 0;
  series.forEach(([name, value], index) => {
    const length = value / total * circumference;
    svgNode("circle", { cx: 50, cy: 50, r: 37, fill: "none", stroke: ringColors[index], "stroke-width": 17,
      transform: "rotate(-90 50 50)", "stroke-dasharray": length + " " + circumference, "stroke-dashoffset": -offset }, graph);
    offset += length;
    result.append(reportElement("small", name + " · " + format(value) + "%"));
  });
  return result;
}

export function referenceBars(label, rows, format) {
  const valid = rows.filter(row => [row.value, row.min, row.max].every(Number.isFinite) && row.min >= 0 && row.max > row.min);
  if (!valid.length) return null;
  const result = card(label);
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
  const figure = card(label);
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

/* Scatter, not interpolation: missing intervals must remain unknown. */
export function observationPlot(label, points, unit, format, { start = 0, end = 1440 } = {}) {
  const valid = points.filter(point => Number.isFinite(point.minute) && point.minute >= start && point.minute <= end && Number.isFinite(point.value));
  if (!valid.length || !(end > start)) return null;
  const figure = card(label);
  const graph = svgNode("svg", { viewBox: "0 0 320 144", role: "img", "aria-label": label + " · " + unit, direction: "ltr" }, figure);
  bindScientificViewport(graph, "0 0 320 144");
  const { min, max } = finiteStatistics(valid.map(point => point.value));
  const pad = max === min ? Math.max(Math.abs(min) * .05, .01) : (max - min) * .08;
  const low = min - pad, high = max + pad;
  const x = minute => 45 + 260 * (minute - start) / (end - start);
  const y = value => 108 - 92 * (value - low) / (high - low);
  for (const value of [min, ...(min === max ? [] : [(min + max) / 2, max])]) {
    svgNode("line", { x1: 45, x2: 305, y1: y(value), y2: y(value), stroke: "currentColor", opacity: .2 }, graph);
    svgNode("text", { x: 41, y: y(value) + 3, "text-anchor": "end", "font-size": 9, fill: "currentColor" }, graph).textContent = format(value);
  }
  for (const minute of [start, (start + end) / 2, end]) {
    const time = String(Math.floor(minute / 60)).padStart(2, "0") + ":" + String(Math.floor(minute % 60)).padStart(2, "0");
    svgNode("text", { x: x(minute), y: 125, "text-anchor": minute === start ? "start" : minute === end ? "end" : "middle", "font-size": 9, fill: "currentColor" }, graph).textContent = time;
  }
  for (const point of valid) {
    const mark = svgNode("circle", { cx: x(point.minute), cy: y(point.value), r: 3.5, fill: "var(--ag-cyan)" }, graph);
    svgNode("title", {}, mark).textContent = format(point.value) + " " + unit;
  }
  svgNode("text", { x: 175, y: 139, "text-anchor": "middle", "font-size": 9, fill: "currentColor" }, graph).textContent = unit;
  figure.append(reportElement("small", "n = " + valid.length + " · " + format(min) + "–" + format(max) + " " + unit));
  return figure;
}

/** Summarize all finite readings without argument-list limits. */
export function finiteStatistics(values) {
  let count = 0, sum = 0, min = Infinity, max = -Infinity;
  for (const value of values) {
    if (!Number.isFinite(value)) continue;
    count += 1;
    sum += value;
    min = Math.min(min, value);
    max = Math.max(max, value);
  }
  return count ? { count, mean: sum / count, min, max } : { count: 0, mean: null, min: null, max: null };
}
