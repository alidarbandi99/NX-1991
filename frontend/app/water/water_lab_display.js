// Presentation helpers only: do not modify the scientific engine or reported values.
export function sampleId() {
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(16));
  return 'WL-' + Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('').toUpperCase();
}
export function referenceScale(row) {
  if (!Number.isFinite(row.value)) return null;
  const bands = row.bands || [];
  const range = row.usual_range;
  const limits = range || (Number.isFinite(row.maximum) ? [row.maximum] : bands.map(b => b.max).filter(Number.isFinite));
  if (!limits.length || !limits.every(Number.isFinite)) return null;
  const min = Math.min(0, row.value, ...limits), max = Math.max(0, row.value, ...limits);
  const high = max + Math.max((max-min)*.12, .000001);
  const position = v => (v-min)/(high-min)*100;
  const tone = status => ({rsc_low:'good',none:'good',usual:'good',within_trace_max:'good',moderate:'warn',rsc_marginal:'warn',severe:'bad',restriction:'bad',rsc_high:'bad'})[status] || 'neutral';
  let segments;
  if (range) segments = [[min,range[0],'warn'],[range[0],range[1],'good'],[range[1],high,'warn']];
  else if (Number.isFinite(row.maximum)) segments = [[min,row.maximum,'good'],[row.maximum,high,'bad']];
  else { let start=min; segments=bands.map(b=>{const end=b.max===null?high:b.max;const result=[start,end,tone(b.status)];start=end;return result;}); }
  return {min,high,position:position(row.value),segments:segments.filter(([a,b])=>b>a).map(([a,b,t])=>({start:position(a),end:position(b),tone:t}))};
}

export function identifySamples(samples, generate = sampleId) {
  const seen = new Set();
  return samples.map(sample => {
    let id = sample.id;
    if (typeof id !== "string" || !id || seen.has(id)) id = generate();
    seen.add(id);
    return {...sample, id};
  });
}
export function saveSample(samples, sample) {
  const index = samples.findIndex(s => s.id === sample.id);
  return index < 0 ? [...samples, sample] : samples.map((s,i) => i === index ? sample : s);
}

export const waterHistoryGroups = Object.freeze({
  ECw: ["ECw"],
  pH: ["pH"],
  ions: ["Ca", "Mg", "Na", "K", "Cl", "HCO3", "SO4", "NO3"],
});
const normalized = value => String(value ?? "").trim().normalize("NFKC").toLowerCase();
export function waterSourceKey(sample) {
  return normalized(sample?.sourceId || sample?.source);
}
export function searchWaterSamples(samples, query) {
  const needle = normalized(query);
  return samples.map((sample, index) => ({ sample, index })).filter(({ sample }) =>
    [sample.name, sample.id, sample.source, sample.date, sample.use].some(value => normalized(value).includes(needle)));
}
export function waterHistorySeries(samples, source, keys) {
  if (!source) return [];
  const dated = samples.filter(sample => {
    if (waterSourceKey(sample) !== source || !/^\d{4}-\d{2}-\d{2}$/.test(sample.date || "")) return false;
    const time = Date.parse(sample.date + "T00:00:00Z");
    return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === sample.date;
  }).sort((a,b) => a.date.localeCompare(b.date));
  return keys.map(key => ({ key, points: dated.map(sample => ({
    date: sample.date, id: sample.id, value: Number.isFinite(sample.measurements?.[key]) && sample.measurements[key] >= 0 ? sample.measurements[key] : null,
  })) })).filter(series => series.points.some(point => point.value !== null));
}
