import { validDay, formatRecordedTimestamp } from "../civil_day.js";
export const climateMeasurementFields = Object.freeze([
  ["air_temp_c", "°C"], ["rh_percent", "%"], ["leaf_temp_c", "°C"],
  ["ppfd_umol_m2_s", "µmol/m²/s"], ["illuminance_lux", "lux"], ["co2_ppm", "ppm"],
  ["outside_temp_c", "°C"], ["outside_rh_percent", "%"], ["outside_radiation_w_m2", "W/m²"],
  ["outside_illuminance_lux", "lux"], ["outside_ppfd_umol_m2_s", "µmol/m²/s"], ["outside_co2_ppm", "ppm"],
  ["wind_m_s", "m/s"], ["rootzone_temp_c", "°C"], ["rootzone_vwc_percent", "%"],
  ["leaf_vpd_target_min_kpa", "kPa"], ["leaf_vpd_target_max_kpa", "kPa"],
]);

// Transfer only actual, validated manual observations; never invent future forcing or light intervals.
const observationFields = Object.freeze({
    indoor_temp_c: "air_temp_c",
    indoor_rh_percent: "rh_percent",
    outdoor_temp_c: "outside_temp_c",
    outdoor_rh_percent: "outside_rh_percent",
    leaf_temp_c: "leaf_temp_c",
    wind_m_s: "wind_m_s",
    outdoor_co2_ppm: "outside_co2_ppm",
});

export const sharedEngineeringFields = new Set([...Object.keys(observationFields), "leaf_air_offset_c"]);

export function manualEngineeringValues(reading) {
  if (!reading) return {};
  const values = Object.fromEntries(Object.entries(observationFields).flatMap(([target, source]) =>
    Number.isFinite(reading[source]) ? [[target, reading[source]]] : []));
  if (Number.isFinite(reading.leaf_temp_c) && Number.isFinite(reading.air_temp_c)) {
    values.leaf_air_offset_c = reading.leaf_temp_c - reading.air_temp_c;
  }
  return values;
}

export function manualReadingContext(reading) {
  if (!reading) return null;
  return { zone_id: reading.zone_id, station_id: reading.station_id ?? null,
    timestamp: reading.timestamp, crop: reading.crop ?? null, period: reading.period ?? null };
}

export function climateImportLabel(i18n, context) {
  if (!context) return "";
  const t = key => i18n.t("science." + key);
  return [t("climateImportedFrom"), context.zone_id, context.station_id, formatRecordedTimestamp(context.timestamp, i18n.getLocale())].filter(Boolean).join(" · ");
}

// A bundle is a set of independent results, never a merged scientific diagnosis.
export function collectClimateReports(reports) {
  const available=Object.fromEntries(Object.entries(reports).filter(([,report])=>report != null));
  if (!Object.keys(available).length) return null;
  return {schema_version:1,scope:"independent_session_reports",reports:available,automatic_actuator_commands:[]};
}

const seriesFields = climateMeasurementFields.map(([key])=>key).filter(key=>!key.startsWith("leaf_vpd_target_"));

// "manual-journal" identifies a logical manual series, never a hardware sensor.
export function journalClimateObservations(entries) {
  return {observations:entries.map(({reading})=>({
    timestamp:reading.timestamp,
    zone_id:reading.zone_id,
    sensor_id:reading.station_id || "manual-journal",
    ...Object.fromEntries(seriesFields.filter(key=>Number.isFinite(reading[key])).map(key=>[key,reading[key]])),
  }))};
}

export const legacyClimateDemoDraftSignature = Object.freeze({
  zone_id:"DEMO",air_temp_c:25,rh_percent:62,leaf_temp_c:24.7,
  ppfd_umol_m2_s:420,illuminance_lux:22680,indoor_light_spectrum:"sunlight",
  outside_temp_c:18.7,outside_rh_percent:48,outside_illuminance_lux:51840,outside_ppfd_umol_m2_s:960,
  outdoor_light_spectrum:"sunlight",co2_ppm:720,outside_co2_ppm:420,
  rootzone_temp_c:22.6,rootzone_vwc_percent:29,outside_radiation_w_m2:780,wind_m_s:.8,
});

export const lightPairs = Object.freeze([
  ["inside", "ppfd_umol_m2_s", "illuminance_lux", "indoor_light_spectrum"],
  ["outside", "outside_ppfd_umol_m2_s", "outside_illuminance_lux", "outdoor_light_spectrum"],
]);
export const reportFields = climateMeasurementFields.filter(([key]) => !key.startsWith("leaf_vpd_target_"));
export const physicsFields = [
  ["air_vpd_kpa", "kPa"], ["leaf_vpd_kpa", "kPa"], ["dewpoint_c", "°C"],
  ["saturation_vapor_pressure_kpa", "kPa"], ["actual_vapor_pressure_kpa", "kPa"],
  ["absolute_humidity_g_m3", "g/m³"], ["humidity_ratio_kg_kg_dry_air", "kg/kg", 5],
];

// Read-only integration boundary. Preserve the timestamp's local journal day.
export async function readClimateDayV1(api, {day, zone, station = ""}, unavailable) {
  if (!validDay(day) ||
      typeof zone !== "string" || !zone.trim() || zone.length > 80 ||
      typeof station !== "string" || station.length > 80) throw new TypeError(unavailable);
  const query = new globalThis.URLSearchParams({day, zone, station});
  const data = await api.getJson("/climate/journal?" + query, unavailable);
  if (data?.day !== day || !Array.isArray(data.entries) || data.entries.length > 5000 ||
      !data.entries.every(entry => {
        const r = entry?.reading;
        return typeof r?.timestamp === "string" && r.timestamp.startsWith(day + "T") &&
        Number.isFinite(Date.parse(r.timestamp)) && r.zone_id === zone.trim() &&
        (r.station_id ?? "") === station.trim() &&
        Number.isFinite(r.air_temp_c) && r.air_temp_c >= -40 && r.air_temp_c <= 70 &&
        Number.isFinite(r.rh_percent) && r.rh_percent >= 0 && r.rh_percent <= 100;
      }))
    throw new TypeError(unavailable);
  // Journal endpoints can return newest-first. Keep all measurements, including ties.
  return {...data,entries:[...data.entries].sort((a,b)=>Date.parse(a.reading.timestamp)-Date.parse(b.reading.timestamp))};
}

export function climateVpdStatusV1(leafVpd, target) {
  const hasTarget = Number.isFinite(leafVpd) && Array.isArray(target) && target.length === 2 &&
    Number.isFinite(target[0]) && Number.isFinite(target[1]) && target[0] <= target[1];
  return {hasTarget, below: hasTarget && leafVpd < target[0], above: hasTarget && leafVpd > target[1]};
}
