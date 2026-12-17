import { reportRecord } from "./land_layers.js";
const DATABASE="horticalc-land-v2";
export const LAND_REPORTS_CHANGE = "agrinest-land-reports-change";

const transact = indexedStore(DATABASE, 1, "reports", db => {
  db.createObjectStore("reports", { keyPath: "id" });
});

export async function listReports() {
  const records=await transact("readonly",s=>s.getAll());
  return records.map(reportRecord).sort((a,b)=>b.saved.localeCompare(a.saved));
}
export async function saveReport(raw) {
  const record = reportRecord(raw);
  const id = await transact("readwrite", store => store.put(record));
  window.dispatchEvent(new Event(LAND_REPORTS_CHANGE));
  return id;
}

export async function deleteReport(id) {
  await transact("readwrite", store => store.delete(id));
  window.dispatchEvent(new Event(LAND_REPORTS_CHANGE));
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
