import { rasterIndex, evidenceQuality } from "./land_raster.js";

export const INDEX_KEYS = ["ndvi", "ndmi", "ndwi", "ndre"];
export function latestAtlasRaster(records) {
  return records.filter(r=>r.data?.kind==="raster").sort((a,b)=>
    Date.parse(b.data.scene.datetime)-Date.parse(a.data.scene.datetime) || b.saved.localeCompare(a.saved))[0];
}
export const newest = (records) => [...records].sort((a, b) => b.saved.localeCompare(a.saved))[0];

// Choose one acquired scene, never silently combine dates or different sources.
export function atlasIndexEvidence(records) {
  const candidates = records.filter(r => ["index", "raster"].includes(r.data?.kind));
  const latest = [...candidates].sort((a,b)=>Date.parse(b.data.scene.datetime)-Date.parse(a.data.scene.datetime)||
    Number(b.data.kind==="raster")-Number(a.data.kind==="raster")||b.saved.localeCompare(a.saved))[0];
  const result = { values: {}, records: {}, date: null, source: null, masked: null, quality: null };
  if (!latest) return result;
  const data = latest.data;
  result.date = data.scene?.datetime ?? null;
  result.source = data.source;
  result.masked = data.kind === "raster";
  if (data.kind === "raster") {
    for (const key of INDEX_KEYS) {
      try {
        const stats = rasterIndex(data, key);
        result.values[key] = stats.mean;
        const quality = evidenceQuality(stats);
        result.qualities ??= {};
        result.qualities[key]=quality;
        if (result.quality !== "limited" && (quality !== "adequate" || result.quality === null)) result.quality = quality;
        result.records[key] = latest;
      } catch { /* no valid pixels or invalid saved bands: no measurement */ }
    }
    return result;
  }
  for (const key of INDEX_KEYS) {
    const record = newest(candidates.filter(r => r.data.kind === "index" && r.data.index === key &&
      r.data.scene.id === data.scene.id && r.data.scene.datetime === data.scene.datetime));
    if (record) {
      result.values[key] = record.data.values.mean;
      result.records[key] = record;
    }
  }
  return result;
}
