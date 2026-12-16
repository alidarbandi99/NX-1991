import { climateText } from "./climate_v4_messages.js";

const q = id => document.getElementById(id);
function rangeText(range, unit, locale) {
  if (!Number.isFinite(range?.min) || !Number.isFinite(range?.max)) return "—";
  const nf = new Intl.NumberFormat(locale,{maximumFractionDigits:2});
  return nf.format(range.min)+"–"+nf.format(range.max)+" "+unit;
}
export function selectedClimateReference(bank) {
  const crop=q("climateExpertCrop").value;
  const period=q("climateExpertPeriod").value;
  const profile=bank?.greenhouse_climate_profiles?.[crop];
  return profile && period ? {crop,period,profile} : null;
}
export function mountTargetPicker({i18n,getBank,onChange}) {
  const crop=q("climateExpertCrop"), period=q("climateExpertPeriod");
  const picker=q("climatePresetCrop"), phase=q("climatePresetPeriod");
  const info=q("climatePresetRange"), source=q("climatePresetSource");
  function refresh() {
    picker.replaceChildren(...Array.from(crop.options,o=>new window.Option(o.textContent,o.value)));
    phase.replaceChildren(...Array.from(period.options,o=>new window.Option(o.textContent,o.value)));
    picker.value=crop.value;
    phase.value=period.value;
    phase.disabled=!crop.value;
    const selected=selectedClimateReference(getBank());
    const profile=selected?.profile;
    const locale=i18n.getLocale();
    info.textContent=profile ? i18n.t("science.air_temp_c")+": "+rangeText(profile[period.value+"_air_temp_c"],"°C",locale)+" · "+i18n.t("science.rh_percent")+": "+rangeText(profile.rh_percent,"%",locale) : "—";
    source.hidden=!profile?.source;
    if (profile?.source) {
      source.href=profile.source;
      source.textContent=profile.source+" · "+profile.scope;
    } else {
      source.removeAttribute("href");
      source.textContent="";
    }
    q("climatePresetHeading").textContent=climateText(locale,"reference");
  }
  for (const [control,original] of [[picker,crop],[phase,period]]) {
    control.addEventListener("change",()=>{
      original.value=control.value;
      original.dispatchEvent(new window.Event("change",{bubbles:true}));
      refresh();
      onChange();
    });
  }
  crop.addEventListener("change",refresh);
  period.addEventListener("change",refresh);
  refresh();
  return {refresh};
}
export function bindDliTargetPicker({i18n,crop,target,reference,container,invalidate}) {
  const select=document.createElement("select");
  select.id="climateDliPreset";
  const label=document.createElement("label");
  const title=document.createElement("span");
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
    if (row) {
      const nf=new Intl.NumberFormat(i18n.getLocale());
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
