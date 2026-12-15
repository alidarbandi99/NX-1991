// Stored evidence fingerprints must retain the original lowercase SHA-256 hex format.
export function isStoredFingerprint(value) {
  return typeof value === "string" && /^[a-f0-9]{64}$/.test(value);
}

// Strict reads distinguish absent data from malformed or inaccessible data.
// Settings and drafts retain their existing best-effort API below.
export function readStoredJson(key, fallback, storage = globalThis.localStorage) {
  const raw = storage.getItem(key);
  return raw == null ? fallback : JSON.parse(raw);
}

export function writeStoredJson(key, value, storage = globalThis.localStorage) {
  storage.setItem(key, JSON.stringify(value));
}

export function storageGet(key, fallback, storage) {
  try {
    return readStoredJson(key, fallback, storage);
  } catch {
    return fallback;
  }
}

export function storageSet(key, value, storage) {
  try {
    writeStoredJson(key, value, storage);
    return true;
  } catch {
    return false;
  }
}

// Module owners supply the existing versioned key and any stricter row contract.
// A failed read must never turn into permission to overwrite the original archive.
export function recordArchive(key, valid = () => true) {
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
