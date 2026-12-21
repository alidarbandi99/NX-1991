import { postJson } from "../../runtime/json.js";
import { readStoredJson, storageGet, storageSet } from "../storage.js";

const journal = "horticalc.dashboard.field-log.v1";
const selection = "horticalc.dashboard.active-field.v1";

function readJournal() {
  const rows = readStoredJson(journal, {});
  if (!rows || typeof rows !== "object" || Array.isArray(rows)) throw new Error("invalidJournal");
  if (Object.values(rows).some(row => !row || typeof row !== "object" || Array.isArray(row))) throw new Error("invalidJournal");
  return rows;
}

export function fields(onError) {
  try { return readJournal(); }
  catch (error) {
    if (!onError) throw error;
    onError(error);
    return {};
  }
}
export const selectedField = () => storageGet(selection, "");
export const select = id => storageSet(selection, id);

export async function addField(name) {
  const row = await postJson("/dashboard/v1/fields", { name });
  if (!row?.id || row.name !== name.trim()) throw new Error("invalidField");
  const rows = readJournal();
  if (Object.prototype.hasOwnProperty.call(rows, row.id) || !storageSet(journal, { ...rows, [row.id]: { name: row.name } })) {
    throw new Error("saveFailed");
  }
  return row.id;
}

export function updateField(id, change) {
  const rows = readJournal();
  if (!Object.prototype.hasOwnProperty.call(rows, id)) throw new Error("invalidField");
  const next = change(rows[id]);
  if (!storageSet(journal, { ...rows, [id]: next })) throw new Error("saveFailed");
}

export async function recordPlanting(id, planting, today) {
  const result = await postJson("/dashboard/v1/planting", { planting, local_day: today });
  if (result?.planting !== planting) throw new Error("invalidDate");
  updateField(id, row => ({ ...row, planting }));
}

export async function recordIrrigation(id, entry) {
  const result = await postJson("/dashboard/v1/irrigation", entry);
  if (result?.timestamp !== entry.timestamp || result.volume_m3 !== entry.volume_m3) throw new Error("invalidReading");
  updateField(id, row => ({ ...row, irrigation: [...(row.irrigation ?? []), entry] }));
}

export function removeReading(id, index, expected) {
  updateField(id, row => {
    const current = row.irrigation?.[index];
    if (!current || current.timestamp !== expected.timestamp || current.volume_m3 !== expected.volume_m3) {
      throw new Error("staleReading");
    }
    return { ...row, irrigation: row.irrigation.filter((_, i) => i !== index) };
  });
}

export function updateSnapshot(key,snapshot){
  const rows=readJournal(),old=rows[key];
  if(old?.snapshot?.date&&(!snapshot.date||Date.parse(snapshot.date)<Date.parse(old.snapshot.date)))throw Error("stale");
  if(!storageSet(journal,{...rows,[key]:{...old,name:snapshot.field.name,snapshot}}))throw Error("saveFailed");
}
