import { createTextElement as chartText } from "../dom.js";
import { svgNode as chartSvg, drawArc } from "../graphics.js";
import { bindScientificViewport } from "../gestures.js";
import { svgNode as svg } from "../graphics.js";
import { createTextElement as element } from "../dom.js";

const ringColors = ["var(--ag-chart-soil-sand)", "var(--ag-chart-soil-silt)", "var(--ag-chart-soil-clay)"];
const soilBandColors = Object.freeze({
  "adequate": "var(--ag-green)",
  "slightly_alkaline": "var(--ag-green-active)",
  "non_saline": "var(--ag-green)",
  "slight_salinity": "var(--ag-chart-soil-slight-salinity)",
  "moderate_salinity": "var(--ag-amber)",
  "strong_salinity": "var(--ag-danger)",
  "extreme_salinity": "var(--ag-danger-strong)",
  "acidic": "var(--ag-amber)",
  "alkaline": "var(--ag-amber)",
  "low": "var(--ag-amber)",
  "high": "var(--ag-amber)"
});

function figure(label) {
  const card = document.createElement("figure");
  card.className = "lab-visual soil-visual";
  card.append(element("figcaption", label));
  return card;
}
function triangle(rows, texture, format, t, fa) {
  if (!texture) return null;
  const values = ["sand", "silt", "clay"].map(key => rows.find(row => row.key === key)?.value);
  if (!values.every(Number.isFinite)) return null;
  const sum = values.reduce((a, b) => a + b, 0);
  if (sum <= 0 || Math.abs(sum - 100) > 1) return null;
  const card = figure(t("soilTriangle"));
  const graph = svg("svg", { viewBox: "0 0 240 190", role: "img", "aria-label": t("soilTriangle") }, card);
  bindScientificViewport(graph, "0 0 240 190");
  const corners = [[20, 162], [220, 162], [120, 12]];
  svg("polygon", { points: corners.map(pair => pair.join(",")).join(" "), fill: "color-mix(in srgb, var(--ag-amber) 12%, var(--ag-surface))", stroke: "var(--ag-amber)", "stroke-width": 2 }, graph);
  function point(a, b, c) { return [a * 20 + b * 220 + c * 120, a * 162 + b * 162 + c * 12]; }
  for (const f of [0.2, 0.4, 0.6, 0.8]) {
    const pairs = [[point(f, 1-f, 0), point(f, 0, 1-f)], [point(1-f, f, 0), point(0, f, 1-f)], [point(1-f, 0, f), point(0, 1-f, f)]];
    for (const [start, end] of pairs) svg("line", { x1: start[0], y1: start[1], x2: end[0], y2: end[1], stroke: "var(--ag-border)", "stroke-width": 0.8 }, graph);
  }
  const position = point(...values.map(v => v / sum));
  svg("circle", { cx: position[0], cy: position[1], r: 5, fill: "var(--ag-green)", stroke: "white", "stroke-width": 2 }, graph);
  for (const [i, key] of ["sand", "silt", "clay"].entries()) {
    const row = rows.find(item => item.key === key);
    const caption = svg("text", { x: corners[i][0], y: i === 2 ? 10 : 179, "text-anchor": "middle", "font-size":"var(--ag-type-size-10px)", fill: "currentColor" }, graph);
    caption.textContent = key;
    card.append(element("small", (fa ? row.name_fa : key) + " " + format(values[i]) + "%"));
  }
  card.append(element("strong", t(texture)));
  return card;
}

function attentionRank(row) {
  if (row.toxicity_risk || row.status === "metal_above") return 0;
  if (["extreme_salinity", "strong_salinity", "moderate_salinity", "very_low", "very_high"].includes(row.status)) return 1;
  if (["low", "high", "acidic", "alkaline", "slight_salinity", "borderline"].includes(row.status)) return 2;
  if (row.status === "unknown") return 3;
  return 4;
}
export function orderedSoilRows(rows) {
  return [...rows].sort((a, b) => attentionRank(a) - attentionRank(b));
}

function nutrientSummary(rows, t) {
  const keys = new Set(["N", "N_total", "P", "K", "Ca", "Mg", "S", "Fe", "Zn", "Mn", "Cu", "B", "Mo"]);
  const eligible = rows.filter(row => keys.has(row.key) && row.bands?.length && row.method !== "unknown" &&
    ["low", "very_low", "adequate", "high", "very_high"].includes(row.status) &&
    row.bands.some(b => b.status === "adequate"));
  if (!eligible.length) return null;
  const adequate = eligible.filter(row => row.status === "adequate" && !row.toxicity_risk).length;
  return reportDial({ label: t("soilAdequateShare"), value: adequate / eligible.length * 100, unit: "%", low: 0, high: 100,
    format: value => String(Math.round(value * 10) / 10), note: adequate + "/" + eligible.length + " — " + t("soilAdequateLimit") });
}

function cards(rows, t, format, name, fa) {
  const keys = ["N", "P", "K", "Ca", "Mg", "S", "EC", "pH", "OM"];
  return keys.map(key => {
    const row = rows.find(item => item.key === key);
    if (!row) return null;
    const card = figure(name(key));
    card.append(element("strong", format(row.value) + " " + row.unit), element("small", fa ? row.status_fa : t("rating_" + row.status)));
    card.dataset.rating = row.status;
    return card;
  });
}
function depthDiagram(physical, t, format) {
  const depth = physical?.sample_depth_cm;
  const rootDepth = physical?.measured_root_depth_cm;
  if (!depth && !Number.isFinite(rootDepth)) return null;
  const end = Math.max(depth?.[1] || 0, rootDepth || 0);
  if (!(end > 0)) return null;
  const card = figure(t("soilDepthProfile"));
  const graph = svg("svg", { viewBox: "0 0 220 165", role: "img", "aria-label": t("soilDepthProfile") }, card);
  bindScientificViewport(graph, "0 0 220 165");
  const y = cm => 12 + 125 * cm / end;
  svg("rect", { x: 52, y: 12, width: 120, height: 125, fill: "color-mix(in srgb, var(--ag-amber) 8%, var(--ag-surface))", stroke: "var(--ag-amber)" }, graph);
  if (depth) svg("rect", { x: 52, y: y(depth[0]), width: 120, height: y(depth[1]) - y(depth[0]), fill: "color-mix(in srgb, var(--ag-amber) 35%, var(--ag-surface))", stroke: "var(--ag-amber)" }, graph);
  if (Number.isFinite(rootDepth)) {
    svg("line", { x1: 110, y1: 12, x2: 110, y2: y(rootDepth), stroke: "var(--ag-green)", "stroke-width": 4 }, graph);
    svg("circle", { cx: 110, cy: y(rootDepth), r: 4, fill: "var(--ag-green)" }, graph);
  }
  for (const cm of [...new Set([0, ...(depth || []), ...(Number.isFinite(rootDepth) ? [rootDepth] : [])])]) {
    const tick = svg("text", { x: 48, y: y(cm) + 4, "text-anchor": "end", "font-size":"var(--ag-type-size-10px)", fill: "currentColor" }, graph);
    tick.textContent = format(cm);
  }
  card.append(element("small", t("soilDepthLegend")));
  if (depth) card.append(element("small", t("depth") + ": " + depth.map(format).join("–") + " cm"));
  if (Number.isFinite(rootDepth)) card.append(element("small", t("soilRootDepth") + ": " + format(rootDepth) + " cm"));
  return card;
}

export function renderSoilAssessment(root, report, t, format, name, section = "all") {
  const fertility = report.fertility_screen;
  if (fertility && section !== "physical") {
    root.append(element("h3", t("soilFertilityScreen")));
    root.append(element("p", t("soilFertilityLimit")));
    root.append(element("p", t("soilFertilityCoverage") + ": " + format(fertility.coverage_percent) + "%"));
    const score = Number.isFinite(fertility.score_percent) ? format(fertility.score_percent) + "%" : t("soilFertilityUnavailable");
    root.append(element("p", t("soilFertilityScreen") + ": " + score));
    if (fertility.hazard) root.append(element("p", t("soilFertilityHazard")));
    for (const item of fertility.indicators) {
      root.append(element("p", name(item.key) + ": " + (item.status ? t("rating_" + item.status) : "—")));
    }
    const gauge = reportDial({ label: t("soilFertilityScreen"), value: fertility.score_percent, unit: "%", low: 0, high: 100, format, note: t("soilFertilityLimit") });
    if (gauge) reportVisuals(root, [gauge]);
  }
  const physical = report.physical_screen;
  if (physical && section !== "fertility") {
    root.append(element("h3", t("soilPhysicalScreen")));
    root.append(element("p", t("soilCompaction_" + physical.compaction)));
    root.append(element("p", t("soilPhysicalLimit")));
    if (Number.isFinite(physical.root_overlap_cm)) root.append(element("p", t("soilRootOverlap") + ": " + format(physical.root_overlap_cm) + " cm"));
    const chart = depthDiagram(physical, t, format);
    if (chart) reportVisuals(root, [chart]);
  }
}

export function renderSoilVisuals(root, report, { t, fa, displayNumber, name }) {
  const rows = report.laboratory_report.rows;
  const texture = ["sand", "silt", "clay"].map(key => {
    const row = rows.find(item => item.key === key);
    return [fa ? row?.name_fa : name(key), row?.value];
  });
  const gauges = ["pH", "EC"].map(key => {
    const row = rows.find(item => item.key === key);
    if (!row) return null;
    return reportDial({ label: key === "EC" && row.method === "saturated_paste_extract_25c" ? "ECe" : key,
      value: row.value, unit: key === "pH" ? "" : row.unit, low: 0, high: key === "pH" ? 14 : 16,
      format: displayNumber, note: fa ? row.status_fa : t("rating_" + row.status), bands: (row.bands ?? []).map(band => ({ ...band, color: soilBandColors[band.status] })) });
  });
  reportVisuals(root, [...gauges, nutrientSummary(rows, t), report.derived_metrics.texture_usda && reportDonut(t("texture"), texture, displayNumber, ringColors),
    triangle(rows, report.derived_metrics.texture_usda, displayNumber, t, fa), ...cards(rows, t, displayNumber, name, fa)]);
}

export function renderSoilTexture(root, report, {t, fa, displayNumber, name}) {
  const rows = report.laboratory_report.rows;
  const texture = report.derived_metrics.texture_usda || report.laboratory_report.texture_code;
  if (!texture) return;
  const values = ["sand","silt","clay"].map(key => {const row=rows.find(r=>r.key===key);return [fa?row?.name_fa:name(key),row?.value];});
  reportVisuals(root,[reportDonut(t("texture"),values,displayNumber,ringColors),triangle(rows,texture,displayNumber,t,fa)]);
  if (report.laboratory_report.texture_assumed) root.append(element("p", t("royanAssumption")));
}

function reportDonut(label, series, format, ringColors = []) {
  if (!series.every(([, value]) => Number.isFinite(value) && value >= 0)) return null;
  const total = series.reduce((sum, [, value]) => sum + value, 0);
  if (total <= 0) return null;
  const result = figureCard(label);
  const graph = svg("svg", { viewBox: "0 0 100 100", "aria-hidden": "true", class: "lab-ring" }, result);
  const circumference = 2 * Math.PI * 37;
  let offset = 0;
  series.forEach(([name, value], index) => {
    const length = value / total * circumference;
    svg("circle", { cx: 50, cy: 50, r: 37, fill: "none", stroke: ringColors[index] ?? "var(--ag-muted)", "stroke-width": 17,
      transform: "rotate(-90 50 50)", "stroke-dasharray": length + " " + circumference, "stroke-dashoffset": -offset }, graph);
    offset += length;
    result.append(element("small", name + " · " + format(value) + "%"));
  });
  return result;
}

export function reportVisuals(root, visuals) {
  const available = visuals.filter(Boolean);
  if (!available.length) return;
  const panel = document.createElement("div");
  panel.className = "lab-visuals soil-visuals";
  panel.dataset.reportExclude = "true";
  panel.append(...available);
  root.append(panel);
}

export function figureCard(label) {
  const result = document.createElement("figure");
  result.className = "lab-visual soil-visual";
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
