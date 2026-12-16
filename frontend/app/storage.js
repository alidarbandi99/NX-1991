// Resolve the backend once for multi-step migrations and locked writes.
export function storageBackend(storage = globalThis.localStorage) {
  return storage;
}

// Stored evidence fingerprints must retain the original lowercase SHA-256 hex format.
export function isStoredFingerprint(value) {
  return typeof value === "string" && /^[a-f0-9]{64}$/.test(value);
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

export function backupAndReplace(key, value, storage, backupKey) {
  const original = storage.getItem(key);
  const next = JSON.stringify(value);
  if (original === next) return;
  if (original !== null && storage.getItem(backupKey) === null) storage.setItem(backupKey, original);
  storage.setItem(key, next);
}

export function archiveRaw(key, raw, storage) {
  if (raw === null) return;
  let candidate = key;
  let suffix = 2;
  while (storage.getItem(candidate) !== null && storage.getItem(candidate) !== raw) {
    candidate = key + "-" + suffix++;
  }
  if (storage.getItem(candidate) === null) storage.setItem(candidate, raw);
}

export function storedKeys(storage) {
  return Array.from({ length: storage.length }, (_, index) => storage.key(index));
}

export function archiveCurrent(key, backupKey, storage) {
  archiveRaw(backupKey, storage.getItem(key), storage);
}

export function snapshotObject(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Invalid browser snapshot");
  }
  return value;
}

// Serialize writes and preserve both records until the owner validates migration.
export function createSnapshotStore({ key, draftKey, backupKey, recoveryPrefix, storage, convert, convertRaw, archiveLegacy }) {
  let queue = Promise.resolve();
  let blocked = false;
  let initialized = false;
  function stage(snapshot) {
    if (!initialized || blocked) return;
    writeStoredJson(draftKey, snapshotObject(snapshot), storage);
  }

  function save(snapshot) {
    const serialized = JSON.stringify(snapshot);
    const copy = JSON.parse(serialized);
    const operation = queue.then(async () => {
      if (blocked || (!initialized && storage.getItem(key) !== null)) {
        throw new Error("Saved snapshot requires recovery before replacement");
      }
      const result = await convert(copy);
      writeStoredJson(key, snapshotObject(result.stable), storage);
      if (storage.getItem(draftKey) === serialized) storage.removeItem(draftKey);
      initialized = true;
    });
    // Keep write order, even after an individual failed save.
    queue = operation.catch(() => {});
    return operation;
  }
  async function restore() {
    await queue;
    blocked = true;
    const settled = storage.getItem(key);
    const draft = storage.getItem(draftKey);
    const raw = draft ?? settled;
    if (raw === null) {
      initialized = true;
      blocked = false;
      return null;
    }
    // A newer draft must not silently overwrite an invalid committed snapshot.
    // Validate both without writing; recovery archives both original records.
    if (draft !== null && settled !== null && draft !== settled) {
      const previous = await convertRaw(settled);
      snapshotObject(previous.result.stable);
      snapshotObject(previous.result.restored);
    }
    const { original, legacyStock, result } = await convertRaw(raw);
    const stable = snapshotObject(result.stable);
    const restored = snapshotObject(result.restored);
    // Never partially commit stock migration before catalogue conversion succeeds.
    if (legacyStock) archiveLegacy(raw);
    if (draft !== null || JSON.stringify(original) !== JSON.stringify(stable)) {
      backupAndReplace(key, stable, storage, backupKey);
      if (draft !== null) storage.removeItem(draftKey);
    }
    initialized = true;
    blocked = false;
    return restored;
  }
  async function recover() {
    await queue;
    if (!blocked) throw new Error("No failed snapshot recovery");
    const raw = storage.getItem(key);
    archiveRaw(recoveryPrefix + key, raw, storage);
    archiveRaw(recoveryPrefix + draftKey, storage.getItem(draftKey), storage);
    storage.removeItem(draftKey);
    storage.removeItem(key);
    initialized = true;
    blocked = false;
  }
  return { stage, save, restore, recover };
}

// The domain supplies its database name, version and upgrade policy.
// Report success only when the transaction commits.
export function indexedStore(database, version, storeName, upgrade) {
  function open() {
    return new Promise((resolve, reject) => {
      const request = globalThis.indexedDB.open(database, version);
      request.onupgradeneeded = event => upgrade(request.result, event.oldVersion, request.transaction);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }
  return async function transact(mode, action) {
    const db = await open();
    try {
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, mode);
        const request = action(tx.objectStore(storeName));
        tx.oncomplete = () => resolve(request.result);
        tx.onerror = () => reject(tx.error ?? request.error);
        tx.onabort = () => reject(tx.error);
      });
    } finally {
      db.close();
    }
  };
}
