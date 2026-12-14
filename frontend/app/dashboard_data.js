// Presentation-only summaries of actual, explicitly identified data.
const dayPattern = /^\d{4}-\d{2}-\d{2}$/;
export function validDay(day) {
  return typeof day === "string" && dayPattern.test(day) && Number.isFinite(Date.parse(day))
    && new Date(day).toISOString().slice(0, 10) === day;
}
export function localDay(date = new Date()) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}
export function growthDay(planting, today) {
  if (!validDay(planting) || !validDay(today) || planting > today) return null;
  return Math.round((Date.parse(today) - Date.parse(planting)) / 86400000) + 1;
}
export function fieldKey(record) {
  return record?.field ? (record.field.field_id||JSON.stringify([record.field.name,record.field.box,record.field.polygon??null])) : null;
}
export function irrigationEntry(timestamp, volume, now = Date.now()) {
  const parsed = Date.parse(timestamp);
  if (!Number.isFinite(parsed) || parsed > now || !Number.isFinite(volume) || volume <= 0) return null;
  return { timestamp: new Date(parsed).toISOString(), volume_m3: volume };
}
export function irrigationSummary(entries, today) {
  if (!validDay(today)) return { total: null, points: [] };
  const values = (Array.isArray(entries) ? entries : []).filter(e => e && typeof e.timestamp === "string"
    && Number.isFinite(Date.parse(e.timestamp)) && Number.isFinite(e.volume_m3) && e.volume_m3 > 0)
    .map(e => ({ ...e, date: new Date(e.timestamp) }))
    .filter(e => localDay(e.date) === today).sort((a, b) => a.date - b.date);
  if (!values.length) return { total: null, points: [] };
  let total = 0;
  const points = values.map(e => {
    total += e.volume_m3;
    return { minute: e.date.getHours() * 60 + e.date.getMinutes(), total };
  });
  return Number.isFinite(total) ? { total, points } : { total: null, points: [] };
}
export function tissueSummary(rows) {
  const counts = [0, 0, 0];
  for (const row of Array.isArray(rows) ? rows : []) {
    if (!Number.isFinite(row?.value)) continue;
    if (row.status === "sufficient") counts[0]++;
    else if (["deficient", "below"].includes(row.status)) counts[1]++;
    else if (["above", "excess", "toxicity"].includes(row.status)) counts[2]++;
  }
  const total = counts.reduce((a, b) => a + b, 0);
  return { counts, total, shares: total ? counts.map(c => 100 * c / total) : [null, null, null] };
}
