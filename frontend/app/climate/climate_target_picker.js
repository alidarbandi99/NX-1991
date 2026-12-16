import { numberFormatter } from "../formatting.js";
import { byId as q } from "../element_lookup.js";
import { climateText } from "./climate_v4_messages.js";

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
export function mountTargetPicker({i18n,getBank,onChange,edit}) {
  const crop=q("climateExpertCrop"), period=q("climateExpertPeriod");
  const info=q("climatePresetRange"), source=q("climatePresetSource");
  const chooser=document.createElement("div");
  chooser.className="climate-grid";
  const controls=[crop,period].map((field,index)=>{
    const key=index ? "period" : "crop";
    const button=document.createElement("button");
    button.type="button";
    button.dataset.clPreset=key;
    button.setAttribute("aria-haspopup","dialog");
    button.addEventListener("click",()=>edit(field,climateText(i18n.getLocale(),key)));
    chooser.append(button);
    return {field,button,key};
  });
  q("climatePresetPicker").classList.add("cl-preset-picker");
  info.before(chooser);
  function refresh() {
    for (const {field,button,key} of controls) {
      button.textContent=climateText(i18n.getLocale(),key)+" · "+(field.selectedOptions[0]?.label || "—");
    }
    const selected=selectedClimateReference(getBank());
    const profile=selected?.profile;
    const locale=i18n.getLocale();
    info.textContent=profile ? i18n.t("science.air_temp_c")+": "+rangeText(profile[period.value+"_air_temp_c"],"°C",locale)+" · "+i18n.t("science.rh_percent")+": "+rangeText(profile.rh_percent,"%",locale) : "—";
    source.hidden=!profile?.source;
    source.removeAttribute("href");
    if (!source.hidden) {
      if (/^https?:\/\//i.test(profile.source)) source.href=profile.source;
      source.textContent=[profile.source,profile.scope].filter(Boolean).join(" · ");
    } else {
      source.textContent="";
    }
    q("climatePresetHeading").textContent=climateText(locale,"reference");
  }
  const changeTarget = () => { refresh(); onChange(); };
  for (const field of [crop, period]) field.addEventListener("change", changeTarget);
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
