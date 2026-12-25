// Presentation-only summaries of actual, explicitly identified data.
import { localDay, validDay } from "../civil_day.js";
export { localDay, validDay };
export function fieldKey(record) {
  if (record?.id) return record.id;
  const field = record?.field;
  if (!field?.name || !Array.isArray(field.box) || field.box.length !== 4 || !field.box.every(Number.isFinite)) return null;
  return JSON.stringify([field.name, ...field.box]);
}
export function growthDay(planting, today) {
  if (!validDay(planting) || !validDay(today) || planting > today) return null;
  return Math.round((Date.parse(today) - Date.parse(planting)) / 86400000) + 1;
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

// An explicit snapshot, never a live link. Project only supported presentation values.
const validFieldName=name=>typeof name==="string"&&Boolean(name.trim())&&name.length<=160;
const validBox=box=>Array.isArray(box)&&box.length===4&&box.every(Number.isFinite)&&
  !(box[0]<-180||box[2]>180||box[1]<-90||box[3]>90||box[0]>=box[2]||box[1]>=box[3]);
const validArea=area=>Number.isFinite(area)&&area>0;
export function fieldSnapshot(doc,now=Date.now()){
  const f=doc?.field,box=f?.box;
  if(doc?.schema!=="agrinest-field-dossier-v1"||!validFieldName(f?.name)||!validArea(f.area_ha)||!validBox(box))throw Error("invalidField");
  const {image,ndvi,date}=doc.preview??{};
  if(image!=null&&(typeof image!=="string"||image.length>2100000||!/^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/=]+$/.test(image)))throw Error("invalidImage");
  if(ndvi!=null&&(!Number.isFinite(ndvi)||Math.abs(ndvi)>1||typeof date!=="string"||
    !Number.isFinite(Date.parse(date))||Date.parse(date)>now))throw Error("invalidObservation");
  return {field:{name:f.name.trim(),crop:typeof f.crop==="string"?f.crop.slice(0,100):"",area_ha:f.area_ha,box},
    image:image??"",ndvi:ndvi??null,date:ndvi==null?null:date};
}

const sameObservation=(m,r)=>m.origin===r.timestamp&&m.zone===r.zone_id&&m.station===r.station_id&&m.crop===r.crop;
const pastTimestamp=(value,now)=>typeof value==="string"&&Number.isFinite(Date.parse(value))&&Date.parse(value)<=now;
const validAirReading=r=>Number.isFinite(r.air_temp_c)&&Number.isFinite(r.rh_percent)&&!(r.rh_percent<0||r.rh_percent>100);
export function climateSnapshot(doc,now=Date.now()){
  const m=doc?.analysis?.model,r=doc?.report?.reading,p=doc?.report?.physics;
  if(m?.schema!=="agrinest.climate.linear.v1"||!r||!p||!sameObservation(m,r)||!pastTimestamp(r.timestamp,now)||
    !validAirReading(r)||(p.leaf_vpd_kpa!=null&&!Number.isFinite(p.leaf_vpd_kpa)))throw Error("invalidObservation");
  const target=doc.report.vpd_chart?.target_kpa;
  return {reading:{timestamp:r.timestamp,air_temp_c:r.air_temp_c,rh_percent:r.rh_percent,
    zone_id:String(r.zone_id??""),station_id:String(r.station_id??""),ppfd_umol_m2_s:Number.isFinite(r.ppfd_umol_m2_s)?r.ppfd_umol_m2_s:null},
    physics:{leaf_vpd_kpa:p.leaf_vpd_kpa??null},vpd_chart:{target_kpa:Array.isArray(target)&&target.length===2&&target.every(Number.isFinite)?target:null}};
}
