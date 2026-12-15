// Approved single-page settings. Reuse the existing input nodes and bank controls.
import { parseAssayInput } from "../formatting.js";

const q=id=>document.getElementById(id);
const lex={
 basic:["Basic information","اطلاعات پایه"],temperature:["Temperature","دما"],humidity:["Humidity","رطوبت"],light:["Light","نور"],gas:["Gas and air flow","گاز و جریان هوا"],
 apply:["Save settings","ذخیره تنظیمات"],reset:["Reset","بازنشانی"],copy:["Copy","کپی"],download:["Download PDF","دانلود"],save:["Save report","ذخیره گزارش"],
 example:["Editable initial values — calculated by the climate engine; confirm before saving.","مقادیر اولیه قابل ویرایش؛ محاسبه‌شده با موتور اقلیم. قبل از ذخیره با اندازه‌گیری خود تطبیق دهید."],
 empty:["Enter and save measurements in Settings.","اندازه‌گیری‌ها را در تنظیمات وارد و ذخیره کنید."],
 saved:["Report saved.","گزارش ذخیره شد."],savedReports:["Saved reports","گزارش‌های ذخیره‌شده"],current:["Current report","گزارش فعلی"],
 noProfile:["No documented climate profile","بدون پروفایل اقلیمی مستند"],outside_ppfd_umol_m2_s:["Outdoor light (PPFD)","نور بیرون گلخانه (PPFD)"],
 air_temp_c:["Indoor air temperature","دمای هوای داخل گلخانه"],outside_temp_c:["Outdoor air temperature","دمای هوای بیرون"],leaf_temp_c:["Leaf temperature","دمای سطح برگ"],rootzone_temp_c:["Root temperature","دمای محیط ریشه"],
 rh_percent:["Indoor relative humidity","رطوبت نسبی داخل"],outside_rh_percent:["Outdoor relative humidity","رطوبت نسبی بیرون"],rootzone_vwc_percent:["Root-zone VWC","رطوبت حجمی محیط ریشه"],
 co2_ppm:["Indoor CO₂","دی‌اکسید کربن داخل"],outside_co2_ppm:["Outdoor CO₂","دی‌اکسید کربن بیرون"],wind_m_s:["Wind speed","سرعت باد"],outside_radiation_w_m2:["Solar radiation","تابش خورشیدی"],
 ppfd_umol_m2_s:["Indoor light","نور داخل گلخانه"],illuminance_lux:["Indoor light","نور داخل گلخانه"],outside_illuminance_lux:["Outdoor light","نور بیرون گلخانه"]
};
export function settingsLabel(i18n,key){return lex[key]?.[i18n.getLocale()==="fa"?1:0]||i18n.t("science."+key);}
const groupKeys=[
 ["temperature",["air_temp_c","outside_temp_c","leaf_temp_c","rootzone_temp_c"]],
 ["humidity",["rh_percent","outside_rh_percent","rootzone_vwc_percent"]],
 ["light",["ppfd_umol_m2_s","illuminance_lux","outside_ppfd_umol_m2_s","outside_illuminance_lux","outside_radiation_w_m2"]],
 ["gas",["co2_ppm","outside_co2_ppm","wind_m_s"]]
];
const limits={air_temp_c:[-40,70,.1],outside_temp_c:[-60,70,.1],leaf_temp_c:[-40,70,.1],rootzone_temp_c:[-40,70,.1],rh_percent:[0,100,1],outside_rh_percent:[0,100,1],rootzone_vwc_percent:[0,100,1],ppfd_umol_m2_s:[0,10000,10],outside_ppfd_umol_m2_s:[0,10000,10],illuminance_lux:[0,300000,100],outside_illuminance_lux:[0,300000,100],outside_radiation_w_m2:[0,2000,10],co2_ppm:[0,10000,10],outside_co2_ppm:[0,10000,10],wind_m_s:[0,150,.1]};
export function mountApprovedSettings({inputs,spectra,substrate,i18n}){
  const basic=q("climateContextPanel").querySelector(".climate-grid"), extra=q("climateExtraFields"), temp=q("climateFields");
  basic.classList.add("cs-grid");
  basic.insertBefore(substrate.closest("label"),q("climateTimestamp").closest("label"));
  const modeControls={};
  const lightPairs=[["inside","ppfd_umol_m2_s","illuminance_lux","indoor_light_spectrum"],["outside","outside_ppfd_umol_m2_s","outside_illuminance_lux","outdoor_light_spectrum"]];
  const unitLabels=[];
  for(const [group,keys] of groupKeys){
    let grid=temp;
    if(group!=="temperature"){
      const section=document.createElement("section"), heading=document.createElement("h3");
      section.className="climate-card cs-group";section.dataset.csGroup=group;heading.dataset.csLabel=group;
      grid=document.createElement("div");grid.className="climate-grid cs-grid";
      section.append(heading,grid);extra.append(section);
    }
    for(const key of keys){
      const f=inputs.get(key),label=f.input.closest("label");label.dataset.csField=key;
      const wrap=document.createElement("div");wrap.className="cs-stepper";
      const unit=document.createElement("small");unit.className="cs-unit";unit.textContent=f.unit;
      const [min,max,step]=limits[key];
      const control=sign=>{
        const b=document.createElement("button");b.type="button";b.textContent=sign<0?"−":"+";b.dataset.csStep=String(sign);
        b.setAttribute("aria-label",key+" "+(sign<0?"decrease":"increase"));
        b.addEventListener("click",()=>{
          const v=parseAssayInput(f.input.value);
          const next=Number.isFinite(v)?v+sign*step:Math.max(min,0);
          f.input.value=String(Math.round(Math.max(min,Math.min(max,next))*1000)/1000);
          f.input.dispatchEvent(new Event("input",{bubbles:true}));
        });
        return b;
      };
      wrap.append(control(-1),f.input,control(1));label.append(unit,wrap);grid.append(label);
      if(["rootzone_vwc_percent","outside_radiation_w_m2","wind_m_s"].includes(key))label.classList.add("cs-wide");
      unitLabels.push([key,f.title]);
    }
  }
  for(const [side,ppfd,lux,spectrum] of lightPairs){
    const first=inputs.get(ppfd).input.closest("label"), second=inputs.get(lux).input.closest("label");
    const select=document.createElement("select");select.className="cs-light-unit";select.id="climate-unit-"+side;select.setAttribute("aria-label",side+" light unit");
    for(const value of ["ppfd","lux"]){const option=document.createElement("option");option.value=value;option.textContent=value==="ppfd"?"PPFD":"Lux";select.append(option);}
    // The unit selector is a real independent control; inactive numeric representations are never submitted.
    const container=document.createElement("div");container.className="cs-light-mode";container.append(select);
    const spectrumLabel=spectra.get(spectrum).select.closest("label");spectrumLabel.dataset.csSpectrum=side;
    const pair=document.createElement("div");pair.className="cs-light-pair";first.before(pair);pair.append(container,first,second,spectrumLabel);modeControls[side]={select,first,second,spectrumLabel,ppfd,lux,spectrum};
  }
  function syncModes(){
    const reading=["readings","calculate"].includes(q("climateDetailPanel").dataset.navigationKey);
    if(!reading)return;
    for(const {select,first,second,spectrumLabel} of Object.values(modeControls)){
      const lux=select.value==="lux";
      first.hidden=lux;second.hidden=!lux;spectrumLabel.hidden=!lux;
    }
  }
  for(const {select} of Object.values(modeControls))select.addEventListener("change",syncModes);
  function localize(){
    document.querySelectorAll("#climateDetailPanel [data-cs-label]").forEach(node=>node.textContent=settingsLabel(i18n,node.dataset.csLabel));
    for(const [key,title] of unitLabels)title.textContent=settingsLabel(i18n,key);
  }
  function excluded(key){
    for(const {select,ppfd,lux,spectrum} of Object.values(modeControls)){
      if(select.value==="lux"&&key===ppfd)return true;
      if(select.value!=="lux"&&(key===lux||key===spectrum))return true;
    }
    return false;
  }
  function restoreModes(saved={}){for(const {select,ppfd,lux} of Object.values(modeControls)){select.value=saved?.[select.id] || (inputs.get(ppfd).input.value.trim()?"ppfd":inputs.get(lux).input.value.trim()?"lux":"ppfd");}syncModes();}
  const controls=Object.fromEntries(Object.values(modeControls).map(({select})=>[select.id,select]));
  localize();
  return {syncModes,localize,excluded,restoreModes,controls};
}
