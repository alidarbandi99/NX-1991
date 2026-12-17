import { readStoredJson, writeStoredJson, storageGet, storageSet } from "../storage.js";

// The previous key was exclusively written by Climate. Preserve existing
// installations without writing new records under the retired namespace.
const latestReadingKey = "horticalc.climate.latestReading.v1";
const legacyLatestReadingKey = "horticalc.dashboard.climate.v1";
export function readLatestClimateReading() {
  const reading = storageGet(latestReadingKey, null);
  if (reading !== null) return reading;
  const legacy = storageGet(legacyLatestReadingKey, null);
  if (legacy !== null) storageSet(latestReadingKey, legacy);
  return legacy;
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

// Module owners supply the existing versioned key and any stricter row contract.
// A failed read must never turn into permission to overwrite the original archive.
function recordArchive(key, valid = () => true) {
  function validate(rows) {
    if (!Array.isArray(rows) || !rows.every(row =>
      row && typeof row === "object" && !Array.isArray(row) && valid(row))) {
      throw new Error("Invalid archive: " + key);
    }
    return rows;
  }
  function read() {
    return validate(readStoredJson(key, []));
  }
  function write(rows) {
    read();
    writeStoredJson(key, validate(rows));
  }
  function tryWrite(rows) {
    try { write(rows); return true; } catch { return false; }
  }
  return Object.freeze({ read, write, tryWrite });
}
