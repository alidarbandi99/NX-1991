import { LAST_FERTILIZERS_ALLOWED_CONTEXT_KEY_PREFIX, LAST_SOLUTION_CALCULATED_KEY } from "./constants.js";
import { readStoredJson, writeStoredJson, storageBackend } from "../storage.js";

// Only persisted IDs are written. Historical installations without an
// ID column retain their existing keys.
export function catalogueStorageReferences(catalogue = []) {
  const active = new Map(catalogue.map((row) => [row.name, row]));
  const ids = new Map();
  const aliases = new Map();
  for (const row of catalogue) {
    const identity = row.chemical_catalogue_identity;
    const id = identity?.persisted_id;
    if (!id) continue;
    if (ids.has(id) || (active.has(id) && row.name !== id)) throw new Error("Ambiguous catalogue identifier");
    ids.set(id, row.name);
    for (const oldName of identity.legacy_names || []) {
      if (!active.has(oldName)) {
        if (aliases.has(oldName) && aliases.get(oldName) !== id) throw new Error("Ambiguous catalogue alias");
        aliases.set(oldName, id);
      }
    }
  }
  const stable = (name) => active.get(name)?.chemical_catalogue_identity?.persisted_id || aliases.get(name) || name;
  const restored = (name) => ids.get(stable(name)) || name;
  return { stable, restored, enabled: ids.size > 0 };
}

// Preserve all editable solver references as one catalogue-refresh operation.
export function remapSolverCatalogueState(previousCatalogue, nextCatalogue, allowed, fixed, adjusters) {
  const previous = catalogueStorageReferences(previousCatalogue);
  const next = catalogueStorageReferences(nextCatalogue);
  const available = new Set(nextCatalogue.map((row) => row.name));
  const resolve = (name) => next.restored(previous.stable(name));
  const nextAllowed = convertSelection(allowed, resolve).filter((name) => available.has(name));
  const allowedSet = new Set(nextAllowed);
  const nextFixed = Object.fromEntries(Object.entries(fixed)
    .map(([name, dose]) => [resolve(name), dose]).filter(([name]) => allowedSet.has(name)));
  const nextAdjusters = [...adjusters].map(resolve).filter((name) => allowedSet.has(name) && nextFixed[name] > 0);
  return { allowed: nextAllowed, fixed: nextFixed, adjusters: nextAdjusters };
}

function convertSelection(names, convert) {
  const converted = names.map(convert);
  if (new Set(converted).size !== new Set(names).size) throw new Error("Fertilizer identifier collision in browser selection");
  return converted;
}

function readSelection(key, storage) {
  const missing = Symbol("absent selection");
  const names = readStoredJson(key, missing, storage);
  if (names === missing) return null;
  if (!Array.isArray(names) || !names.every((name) => typeof name === "string")) {
    throw new Error("Invalid saved fertilizer selection: " + key);
  }
  return names;
}

export function readCatalogueSelection(catalogue, key, storage = storageBackend()) {
  const names = readSelection(key, storage);
  if (names === null) return null;
  const refs = catalogueStorageReferences(catalogue);
  const available = new Set(catalogue.map((row) => row.name));
  return convertSelection(names, refs.restored).filter((name) => available.has(name));
}

export function saveCatalogueSelection(catalogue, key, names, { recover = false, storage = storageBackend() } = {}) {
  const refs = catalogueStorageReferences(catalogue);
  const converted = convertSelection(names, refs.stable);
  try {
    const original = readSelection(key, storage);
    if (original !== null) convertSelection(original, refs.stable);
  } catch (error) {
    // Only the explicit Clear action is allowed to replace a damaged context.
    if (!recover) throw error;
    archiveCurrent(key, "horticalc.catalogue_recovery::" + key, storage);
  }
  writeStoredJson(key, converted, storage);
}

export function migrateStoredSelections(catalogue, storage = storageBackend()) {
  const refs = catalogueStorageReferences(catalogue);
  if (!refs.enabled || !storage) return;
  // Preflight every context before writing any transformed selection.
  const keys = storedKeys(storage)
    .filter((key) => key?.startsWith(LAST_FERTILIZERS_ALLOWED_CONTEXT_KEY_PREFIX));
  const pending = keys.map((key) => [key, convertSelection(readSelection(key, storage), refs.stable)]);
  for (const [key, value] of pending) backupAndReplace(key, value, storage, "horticalc.catalogue_v1_backup::" + key);
}

export function createBrowserSnapshotStore({ convert, migrateStock, storage = storageBackend() }) {
  const key = LAST_SOLUTION_CALCULATED_KEY;
  async function convertRaw(value) {
    const original = snapshotObject(JSON.parse(value));
    const legacyStock = original.stock_solution && original.stock_solution.schema_version !== 2;
    const candidate = legacyStock
      ? { ...original, stock_solution: await migrateStock(original.stock_solution) }
      : original;
    const result = await convert(candidate);
    return { original, legacyStock, result };
  }
  return createSnapshotStore({
    key, storage, convert, convertRaw,
    draftKey: key + ".draft.v1",
    backupKey: "horticalc.catalogue_v1_backup::" + key,
    recoveryPrefix: "horticalc.catalogue_recovery::",
    archiveLegacy: raw => archiveRaw(key + "_stock_backup", raw, storage),
  });
}

function backupAndReplace(key, value, storage, backupKey) {
  const original = storage.getItem(key);
  const next = JSON.stringify(value);
  if (original === next) return;
  if (original !== null && storage.getItem(backupKey) === null) storage.setItem(backupKey, original);
  storage.setItem(key, next);
}

function archiveRaw(key, raw, storage) {
  if (raw === null) return;
  let candidate = key;
  let suffix = 2;
  while (storage.getItem(candidate) !== null && storage.getItem(candidate) !== raw) {
    candidate = key + "-" + suffix++;
  }
  if (storage.getItem(candidate) === null) storage.setItem(candidate, raw);
}

function storedKeys(storage) {
  return Array.from({ length: storage.length }, (_, index) => storage.key(index));
}

function archiveCurrent(key, backupKey, storage) {
  archiveRaw(backupKey, storage.getItem(key), storage);
}

function snapshotObject(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Invalid browser snapshot");
  }
  return value;
}

// Serialize writes and preserve both records until the owner validates migration.
function createSnapshotStore({ key, draftKey, backupKey, recoveryPrefix, storage, convert, convertRaw, archiveLegacy }) {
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
