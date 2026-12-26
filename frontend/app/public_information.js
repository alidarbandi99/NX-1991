// Shell-owned, versioned presentation exchange. Never imports a private owner.
// The topic carries only explicitly declared display fields; no model objects,
// actuator requests, databases or cross-owner function calls.
import { storageGet, storageSet } from "./storage.js";

const KEY = "horticalc.public.climate-summary.v1";
const METRICS = ["air_temp_c","rh_percent","leaf_temp_c","outside_temp_c","outside_rh_percent",
  "rootzone_temp_c","rootzone_vwc_percent","co2_ppm","ppfd_umol_m2_s","illuminance_lux",
  "air_vpd_kpa","leaf_vpd_kpa","dewpoint_c"];
const numeric = value => Number.isFinite(value) ? value : null;
const safeText = value => typeof value === "string" ? value.slice(0,100) : "";
const scope = r => JSON.stringify([r.zone_id,r.station_id]);
function cleanReading(input) {
  if (!input || typeof input.timestamp !== "string" || !Number.isFinite(Date.parse(input.timestamp))
      || !safeText(input.zone_id).trim() || !Number.isFinite(input.air_temp_c)
      || !Number.isFinite(input.rh_percent) || input.rh_percent<0 || input.rh_percent>100) return null;
  return {timestamp:input.timestamp,zone_id:safeText(input.zone_id),station_id:safeText(input.station_id),
    crop:safeText(input.crop),period:safeText(input.period),
    ...Object.fromEntries(METRICS.map(key=>[key,numeric(input[key])]))};
}
function cleanSummary(input) {
  if (input?.schema !== 1) return null;
  const reading=cleanReading(input.reading);
  if (!reading) return null;
  const target=input.target;
  const trend=(Array.isArray(input.trend)?input.trend:[]).map(cleanReading).filter(r=>r&&scope(r)===scope(reading)
    &&r.timestamp.slice(0,10)===reading.timestamp.slice(0,10)&&Date.parse(r.timestamp)<=Date.parse(reading.timestamp));
  trend.push(reading);
  const unique=[...new Map(trend.map(r=>[Date.parse(r.timestamp),r])).values()].sort((a,b)=>Date.parse(a.timestamp)-Date.parse(b.timestamp));
  return {schema:1,reading,trend:unique.slice(-288),
    target:Array.isArray(target)&&target.length===2&&target.every(Number.isFinite)&&target[0]<=target[1]?[...target]:null};
}
export function createPublicInformation({storage, onError=()=>{}}={}) {
  let summaries=(storageGet(KEY,[],storage));
  summaries=(Array.isArray(summaries)?summaries:[]).map(cleanSummary).filter(Boolean);
  const listeners=new Set();
  const copy=value=>value?JSON.parse(JSON.stringify(value)):null;
  const latest=()=>copy(summaries.slice().sort((a,b)=>Date.parse(b.reading.timestamp)-Date.parse(a.reading.timestamp))[0]);
  const notify=()=>{for(const listener of listeners)try{listener(latest());}catch(error){onError(error);}};
  return Object.freeze({
    climate: Object.freeze({
      publish(input) {
        const next=cleanSummary(input);
        if(!next)return false;
        const prior=summaries.find(s=>scope(s.reading)===scope(next.reading));
        if(prior&&Date.parse(prior.reading.timestamp)>Date.parse(next.reading.timestamp))return false;
        if(prior&&prior.reading.timestamp.slice(0,10)===next.reading.timestamp.slice(0,10))
          next.trend=cleanSummary({...next,trend:[...prior.trend,...next.trend]}).trend;
        summaries=[next,...summaries.filter(s=>scope(s.reading)!==scope(next.reading))]
          .sort((a,b)=>Date.parse(b.reading.timestamp)-Date.parse(a.reading.timestamp)).slice(0,32);
        const saved=storageSet(KEY,summaries,storage);
        notify();
        return saved;
      },
      latest,
      subscribe(listener) {listeners.add(listener);return ()=>listeners.delete(listener);},
    }),
  });
}
