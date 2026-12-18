import { postJson } from "../../runtime/json.js";
import { reportRecord } from "./land_layers.js";
const DATABASE="horticalc-land-v2";
const changes = new EventTarget();
export function onReportsChanged(listener) {
  changes.addEventListener("change", listener);
  return () => changes.removeEventListener("change", listener);
}

const transact = indexedStore(DATABASE, 1, "reports", db => {
  db.createObjectStore("reports", { keyPath: "id" });
});

export async function listReports() {
  const records=await transact("readonly",s=>s.getAll());
  return records.map(reportRecord).sort((a,b)=>b.saved.localeCompare(a.saved));
}
export async function saveReport(raw) {
  const record = reportRecord(raw);
  const { field_id, name, use, box } = record.field;
  const checked = await postJson("/atlas/v1/reports/validate", { id: record.id, field_id, name, use, box });
  if (checked?.id !== record.id || checked.field_id !== field_id || checked.name !== name ||
      checked.use !== use || !box.every((v, index) => v === checked.box?.[index])) throw new Error("invalidField");
  const id = await transact("readwrite", store => store.put(record));
  changes.dispatchEvent(new Event("change"));
  return id;
}

export async function deleteReport(id) {
  await transact("readwrite", store => store.delete(id));
  changes.dispatchEvent(new Event("change"));
}

// The domain supplies its database name, version and upgrade policy.
// Report success only when the transaction commits.
function indexedStore(database, version, storeName, upgrade) {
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
