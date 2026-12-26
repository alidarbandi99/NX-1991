import { numberFormatter } from "../formatting.js";
import { byId as q } from "../element_lookup.js";
import "./climate_v4_messages.js";
import { createElement } from "../dom.js";
export function selectedClimateReference(bank) {
  const crop=q("climateExpertCrop").value;
  const period=q("climateExpertPeriod").value;
  const profile=bank?.greenhouse_climate_profiles?.[crop];
  return profile && period ? {crop,period,profile} : null;
}
export function mountTargetPicker({getBank,onChange,rangeInputs,inputs}) {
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
    const preserve=(scope===key||scope===undefined&&(q("climateTargetScope").value===key||!q("climateTargetScope").value&&!!crop.value));
    const previous=scope;
    scope=key;
    q("climateTargetScope").value=key;
    let changed=false;
    const set=(input,value)=>{if(input.value!==value){input.value=value;changed=true;}};
    const valid=(min,max)=>min.value.trim()!==""&&max.value.trim()!==""&&Number.isFinite(Number(min.value))&&Number.isFinite(Number(max.value))&&Number(min.value)<Number(max.value);
    const profile=bank.greenhouse_climate_profiles?.[crop.value];
    const rows={air_temp_c:[profile?.[period.value+"_air_temp_c"],profile],
      rh_percent:[profile?.rh_percent,profile],rootzone_temp_c:[bank.rootzone_temperature_profiles?.[crop.value]],
      dli:[bank.crop_dli?.[crop.value]]};
    for(const [metric,{controls}] of rangeInputs){
      if(preserve&&valid(controls.min,controls.max)&&controls.reference.value.startsWith("User"))continue;
      const [row,owner]=rows[metric]||[];
      const ref=sourceFor(row,owner);
      set(controls.min,Number.isFinite(row?.min)&&row.min<row.max&&ref?String(row.min):"");
      set(controls.max,Number.isFinite(row?.max)&&row.min<row.max&&ref?String(row.max):"");
      set(controls.reference,ref);
    }
    const min=inputs.get("leaf_vpd_target_min_kpa").input,max=inputs.get("leaf_vpd_target_max_kpa").input;
    if(!preserve||!valid(min,max)||!targetSource.value.startsWith("User")){
      const vpd=profile?bank.general_greenhouse_leaf_vpd:null;
      set(min,vpd?String(vpd.min):"");set(max,vpd?String(vpd.max):"");
      set(targetSource,vpd?vpd.scope+" · "+vpd.source:"");
    }
    if(changed||previous!==key)onChange();
  }
  for(const [,{controls}] of rangeInputs)for(const input of [controls.min,controls.max])input.addEventListener("input",()=>{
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
