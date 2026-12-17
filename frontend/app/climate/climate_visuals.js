import { bindScientificViewport } from "../gestures.js";
import { recordedLocalMinute } from "../civil_day.js";
import { finiteStatistics, svgNode } from "../graphics.js";
import { figureCard, pairedValueBars, referenceBars, reportVisuals } from "../report_visuals.js";
import { createElement, createTextElement as reportElement } from "../dom.js";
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

/* Scatter, not interpolation: missing intervals must remain unknown. */
export function observationPlot(label, points, unit, format, { start = 0, end = 1440 } = {}) {
  const valid = points.filter(point => Number.isFinite(point.minute) && point.minute >= start && point.minute <= end && Number.isFinite(point.value));
  if (!valid.length || !(end > start)) return null;
  const figure = figureCard(label);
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
