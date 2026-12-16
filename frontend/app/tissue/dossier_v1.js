import { tissueDiagnoses } from "./archive.js";

// Fresh JSON snapshots only. No storage capability crosses this boundary.
export function listDossierRecordsV1() {
  return tissueDiagnoses.read().filter(row =>
    typeof row.name === "string" && row.name.trim() &&
    row.input && typeof row.input === "object" && !Array.isArray(row.input)
  ).map(snapshot => ({
    name: snapshot.name,
    date: snapshot.date || snapshot.samplingDate || "",
    snapshot,
  }));
}
