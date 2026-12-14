// Sample history uses the existing local store. Missing readings are not zeros.
export const SOIL_SAMPLE_STORAGE_KEY = "horticalc.soil.samples.v1";
export const SOIL_SAMPLE_CHANGE = "agrinest-soil-samples-change";
export function soilSampleStats(samples, records = []) {
  const fields = new Set();
  const phGroups = new Map();
  for (const sample of samples) {
    const metadata = sample.input?.sample_metadata;
    const linked = metadata?.atlas_record_id;
    const record = linked && records.find(item => item.id === linked);
    const field = linked ? "atlas:" + (record ? atlasFieldKey(record) : linked) : metadata?.field_id?.trim();
    if (field) fields.add(field);
    const ph = sample.input?.measurements?.pH;
    if (!Number.isFinite(ph?.value) || ph.value < 0 || ph.value > 14 || ph.unit !== "pH" || !ph.method || ph.method === "unknown") continue;
    const group = phGroups.get(ph.method) || { sum: 0, count: 0 };
    group.sum += ph.value;
    group.count++;
    phGroups.set(ph.method, group);
  }
  return { samples: samples.length, fields: fields.size, ph: [...phGroups].map(([method, g]) => ({ method, count: g.count, mean: g.sum / g.count })) };
}

export function searchSoilSamples(samples, query) {
  const term = query.trim().toLocaleLowerCase();
  return samples.map((sample, index) => ({ sample, index })).filter(({ sample }) =>
    [sample.name, sample.input?.crop, ...Object.values(sample.input?.sample_metadata || {})].some(v => String(v ?? "").toLocaleLowerCase().includes(term)));
}

export function compareSoilSamples(first, second) {
  const a = first.input, b = second.input;
  const keys = new Set([...Object.keys(a.measurements || {}), ...Object.keys(b.measurements || {})]);
  const sameDepth = Array.isArray(a.sample_depth_cm) && Array.isArray(b.sample_depth_cm) &&
    a.sample_depth_cm.length === 2 && b.sample_depth_cm.length === 2 &&
    a.sample_depth_cm.every((v, i) => v === b.sample_depth_cm[i]);
  return [...keys].map(key => {
    const x = a.measurements?.[key], y = b.measurements?.[key];
    const compatible = sameDepth && Number.isFinite(x?.value) && Number.isFinite(y?.value) &&
      x.unit === y.unit && x.method === y.method && x.method !== "unknown" && Boolean(x.method);
    return { key, first: x, second: y, delta: compatible ? y.value - x.value : null };
  });
}

export function atlasFieldKey(record) {
  return record.field.field_id||JSON.stringify([record.field.name, record.field.box,record.field.polygon??null]);
}

export function atlasSoilHistory(samples, records, selected) {
  if (!selected) return [];
  const key = atlasFieldKey(selected);
  const ids = new Set(records.filter(record => atlasFieldKey(record) === key).map(record => record.id));
  ids.add(selected.id);
  return samples.filter(sample => ids.has(sample.input?.sample_metadata?.atlas_record_id));
}

export function readSoilSamples() {
  const values = JSON.parse(localStorage.getItem(SOIL_SAMPLE_STORAGE_KEY) || "[]");
  if (!Array.isArray(values)) throw new Error("Invalid soil sample archive");
  return values;
}
