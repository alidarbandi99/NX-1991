import { atlasSoilHistory, readSoilSamples } from "./soil_lab_samples.js";

export { SOIL_SAMPLE_CHANGE } from "./soil_lab_samples.js";

// Read-only field history. Never expose the archive writer to Atlas.
export function readAtlasSoilHistoryV1(records, selected) {
  if (!selected) return [];
  const valid = record => typeof record?.id === "string" && record.id.trim() &&
    typeof record.field?.name === "string" && Array.isArray(record.field.box);
  if (!Array.isArray(records) || !valid(selected) || !records.every(valid))
    throw new TypeError("invalidField");
  return atlasSoilHistory(readSoilSamples(), records, selected);
}
