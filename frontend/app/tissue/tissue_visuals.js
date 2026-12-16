import { bindScientificViewport } from "../gestures.js";
// Descriptive visualizations of the scientific diagnostic response, not a crop-health or dose model.
import { reportDial, reportVisuals } from "../report_visuals.js";

const ns = "http://www.w3.org/2000/svg";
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
function svg(tag, attrs, parent) {
  const node = document.createElementNS(ns, tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  parent.append(node);
  return node;
}
function figure(label, kind) {
  const node = el("figure");
  node.className = "lab-visual tissue-chart";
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
  svg("text", { x, y, "text-anchor": anchor, "font-size": 10, fill: "currentColor" }, graph).textContent = value;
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
