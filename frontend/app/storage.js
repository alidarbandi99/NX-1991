// Resolve the backend once for multi-step migrations and locked writes.
export function storageBackend(storage = globalThis.localStorage) {
  return storage;
}

// Strict reads distinguish absent data from malformed or inaccessible data.
// Settings and drafts retain their existing best-effort API below.
export function readStoredJson(key, fallback, storage = storageBackend()) {
  const raw = storage.getItem(key);
  return raw == null ? fallback : JSON.parse(raw);
}

export function writeStoredJson(key, value, storage = storageBackend()) {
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
