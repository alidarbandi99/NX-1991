import { recordArchive, storageGet, storageSet } from "../storage.js";

// Keep the historical key so existing dashboard readings remain available.
const latestReadingKey = "horticalc.dashboard.climate.v1";
export function readLatestClimateReading() {
  return storageGet(latestReadingKey, null);
}
export function saveLatestClimateReading(report) {
  if (report?.stored) return storageSet(latestReadingKey, report);
  return false;
}

// The two histories have independent keys and row contracts. Only local
// readings replace an earlier entry for the same station, zone and time.
function climateArchive(key, validate, sameEntry) {
  const records = recordArchive(key, validate);
  function list(onError) {
    try { return records.read(); }
    catch { onError(); return []; }
  }
  function save(entry) {
    try {
      const rows = records.read();
      const retained = sameEntry ? rows.filter(row => !sameEntry(row, entry)) : rows;
      records.write([entry, ...retained].slice(0, 30));
      return true;
    } catch { return false; }
  }
  return Object.freeze({ list, save });
}

export const localReports = climateArchive(
  "horticalc.climate.savedReports.v1",
  row => row.reading && typeof row.reading === "object",
  ({ reading: a }, { reading: b }) =>
    a.timestamp === b.timestamp && a.zone_id === b.zone_id && a.station_id === b.station_id,
);
export const cloudReports = climateArchive(
  "horticalc.climate.aiReports.v1",
  row => typeof row.saved_at === "string" && row.report,
);
