import { finiteStatistics } from "../graphics.js";
import { observationPlot, pairedValueBars, referenceBars, reportVisuals } from "../report_visuals.js";

export function climateJournalPoints(entries, key, section = "reading") {
  return entries.flatMap(entry => {
    const timestamp = entry?.reading?.timestamp;
    if (typeof timestamp !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(timestamp) || !Number.isFinite(Date.parse(timestamp))) return [];
    const [hour, minute] = timestamp.slice(11,16).split(":").map(Number);
    const value = key === "ppfd_umol_m2_s" && section === "reading" ? entry.light_snapshot?.inside?.ppfd_umol_m2_s ?? entry.reading?.[key]
      : key === "climateOutsidePpfd" ? entry.light_snapshot?.outside?.ppfd_umol_m2_s : entry[section]?.[key];
    return hour >= 0 && hour < 24 && minute >= 0 && minute < 60 && Number.isFinite(value) ? [{ minute: hour * 60 + minute, value }] : [];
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
    if(figure){figure.dataset.climateHistoryMetric=key;const text=document.createElement("small");text.textContent=t("sampleMean")+": "+format(stats.mean)+" "+unit;figure.append(text);}
    return figure;
  });
  const note=document.createElement("p");note.textContent=t("sampleMeanNote");root.append(note);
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
