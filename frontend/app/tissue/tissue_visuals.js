import { createTextElement as chartText } from "../dom.js";
import { svgNode as chartSvg, drawRectAndMarker, drawArc } from "../graphics.js";
import { svgNode as svg } from "../graphics.js";
import { bindScientificViewport } from "../gestures.js";
// Descriptive visualizations of the scientific diagnostic response, not a crop-health or dose model.


const colors = { deficient: "var(--ag-amber)", below: "var(--ag-amber)", sufficient: "var(--ag-green)", above: "var(--ag-violet)", excess: "var(--ag-violet)", toxicity: "var(--ag-danger)" };
const categories = { deficient: "below", below: "below", sufficient: "sufficient", above: "above", excess: "above", toxicity: "toxicity" };
export function tissueChartModel(rows = []) {
  const measured = rows.filter(row => Number.isFinite(row.value) && row.value >= 0);
  const classified = measured.filter(row => Object.prototype.hasOwnProperty.call(categories, row.status));
  const counts = { below: 0, sufficient: 0, above: 0, toxicity: 0 };
  for (const row of classified) counts[categories[row.status]]++;
  const points = classified.flatMap(row => {
    const low = row.rule?.[1], high = row.rule?.[2];
    if (!Number.isFinite(low) || !Number.isFinite(high) || low < 0 || high <= low) return [];
    const midpoint = low + (high - low) / 2;
    const value = row.value / midpoint * 100, lower = low / midpoint * 100, upper = high / midpoint * 100;
    return [value, lower, upper].every(Number.isFinite) ? [{ element: row.element, value, lower, upper, status: row.status, color: colors[row.status] }] : [];
  });
  return { measured: measured.length, classified: classified.length, counts, points,
    sufficientShare: classified.length ? 100 * counts.sufficient / classified.length : null };
}
export function tissueSampleSummary(entries, references) {
  const byId = new Map(references.map(ref => [ref.id, ref.crop]));
  const crops = new Set(entries.map(entry => byId.get(entry?.input?.reference_id)).filter(Boolean));
  const dates = entries.map(entry => entry?.samplingDate).filter(date => typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(Date.parse(date)) && new Date(Date.parse(date)).toISOString().slice(0, 10) === date).sort();
  return { samples: entries.length, crops: crops.size, lastDate: dates.at(-1) || null };
}
function el(tag, value) {
  const node = document.createElement(tag);
  if (value != null) node.textContent = value;
  return node;
}

function figure(label, kind) {
  const node = el("figure");
  node.className = "lab-visual tissue-visual tissue-chart";
  node.dataset.tissueChart = kind;
  node.append(el("figcaption", label));
  return node;
}
function chart(node, viewBox, label) {
  const graph = svg("svg", { viewBox, width: "100%", role: "img", "aria-label": label }, node);
  bindScientificViewport(graph, viewBox);
  return graph;
}
function label(graph, x, y, value, anchor = "middle") {
  svg("text", { x, y, "text-anchor": anchor, "font-size":"var(--ag-type-size-10px)", fill: "currentColor" }, graph).textContent = value;
}
function bars(model, t, format) {
  if (!model.points.length) return null;
  const node = figure(t("referencePercent"), "bars");
  const width = Math.max(320, model.points.length * 38 + 54);
  const graph = chart(node, "0 0 " + width + " 190", t("referencePercent"));
  const maximum = Math.max(100, ...model.points.flatMap(point => [point.value, point.upper]));
  const y = v => 145 - 114 * v / maximum;
  const span = (width - 48) / model.points.length;
  for (const v of [0, 100, maximum].filter((v, i, a) => a.indexOf(v) === i)) {
    svg("line", { x1: 40, x2: width - 8, y1: y(v), y2: y(v), stroke: "currentColor", opacity: .25, "stroke-dasharray": "3 3" }, graph);
    label(graph, 36, y(v) + 3, format(v), "end");
  }
  model.points.forEach((point, index) => {
    const x = 40 + span * index + span / 2;
    svg("rect", { x: x - span * .4, y: y(point.upper), width: span * .8, height: y(point.lower) - y(point.upper), fill: "color-mix(in srgb, var(--ag-violet) 24%, var(--ag-surface))", opacity: .75 }, graph);
    const bar = svg("rect", { x: x - span * .24, y: y(point.value), width: span * .48, height: 145 - y(point.value), rx: 2, fill: point.color, "data-element": point.element }, graph);
    svg("title", {}, bar).textContent = point.element + " " + format(point.value) + "% · " + t(point.status);
    if (point.value === 0) svg("circle", { cx: x, cy: 145, r: 3, fill: point.color }, graph);
    label(graph, x, 161, point.element);
  });
  node.append(el("small", t("referencePercentNote")));
  const chips = el("div"); chips.className = "tissue-chips";
  for (const point of model.points) {
    const chip = el("span", point.element + " " + format(point.value) + "% · " + t(point.status));
    chip.dataset.status = point.status;
    chips.append(chip);
  }
  node.append(chips);
  return node;
}
function radar(model, t, format) {
  const points = model.points.filter(point => ["N", "P", "K", "Ca", "Mg", "Fe", "Zn", "B"].includes(point.element));
  if (points.length < 3) return null;
  const node = figure(t("referenceRadar"), "radar"), graph = chart(node, "0 0 300 240", t("referenceRadar"));
  const maximum = Math.max(100, ...points.flatMap(point => [point.value, point.upper]));
  function coordinates(values) {
    return values.map((value, i) => {
      const a = i * 2 * Math.PI / points.length - Math.PI / 2;
      return [150 + 85 * value / maximum * Math.cos(a), 112 + 85 * value / maximum * Math.sin(a)];
    });
  }
  const polygon = (values, fill, stroke, kind) => svg("polygon", { points: coordinates(values).map(pair => pair.join(",")).join(" "), fill, stroke, "stroke-width": 2, "data-series": kind }, graph);
  polygon(points.map(() => maximum), "none", "var(--ag-muted)", "scale");
  polygon(points.map(() => 100), "none", "var(--ag-green)", "midpoint");
  polygon(points.map(point => point.value), "color-mix(in srgb, var(--ag-violet) 28%, transparent)", "var(--ag-violet)", "sample");
  coordinates(points.map(() => maximum * 1.18)).forEach(([x, y], i) => label(graph, x, y + 3, points[i].element));
  coordinates(points.map(point => point.value)).forEach(([x, y], i) => {
    const dot = svg("circle", { cx: x, cy: y, r: 3, fill: points[i].color }, graph);
    svg("title", {}, dot).textContent = points[i].element + " " + format(points[i].value) + "%";
  });
  node.append(el("small", t("referenceRadarNote")));
  return node;
}
function distribution(model, t, format) {
  if (!model.classified) return null;
  const node = figure(t("classifiedDistribution"), "distribution"), graph = chart(node, "0 0 160 112", t("classifiedDistribution"));
  const palette = { below: colors.below, sufficient: colors.sufficient, above: colors.above, toxicity: colors.toxicity };
  const total = 2 * Math.PI * 37; let offset = 0;
  for (const [key, count] of Object.entries(model.counts)) {
    if (!count) continue;
    const length = count / model.classified * total;
    svg("circle", { cx: 80, cy: 55, r: 37, fill: "none", stroke: palette[key], "stroke-width": 17, transform: "rotate(-90 80 55)", "stroke-dasharray": length + " " + total, "stroke-dashoffset": -offset }, graph);
    offset += length;
    node.append(el("small", t(key) + ": " + format(count) + "/" + format(model.classified)));
  }
  label(graph, 80, 59, format(model.classified));
  return node;
}
export function renderTissueVisuals(root, rows, t, format) {
  const model = tissueChartModel(rows);
  const gauge = reportDial({ label: t("sufficientShare"), value: model.sufficientShare, low: 0, high: 100, unit: "%", format,
    note: format(model.counts.sufficient) + "/" + format(model.classified) + " · " + t("notHealthScore") });
  if (gauge) gauge.dataset.tissueChart = "gauge";
  reportVisuals(root, [bars(model, t, format), radar(model, t, format), distribution(model, t, format), gauge]);
}

export function renderTissueOverviewCharts(barRoot, radarRoot, model, t, format) {
  for (const [root, figure] of [[barRoot, bars(model,t,format)], [radarRoot, radar(model,t,format)]]) {
    if (!figure) continue;
    // Existing scientific chart model; use separate markers for compact dashboard.
    figure.removeAttribute("data-tissue-chart");
    figure.querySelectorAll("figcaption, small, .tissue-chips").forEach(node => node.remove());
    root.replaceChildren(figure);
  }
}

export function reportVisuals(root, visuals) {
  const available = visuals.filter(Boolean);
  if (!available.length) return;
  const panel = document.createElement("div");
  panel.className = "lab-visuals tissue-visuals";
  panel.dataset.reportExclude = "true";
  panel.append(...available);
  root.append(panel);
}

export function figureCard(label) {
  const result = document.createElement("figure");
  result.className = "lab-visual tissue-visual";
  result.append(chartText("figcaption", label));
  return result;
}

export function reportDial({ label, value, unit, low, high, format, note, bands = [] }) {
  if (![value, low, high].every(Number.isFinite) || high <= low) return null;
  low = Math.min(low, value);
  high = Math.max(high, value);
  const fraction = Math.PI * (1 - (value - low) / (high - low));
  const result = figureCard(label);
  const graph = chartSvg("svg", { viewBox: "0 0 160 91", "aria-hidden": "true", class: "lab-gauge" }, result);
  chartSvg("path", { d: "M12 79a68 68 0 0 1 136 0", fill: "none", stroke: "currentColor", "stroke-width": 9, "stroke-linecap": "round", opacity: 0.26 }, graph);
  const colors = {"cool": "var(--ag-cyan)", "warm": "var(--ag-amber)", "green": "var(--ag-green)", "adequate": "var(--ag-green)", "low": "var(--ag-amber)", "high": "var(--ag-amber)"};
  let start = low;
  for (const band of bands) {
    const end = Math.min(high, band.upper ?? high);
    if (end > start) {
      const angle = x => Math.PI * (1 - (x - low) / (high - low));
      const a = angle(start), b = angle(end);
      drawArc(graph, 80, 79, 68, a, b, { fill: "none", stroke: band.color || colors[band.status] || "var(--ag-muted)", "stroke-width": 9 });
    }
    start = Math.max(start, end);
  }
  chartSvg("circle", { cx: 80 + 68 * Math.cos(fraction), cy: 79 - 68 * Math.sin(fraction), r: 6, fill: "currentColor" }, graph);
  const measured = chartText("strong", format(value) + (unit ? " " + unit : ""));
  measured.dir = "ltr";
  graph.after(measured);
  const range = chartText("small", format(low) + " – " + format(high));
  range.dir = "ltr";
  result.append(range);
  if (note) result.append(chartText("span", note));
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
    row.append(chartText("strong", name), chartText("span", format(value) + " " + unit));
    const graph = chartSvg("svg", { viewBox: "0 0 300 18", preserveAspectRatio: "none", "aria-hidden": "true" }, row);
    chartSvg("rect", { x: 0, y: 3, width: 300, height: 12, rx: 5, fill: "var(--ag-surface-soft)" }, graph);
    // Purple band represents the actual laboratory reference interval, not a universal target.
    chartSvg("rect", { x: min / scale * 300, y: 2, width: (max - min) / scale * 300, height: 14, rx: 4, fill: "var(--ag-chart-reference)" }, graph);
    // Keep the band visible behind the measured bar and preserve the original units.
    drawRectAndMarker(graph, { x: 0, y: 5, width: Math.max(0, value) / scale * 300, height: 8, rx: 3, fill: "var(--ag-green)" }, { cx: Math.max(0, value) / scale * 300, cy: 9, r: 3, fill: "var(--ag-green-active)" });
    const interval = chartText("small", format(min) + "–" + format(max) + " " + unit);
    interval.dir = "ltr";
    row.append(interval);
    result.append(row);
  }
  return result;
}

/* Each row has its own labelled scale. No inferred zero or tolerance. */
