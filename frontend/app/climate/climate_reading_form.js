import { parseAssayInput } from "../formatting.js";
import { climateDetailText } from "./climate_v4_messages.js";
import { lightPairs } from "./climate_shared_context.js";

export function localTime(date) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

function readingTime(value) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime()) || localTime(date) !== value) return null;
  const offset = -date.getTimezoneOffset();
  const hours = String(Math.floor(Math.abs(offset) / 60)).padStart(2, "0");
  const minutes = String(Math.abs(offset) % 60).padStart(2, "0");
  return `${value}:00${offset < 0 ? "-" : "+"}${hours}:${minutes}`;
}

export function createReadingForm({
  q, t, i18n, inputs, spectra, substrate, rangeInputs, openOverviewDetail, getSettings, getEquipment,
}) {
  function payload() {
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
    for (const [key, { input }] of inputs) {
      if (settings?.excluded(key)) continue;
      const value = parseAssayInput(input.value);
      if (value === null) continue;
      if (!Number.isFinite(value)) throw new Error(t(key));
      data[key] = value;
    }
    for (const [key,{select}] of spectra) if(select.value && !settings?.excluded(key)) data[key]=select.value;
    if(substrate.value) data.rootzone_substrate=substrate.value;
    const limits={};
    for (const [key,{controls}] of rangeInputs) {
      if (!Number.isFinite(data[key]) || !Object.values(controls).every(input=>input.value.trim())) continue;
      const min=parseAssayInput(controls.min.value), max=parseAssayInput(controls.max.value), reference=controls.reference.value.trim();
      if (!Number.isFinite(min) || !Number.isFinite(max) || min>=max || reference.length<8) throw new Error(t(key)+" · "+t("targetSource"));
      limits[key]={min,max,reference};
    }
    if (Object.keys(limits).length) data.reference_limits=limits;
    const reference = q("climateTargetReference").value.trim();
    if (Number.isFinite(data.leaf_temp_c) && Number.isFinite(data.leaf_vpd_target_min_kpa) && Number.isFinite(data.leaf_vpd_target_max_kpa) && reference.length>=8) data.leaf_vpd_target_reference = reference;
    else {delete data.leaf_vpd_target_min_kpa;delete data.leaf_vpd_target_max_kpa;}
    return { ...data, ...getEquipment()?.payload() };
  }

  function validateReading() {
    const zone = q("climateZone");
    const required = [zone, q("climateTimestamp"), inputs.get("air_temp_c").input, inputs.get("rh_percent").input];
    for (const [, , lux, spectrum] of lightPairs) if(!getSettings().excluded(lux)&&inputs.get(lux).input.value.trim())required.push(spectra.get(spectrum).select);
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
