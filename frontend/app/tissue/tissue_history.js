import { bindScientificViewport } from "../gestures.js";
// Descriptive history of validated laboratory inputs; never infers nutrient targets or doses.
const ns = "http://www.w3.org/2000/svg";
const normalize = value => String(value ?? "").trim().toLowerCase();
export function validSamplingDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const time = Date.parse(value + "T00:00:00Z");
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value;
}
export function filterTissueHistory(entries, query) {
  const needle = normalize(query);
  return entries.filter(entry => entry && typeof entry.name === "string" && entry.input &&
    [entry.name, entry.labSampleId, entry.samplingDate, entry.samplingGroup, entry.input.reference_id, entry.input.cultivar].some(value => normalize(value).includes(needle)));
}
export function tissueHistoryComparison(entries, anchor, key) {
  const base = anchor?.input;
  const group = normalize(anchor?.samplingGroup);
  if (!base?.reference_id || !group || base.sample_matches_reference !== true || base.possible_spray_contamination !== false) return [];
  return entries.filter(entry => {
    const input = entry?.input;
    return input && input.reference_id === base.reference_id && normalize(input.cultivar) === normalize(base.cultivar)
      && normalize(entry.samplingGroup) === group && input.sample_matches_reference === true && input.possible_spray_contamination === false
      && validSamplingDate(entry.samplingDate) && Number.isFinite(input.composition?.[key]) && input.composition[key] >= 0;
  }).map(entry => ({ name: entry.name, date: entry.samplingDate, value: entry.input.composition[key] }))
    .sort((a, b) => a.date.localeCompare(b.date));
}
function makeTable(root, headers, rows) {
  const table = document.createElement("table");
  const head = table.createTHead().insertRow();
  for (const header of headers) {
    const cell = document.createElement("th");
    cell.scope = "col";
    cell.textContent = header;
    head.append(cell);
  }
  const body = table.createTBody();
  for (const values of rows) {
    const row = body.insertRow();
    for (const [index,value] of values.entries()) {
      const cell=row.insertCell();cell.textContent=value || "—";cell.dataset.columnLabel=headers[index];
    }
  }
  root.append(table);
}
function svg(tag, attrs, parent) {
  const node = document.createElementNS(ns, tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  parent.append(node);
  return node;
}
export function renderTissueHistory(historyRoot, trendRoot, rows, series, key, unit, t, format, refLabel) {
  historyRoot.replaceChildren();
  trendRoot.replaceChildren();
  if(rows.length) makeTable(historyRoot, [t("historySample"), t("labSampleId"), t("sampleDate"), t("sampleGroup"), t("reference"), t("cultivar")],
    rows.map(entry => [entry.name, entry.labSampleId, entry.samplingDate, entry.samplingGroup, refLabel(entry.input.reference_id), entry.input.cultivar]));
  else { const empty=document.createElement("p");empty.className="tm-history-empty";empty.textContent=t("historyEmpty");historyRoot.append(empty); }
  if (!series.length) { trendRoot.textContent = t("historyEmpty"); return; }
  makeTable(trendRoot, [t("historySample"), t("sampleDate"), key + " (" + unit + ")"],
    series.map(point => [point.name, point.date, format(point.value)]));
  const graph = svg("svg", { viewBox: "0 0 360 180", width: "100%", role: "img", "aria-label": key + " (" + unit + ")" }, trendRoot);
  bindScientificViewport(graph, "0 0 360 180");
  const first = Date.parse(series[0].date), last = Date.parse(series[series.length - 1].date);
  const maximum = Math.max(...series.map(point => point.value), 0);
  const x = date => first === last ? 190 : 50 + 280 * (Date.parse(date) - first) / (last - first);
  const y = value => maximum === 0 ? 140 : 140 - 112 * value / maximum;
  svg("path", { d: "M50 20 V140 H330", fill: "none", stroke: "currentColor" }, graph);
  for (const [label, px, py, anchor] of [[format(0), 43, 144, "end"], [format(maximum), 43, 30, "end"], [series[0].date, 50, 165, "start"], [series[series.length - 1].date, 330, 165, "end"]]) {
    const node = svg("text", { x: px, y: py, "text-anchor": anchor, "font-size": 10, fill: "currentColor" }, graph);
    node.textContent = label;
  }
  // Lines connect distinct recorded dates only; the table contains the actual observations.
  const color = ({ N: "var(--ag-green)", P: "var(--ag-violet)", K: "var(--ag-blue)", Ca: "var(--ag-amber)", Mg: "var(--ag-cyan)", Fe: "var(--ag-danger)" })[key] || "var(--ag-green)";
  if (series.length > 1 && new Set(series.map(point => point.date)).size === series.length) {
    svg("polyline", { points: series.map(point => x(point.date) + "," + y(point.value)).join(" "), fill: "none", stroke: color, "stroke-width": 2, "data-tissue-trend": key }, graph);
    const note = document.createElement("small"); note.textContent = t("observedTrend"); trendRoot.append(note);
  }
  for (const point of series) {
    const node = svg("circle", { cx: x(point.date), cy: y(point.value), r: 4, fill: color }, graph);
    svg("title", {}, node).textContent = point.name + " | " + point.date + " | " + format(point.value) + " " + unit;
  }
}

// Multi-element trends are normalized by the same matched reference midpoints used in the diagnostic dashboard.
const trendColors = { N: "var(--ag-green)", P: "var(--ag-violet)", K: "var(--ag-blue)", Ca: "var(--ag-amber)", Mg: "var(--ag-cyan)", Fe: "var(--ag-danger)" };
export function tissueMultiTrend(entries, anchor, reference) {
  if (!reference || reference.id !== anchor?.input?.reference_id) return [];
  return Object.keys(trendColors).flatMap(key => {
    const low = reference.rules?.[key]?.[1], high = reference.rules?.[key]?.[2];
    if (!Number.isFinite(low) || !Number.isFinite(high) || low < 0 || high <= low) return [];
    const midpoint = low + (high - low) / 2;
    const points = tissueHistoryComparison(entries, anchor, key)
      .map(point => ({ ...point, value: point.value / midpoint * 100 }))
      .filter(point => Number.isFinite(point.value));
    return points.length ? [{ key, color: trendColors[key], points }] : [];
  });
}
export function renderTissueMultiTrend(root, entries, anchor, reference, t, format) {
  root.replaceChildren();
  const series = tissueMultiTrend(entries, anchor, reference);
  if (!series.length) return;
  const title = document.createElement("h4"); title.textContent = t("referencePercent"); root.append(title);
  const graph = svg("svg", { viewBox: "0 0 360 200", width: "100%", role: "img", "aria-label": t("referencePercent") }, root);
  bindScientificViewport(graph, "0 0 360 200");
  const points = series.flatMap(item => item.points);
  const dates = [...new Set(points.map(point => point.date))].sort();
  const first = Date.parse(dates[0]), last = Date.parse(dates.at(-1));
  const maximum = Math.max(100, ...points.map(point => point.value));
  const x = date => first === last ? 190 : 50 + 280 * (Date.parse(date) - first) / (last - first);
  const y = value => 155 - 125 * value / maximum;
  svg("path", { d: "M50 20 V155 H330", fill: "none", stroke: "currentColor" }, graph);
  for (const value of [...new Set([0, 100, maximum])]) {
    svg("line", { x1: 50, x2: 330, y1: y(value), y2: y(value), stroke: "currentColor", opacity: .25, "stroke-dasharray": "3 3" }, graph);
    svg("text", { x: 43, y: y(value) + 3, "text-anchor": "end", "font-size": 10, fill: "currentColor" }, graph).textContent = format(value) + "%";
  }
  for (const date of first === last ? [dates[0]] : [dates[0], dates.at(-1)]) {
    svg("text", { x: x(date), y: 180, "text-anchor": first === last ? "middle" : date === dates[0] ? "start" : "end", "font-size": 10, fill: "currentColor" }, graph).textContent = date;
  }
  const legend = document.createElement("div"); legend.className = "tissue-chips"; root.append(legend);
  for (const item of series) {
    // Do not join across missing measurements or ambiguous duplicate sampling dates.
    const byDate = new Map();
    for (const point of item.points) byDate.set(point.date, [...(byDate.get(point.date) || []), point]);
    let segment = [];
    function flush() {
      if (segment.length > 1) svg("polyline", { points: segment.map(p => x(p.date) + "," + y(p.value)).join(" "), fill: "none", stroke: item.color, "stroke-width": 2, "data-tissue-trend": item.key }, graph);
      segment = [];
    }
    for (const date of dates) {
      const observed = byDate.get(date) || [];
      if (observed.length === 1) segment.push(observed[0]); else flush();
    }
    flush();
    for (const point of item.points) {
      const dot = svg("circle", { cx: x(point.date), cy: y(point.value), r: 3, fill: item.color }, graph);
      svg("title", {}, dot).textContent = point.name + " | " + item.key + " | " + format(point.value) + "%";
    }
    const chip = document.createElement("span"); chip.textContent = item.key; chip.dataset.element = item.key; legend.append(chip);
  }
  const note = document.createElement("p"); note.textContent = t("referencePercentNote") + " " + t("observedTrend"); root.append(note);
}
