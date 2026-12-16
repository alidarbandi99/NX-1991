import { indexedStore } from "../storage.js";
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
