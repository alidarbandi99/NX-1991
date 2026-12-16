import { waterSamples } from "./archive.js";

// Fresh JSON snapshots only. No storage capability crosses this boundary.
export function listDossierRecordsV1() {
  return waterSamples.read().filter(row =>
    typeof row.name === "string" && row.name.trim() &&
    typeof row.id === "string" && row.id.trim() && row.measurements && typeof row.measurements === "object" && !Array.isArray(row.measurements)
  ).map(snapshot => ({
    name: snapshot.name,
    date: snapshot.date || snapshot.samplingDate || "",
    snapshot,
  }));
}
