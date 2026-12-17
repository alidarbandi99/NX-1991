import { readStoredJson, writeStoredJson } from "../storage.js";

export const tissueProfiles = recordArchive("horticalc.tissue.profiles.v1");
export const tissueDiagnoses = recordArchive("horticalc.tissue.diagnoses.v1");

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
