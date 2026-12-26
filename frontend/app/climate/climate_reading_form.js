import { localDateTime as localTime } from "../civil_day.js";
import { parseAssayInput } from "../formatting.js";
import { climateDetailText } from "./climate_v4_messages.js";
import { limits as domains } from "./climate_approved_settings.js";
import { lightPairs } from "./climate_shared_context.js";

export { localTime };

function readingTime(value) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime()) || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?$/.test(value) || localTime(date) !== value.slice(0,16)) return null;
  const offset = -date.getTimezoneOffset();
  const hours = String(Math.floor(Math.abs(offset) / 60)).padStart(2, "0");
  const minutes = String(Math.abs(offset) % 60).padStart(2, "0");
  return `${value.length===16?value+":00":value}${offset < 0 ? "-" : "+"}${hours}:${minutes}`;
}

export function createReadingForm({
  q, t, i18n, inputs, spectra, substrate, rangeInputs, openOverviewDetail, getSettings, getEquipment, getBank,
}) {
  function collectMeasurements(data, settings, invalid) {
    for (const [key, { input }] of inputs) {
      if (settings?.excluded(key)) continue;
      const value = parseAssayInput(input.value);
      if (value === null) continue;
      const bounds=domains[key] || (key.startsWith("leaf_vpd_target_")?[0,10]:null);
      if (!Number.isFinite(value)||bounds&&(value<bounds[0]||value>bounds[1])) {invalid(key,input,bounds?bounds[0]+"–"+bounds[1]:"");continue;}
      data[key] = value;
    }
    for (const [key,{select}] of spectra) if(select.value && !settings?.excluded(key)) data[key]=select.value;
    for(const [, ,lux,spectrum] of lightPairs){
      if(!Number.isFinite(data[lux])||!data[spectrum])continue;
      const factor=getBank()?.lux_per_ppfd?.[data[spectrum]];
      if(!Number.isFinite(factor)||factor<=0||data[lux]/factor>10000){
        // Keep the measured lux even when a spectral conversion is unavailable.
        // Never reinterpret illuminance as photon flux.
        delete data[spectrum];
      }
    }
  }

  function collectReferenceLimits(data, invalid) {
    const limits={};
    for (const [key,{controls}] of rangeInputs) {
      if (!controls.min.value.trim()&&!controls.max.value.trim()) continue;
      const min=parseAssayInput(controls.min.value), max=parseAssayInput(controls.max.value), reference=controls.reference.value.trim();
      const bounds=key==="dli"?[0,864]:domains[key];
      if (!Number.isFinite(min) || !Number.isFinite(max) || min>=max || reference.length<8 || bounds&&(min<bounds[0]||max>bounds[1])) {invalid(key,controls.min,t("targetSource"));continue;}
      limits[key]={min,max,reference};
    }
    if (Object.keys(limits).length) data.reference_limits=limits;
  }

  function payload({preview=false, issues=[]}={}) {
    const invalid=(key,input,detail="")=>{ const message=t(key)+(detail?" · "+detail:""); input?.setAttribute("aria-invalid","true"); if(!preview||["air_temp_c","rh_percent"].includes(key))throw Error(message); issues.push(message); };
    const settings = getSettings();
    const timestamp = readingTime(q("climateTimestamp").value);
    const zone_id = q("climateZone").value.trim();
    const station_id = q("climateStation").value.trim();
    if (!timestamp || !zone_id) throw new Error(t("invalid"));
    const data = { timestamp, zone_id };
    if (q("climateExpertCrop").value) {
      data.crop = q("climateExpertCrop").value;
      data.period = q("climateExpertPeriod").value;
    }
    if (station_id) data.station_id = station_id;
    collectMeasurements(data, settings, invalid);
    if(substrate.value) data.rootzone_substrate=substrate.value;
    collectReferenceLimits(data, invalid);
    const reference = q("climateTargetReference").value.trim();
    if (Number.isFinite(data.leaf_temp_c) && Number.isFinite(data.leaf_vpd_target_min_kpa) && Number.isFinite(data.leaf_vpd_target_max_kpa) && reference.length>=8) {if(data.leaf_vpd_target_min_kpa>=data.leaf_vpd_target_max_kpa){invalid("leaf_vpd_target_min_kpa",inputs.get("leaf_vpd_target_min_kpa").input);delete data.leaf_vpd_target_min_kpa;delete data.leaf_vpd_target_max_kpa;}else data.leaf_vpd_target_reference=reference;}
    else {delete data.leaf_vpd_target_min_kpa;delete data.leaf_vpd_target_max_kpa;}
    return { ...data, ...getEquipment()?.payload() };
  }

  function validateReading() {
    const zone = q("climateZone");
    const required = [zone, q("climateTimestamp"), inputs.get("air_temp_c").input, inputs.get("rh_percent").input];
    const missing = required.find(field => !field.value.trim());
    if (!missing) return true;
    openOverviewDetail("readings");
    missing.setAttribute("aria-invalid","true");
    q("climateStatus").textContent = climateDetailText(i18n.getLocale(),"missing");
    window.requestAnimationFrame(() => { missing.focus(); missing.scrollIntoView({block:"center"}); });
    return false;
  }
  return { payload, validateReading };
}
