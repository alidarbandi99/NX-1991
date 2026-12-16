import { reportRecord } from "./land_layers.js";
const DATABASE="horticalc-land-v2";
export const LAND_REPORTS_CHANGE = "agrinest-land-reports-change";

function openDB() {
  return new Promise((resolve,reject) => {
    const req=globalThis.indexedDB.open(DATABASE,1);
    req.onupgradeneeded=()=>req.result.createObjectStore("reports",{keyPath:"id"});
    req.onsuccess=()=>resolve(req.result);
    req.onerror=()=>reject(req.error);
  });
}
async function transact(mode,action) {
  const db=await openDB();
  try {
    return await new Promise((resolve,reject)=>{
      const tx=db.transaction("reports",mode);
      const req=action(tx.objectStore("reports"));
      tx.oncomplete=()=>resolve(req.result);
      tx.onerror=()=>reject(tx.error);
      tx.onabort=()=>reject(tx.error);
    });
  } finally { db.close(); }
}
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

// Soil receives field identity only, excluding notes and remote raster data.
export async function listAtlasFieldsV1() {
  return (await listReports()).map(({id, field: {name, field_id, box, polygon}}) =>
    ({id, field: {name, field_id, box, polygon}}));
}
