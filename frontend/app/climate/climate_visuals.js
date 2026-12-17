import { recordedLocalMinute } from "../civil_day.js";
import { finiteStatistics } from "../graphics.js";
import { bindScientificViewport } from "../gestures.js";
import { svgNode } from "../graphics.js";
import { createElement } from "../dom.js";
export function climateJournalPoints(entries, key, section = "reading") {
  return entries.flatMap(entry => {
    const minute = recordedLocalMinute(entry?.reading?.timestamp);
    if (minute === null) return [];
    const value = key === "ppfd_umol_m2_s" && section === "reading" ? entry.light_snapshot?.inside?.ppfd_umol_m2_s ?? entry.reading?.[key]
      : key === "climateOutsidePpfd" ? entry.light_snapshot?.outside?.ppfd_umol_m2_s : entry[section]?.[key];
    return Number.isFinite(value) ? [{ minute, value }] : [];
  });
}
export function sampleStatistics(points) {
  return finiteStatistics(points.map(point => point.value));
}
export function renderClimateHistoryVisuals(root, entries, t, format) {
  const specs = [
    ["air_temp_c","°C"],["rh_percent","%"],["leaf_temp_c","°C"],["co2_ppm","ppm"],
    ["ppfd_umol_m2_s","µmol/m²/s"],["illuminance_lux","lux"],["outside_temp_c","°C"],
    ["outside_rh_percent","%"],["outside_illuminance_lux","lux"],["climateOutsidePpfd","µmol/m²/s"],
    ["outside_radiation_w_m2","W/m²"],["outside_co2_ppm","ppm"],["wind_m_s","m/s"],
    ["rootzone_temp_c","°C"],["rootzone_vwc_percent","%"],
    ["air_vpd_kpa","kPa","physics"],["leaf_vpd_kpa","kPa","physics"],["dewpoint_c","°C","physics"],
  ];
  const plots = specs.map(([key,unit,section])=>{
    const points=climateJournalPoints(entries,key,section);
    const stats=sampleStatistics(points);
    const figure=observationPlot(t(key),points,unit,format);
    if(figure){figure.dataset.climateHistoryMetric=key;const text=createElement("small");text.textContent=t("sampleMean")+": "+format(stats.mean)+" "+unit;figure.append(text);}
    return figure;
  });
  const note=createElement("p");note.textContent=t("sampleMeanNote");root.append(note);
  reportVisuals(root,plots);
}
export function renderClimateReferenceVisuals(root, data, t, format) {
  const rows = (data.expert?.diagnoses || []).map(row=>({name:t(row.metric),value:row.value,unit:row.unit,min:row.min,max:row.max}));
  reportVisuals(root,[referenceBars(t("expertTitle"),rows,format)]);
}
export function renderLightVisuals(root, result, t, format) {
  const rows = [{name:t("lightDli"),values:[result.target_dli,result.dli_mol_m2_day]}];
  // Each PPFD point represents the measured/declared interval, not an instantaneous sensor reading.
  const intervals = (result.intervals || []).flatMap(row => [row.start_minute,row.end_minute].map(minute=>({minute,value:row.canopy_ppfd})));
  reportVisuals(root,[
    pairedValueBars(t("lightPlanner"), rows, [t("lightTarget"),t("lightDli")],format,"mol/m²/day"),
    observationPlot(t("lightIntervalChart"),intervals,"µmol/m²/s",format)
  ]);
}

/* Visualization only: interpolate the RH crossing of an engine-supplied VPD
 * threshold. No new physical model or extrapolated measurements are used. */
export function vpdContourBoundary(row, humidities, threshold) {
  const values = row.cells.map(cell => cell.vpd_kpa);
  if (threshold >= values[0]) return humidities[0];
  if (threshold <= values.at(-1)) return humidities.at(-1);
  const index = values.findIndex(value => value <= threshold);
  const fraction = (values[index - 1] - threshold) / (values[index - 1] - values[index]);
  return humidities[index - 1] + fraction * (humidities[index] - humidities[index - 1]);
}

export function vpdContourRuns(rows, humidities) {
  const runs = [];
  if (humidities.length < 2 || humidities[0] !== 0 || humidities.at(-1) !== 100) return runs;
  let run = [];
  for (const row of rows) {
    const valid = row.cells.length === humidities.length && row.cells.every(cell => Number.isFinite(cell.vpd_kpa));
    if (valid) run.push(row);
    else {
      if (run.length > 1) runs.push(run);
      run = [];
    }
  }
  if (run.length > 1) runs.push(run);
  return runs;
}

// Climate-owned report visual rendering.
export { svgNode, finiteStatistics } from "./graphics.js";

function reportElement(tag, text, cls) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (cls) node.className = cls;
  return node;
}

function reportVisuals(root, visuals) {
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

function reportDial({ label, value, unit, low, high, format, note, bands = [] }) {
  if (![value, low, high].every(Number.isFinite) || high <= low) return null;
  low = Math.min(low, value);
  high = Math.max(high, value);
  const fraction = Math.PI * (1 - (value - low) / (high - low));
  const result = card(label);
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

function reportDonut(label, series, format, ringColors = []) {
  if (!series.every(([, value]) => Number.isFinite(value) && value >= 0)) return null;
  const total = series.reduce((sum, [, value]) => sum + value, 0);
  if (total <= 0) return null;
  const result = card(label);
  const graph = svgNode("svg", { viewBox: "0 0 100 100", "aria-hidden": "true", class: "lab-ring" }, result);
  const circumference = 2 * Math.PI * 37;
  let offset = 0;
  series.forEach(([name, value], index) => {
    const length = value / total * circumference;
    svgNode("circle", { cx: 50, cy: 50, r: 37, fill: "none", stroke: ringColors[index] ?? "var(--ag-muted)", "stroke-width": 17,
      transform: "rotate(-90 50 50)", "stroke-dasharray": length + " " + circumference, "stroke-dashoffset": -offset }, graph);
    offset += length;
    result.append(reportElement("small", name + " · " + format(value) + "%"));
  });
  return result;
}

function referenceBars(label, rows, format) {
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
function pairedValueBars(label, rows, seriesLabels, format, unit, { sharedScale = false } = {}) {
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
function observationPlot(label, points, unit, format, { start = 0, end = 1440 } = {}) {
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
    svgNode("text", { x: 41, y: y(value) + 3, "text-anchor": "end", "font-size":"var(--ag-type-size-9px)", fill: "currentColor" }, graph).textContent = format(value);
  }
  for (const minute of [start, (start + end) / 2, end]) {
    const time = String(Math.floor(minute / 60)).padStart(2, "0") + ":" + String(Math.floor(minute % 60)).padStart(2, "0");
    svgNode("text", { x: x(minute), y: 125, "text-anchor": minute === start ? "start" : minute === end ? "end" : "middle", "font-size":"var(--ag-type-size-9px)", fill: "currentColor" }, graph).textContent = time;
  }
  for (const point of valid) {
    const mark = svgNode("circle", { cx: x(point.minute), cy: y(point.value), r: 3.5, fill: "var(--ag-cyan)" }, graph);
    svgNode("title", {}, mark).textContent = format(point.value) + " " + unit;
  }
  svgNode("text", { x: 175, y: 139, "text-anchor": "middle", "font-size":"var(--ag-type-size-9px)", fill: "currentColor" }, graph).textContent = unit;
  figure.append(reportElement("small", "n = " + valid.length + " · " + format(min) + "–" + format(max) + " " + unit));
  return figure;
}
