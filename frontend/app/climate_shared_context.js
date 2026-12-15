// Transfer only actual, validated manual observations; never invent future forcing or light intervals.
export function manualEngineeringValues(reading) {
  if (!reading) return {};
  const mapping = {
    indoor_temp_c: "air_temp_c",
    indoor_rh_percent: "rh_percent",
    outdoor_temp_c: "outside_temp_c",
    outdoor_rh_percent: "outside_rh_percent",
    leaf_temp_c: "leaf_temp_c",
    wind_m_s: "wind_m_s",
    outdoor_co2_ppm: "outside_co2_ppm",
  };
  return Object.fromEntries(Object.entries(mapping).flatMap(([target, source]) =>
    Number.isFinite(reading[source]) ? [[target, reading[source]]] : []));
}

export function manualReadingContext(reading) {
  if (!reading) return null;
  return { zone_id: reading.zone_id, station_id: reading.station_id ?? null,
    timestamp: reading.timestamp, crop: reading.crop ?? null, period: reading.period ?? null };
}

export function climateImportLabel(i18n, context) {
  if (!context) return "";
  const t = key => i18n.t("science." + key);
  return [t("climateImportedFrom"), context.zone_id, context.station_id, context.timestamp].filter(Boolean).join(" · ");
}

// A bundle is a set of independent results, never a merged scientific diagnosis.
export function collectClimateReports(reports) {
  const available=Object.fromEntries(Object.entries(reports).filter(([,report])=>report != null));
  if (!Object.keys(available).length) return null;
  return {schema_version:1,scope:"independent_session_reports",reports:available,automatic_actuator_commands:[]};
}

export const sharedEngineeringFields = new Set(["indoor_temp_c","indoor_rh_percent","outdoor_temp_c","outdoor_rh_percent","leaf_temp_c","wind_m_s","outdoor_co2_ppm"]);
