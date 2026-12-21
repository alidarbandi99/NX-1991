import { numberFormatter } from "../formatting.js";
import { byId as q } from "../element_lookup.js";
import { climateText } from "./climate_v4_messages.js";
import { createElement } from "../dom.js";
function rangeText(range, unit, locale) {
  if (!Number.isFinite(range?.min) || !Number.isFinite(range?.max)) return "—";
  const nf = numberFormatter(locale,{maximumFractionDigits:2});
  return nf.format(range.min)+"–"+nf.format(range.max)+" "+unit;
}
export function selectedClimateReference(bank) {
  const crop=q("climateExpertCrop").value;
  const period=q("climateExpertPeriod").value;
  const profile=bank?.greenhouse_climate_profiles?.[crop];
  return profile && period ? {crop,period,profile} : null;
}
export function mountTargetPicker({i18n,getBank,onChange,rangeInputs,inputs}) {
  const crop=q("climateExpertCrop"), period=q("climateExpertPeriod");
  q("climatePresetPicker").hidden=true;
  q("climatePresetPicker").classList.add("cs-retired-picker");
  q("climateTargetReference").closest("label").hidden=true;
  const targetSource=q("climateTargetReference");
  let scope;
  const sourceFor=(row,profile)=>row?.reference||row?.source||profile?.source||"";
  function refresh() {
    const bank=getBank();
    if(!bank)return;
    const key=crop.value+"|"+period.value;
    if(scope===key)return;
    const preserve=scope===undefined;
    scope=key;
    const profile=bank.greenhouse_climate_profiles?.[crop.value];
    const rows={air_temp_c:[profile?.[period.value+"_air_temp_c"],profile],
      rh_percent:[profile?.rh_percent,profile],rootzone_temp_c:[bank.rootzone_temperature_profiles?.[crop.value]],
      dli:[bank.crop_dli?.[crop.value]]};
    for(const [metric,{controls}] of rangeInputs){
      if(preserve&&(controls.min.value||controls.max.value))continue;
      const [row,owner]=rows[metric]||[];
      const ref=sourceFor(row,owner);
      controls.min.value=Number.isFinite(row?.min)&&row.min<row.max&&ref?String(row.min):"";
      controls.max.value=Number.isFinite(row?.max)&&row.min<row.max&&ref?String(row.max):"";
      controls.reference.value=ref;
    }
    const min=inputs.get("leaf_vpd_target_min_kpa").input,max=inputs.get("leaf_vpd_target_max_kpa").input;
    if(!preserve||(!min.value&&!max.value)){
      const vpd=profile?bank.general_greenhouse_leaf_vpd:null;
      min.value=vpd?String(vpd.min):"";max.value=vpd?String(vpd.max):"";
      targetSource.value=vpd?vpd.scope+" · "+vpd.source:"";
    }
    onChange();
  }
  for(const [metric,{controls}] of rangeInputs)for(const input of [controls.min,controls.max])input.addEventListener("input",()=>{
    if(!controls.reference.value.startsWith("User calibration")&&!controls.reference.value.startsWith("User-defined"))controls.reference.value=controls.reference.value?"User calibration of "+controls.reference.value:"User-defined target (not a scientific reference)";
  });
  for(const key of ["leaf_vpd_target_min_kpa","leaf_vpd_target_max_kpa"])inputs.get(key).input.addEventListener("input",()=>{
    if(!targetSource.value.startsWith("User"))targetSource.value=targetSource.value?"User calibration of "+targetSource.value:"User-defined target (not a scientific reference)";
  });
  for(const field of [crop,period])field.addEventListener("change",refresh);
  refresh();
  return {refresh,reset(){scope=null;refresh();}};
}
export function bindDliTargetPicker({i18n,crop,target,reference,container,invalidate}) {
  const select=createElement("select");
  select.id="climateDliPreset";
  const label=createElement("label");
  const title=createElement("span");
  label.append(title,select);
  container.append(label);
  let bank;
  let applied=false;
  const t=key=>i18n.t("science."+key);
  function refresh() {
    const old=select.value;
    const row=bank?.crop_dli?.[crop.value];
    title.textContent=t("lightCropRange");
    select.replaceChildren(new window.Option(t("none"),""));
    if (row?.source) {
      const nf=numberFormatter(i18n.getLocale());
      for (const key of ["min","max"]) {
        const value=row[key];
        if (Number.isFinite(value)) select.add(new window.Option(nf.format(value)+" mol/m²/day",key));
      }
    }
    select.value=Array.from(select.options).some(o=>o.value===old)?old:"";
    select.disabled=select.options.length<2;
  }
  function clearApplied() {
    if (!applied) return;
    target.value="";
    reference.value="";
    applied=false;
    select.value="";
  }
  crop.addEventListener("change",()=>{clearApplied();refresh();invalidate();});
  select.addEventListener("change",()=>{
    const row=bank?.crop_dli?.[crop.value];
    if (!select.value) clearApplied();
    else if (row && Number.isFinite(row[select.value]) && row.source) {
      target.value=String(row[select.value]);
      reference.value=row.source;
      applied=true;
    }
    invalidate();
  });
  for (const field of [target,reference]) field.addEventListener("input",()=>{applied=false;select.value="";});
  refresh();
  return {setBank(value){bank=value;refresh();},refresh};
}
