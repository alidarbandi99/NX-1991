import { byId as q } from "../element_lookup.js";
import { lightPairs } from "./climate_shared_context.js";
import { settingsLabel } from "./climate_v4_messages.js";
export { settingsLabel };
// Approved single-page settings. Reuse the existing input nodes and bank controls.
import { parseAssayInput,formatLocalizedNumber } from "../formatting.js";
import { createElement } from "../dom.js";
const groupKeys=[
 ["temperature",["air_temp_c","outside_temp_c","leaf_temp_c","rootzone_temp_c"]],
 ["humidity",["rh_percent","outside_rh_percent","rootzone_vwc_percent"]],
 ["light",["ppfd_umol_m2_s","illuminance_lux","outside_ppfd_umol_m2_s","outside_illuminance_lux","outside_radiation_w_m2"]],
 ["gas",["co2_ppm","outside_co2_ppm","wind_m_s"]]
];
export const limits={air_temp_c:[-40,70,.1],outside_temp_c:[-60,70,.1],leaf_temp_c:[-40,70,.1],rootzone_temp_c:[-40,70,.1],rh_percent:[0,100,1],outside_rh_percent:[0,100,1],rootzone_vwc_percent:[0,100,1],ppfd_umol_m2_s:[0,10000,10],outside_ppfd_umol_m2_s:[0,10000,10],illuminance_lux:[0,300000,100],outside_illuminance_lux:[0,300000,100],outside_radiation_w_m2:[0,2000,10],co2_ppm:[0,10000,10],outside_co2_ppm:[0,10000,10],wind_m_s:[0,150,.1]};
export function mountApprovedSettings({inputs,spectra,substrate,i18n,getBank}){
  const basic=q("climateContextPanel").querySelector(".climate-grid"), extra=q("climateExtraFields"), temp=q("climateFields");
  basic.classList.add("cs-grid");
  basic.insertBefore(substrate.closest("label"),q("climateTimestamp").closest("label"));
  const modeControls={};
  const unitLabels=[];
  const stepperLabels=[];
  for(const [group,keys] of groupKeys){
    let grid=temp;
    if(group!=="temperature"){
      const section=createElement("section"), heading=createElement("h3");
      section.className="climate-card cs-group";section.dataset.csGroup=group;heading.dataset.csLabel=group;
      grid=createElement("div");grid.className="climate-grid cs-grid";
      section.append(heading,grid);extra.append(section);
    }
    for(const key of keys){
      const f=inputs.get(key),label=f.input.closest("label");label.dataset.csField=key;
      const wrap=createElement("div");wrap.className="cs-stepper";
      const unit=createElement("small");unit.className="cs-unit";unit.textContent=f.unit;
      const [min,max,step]=limits[key];
      const control=sign=>{
        const b=createElement("button");b.type="button";b.textContent=sign<0?"−":"+";b.dataset.csStep=String(sign);
        stepperLabels.push({button:b,key,sign});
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
    const select=createElement("select");select.className="cs-light-unit";select.id="climate-unit-"+side;
    for(const value of ["ppfd","lux"]){const option=createElement("option");option.value=value;option.textContent=value==="ppfd"?"PPFD":"Lux";select.append(option);}
    // The unit selector is a real independent control; inactive numeric representations are never submitted.
    const container=createElement("div");container.className="cs-light-mode";const caption=createElement("span");caption.dataset.csLight=side;container.append(caption,select);
    const spectrumLabel=spectra.get(spectrum).select.closest("label");spectrumLabel.dataset.csSpectrum=side;
    const pair=createElement("div");pair.className="cs-light-pair";first.before(pair);pair.append(container,first,second,spectrumLabel);modeControls[side]={select,first,second,spectrumLabel,ppfd,lux,spectrum};
    const preview=createElement("output");
    preview.setAttribute("aria-live","polite");
    pair.append(preview);
    const update=()=>{
      preview.hidden=true;
      const value=parseAssayInput(inputs.get(lux).input.value);
      const factor=getBank()?.lux_per_ppfd?.[spectra.get(spectrum).select.value];
      preview.textContent="";
      if(preview.hidden||value==null)return;
      if(!Number.isFinite(factor)||factor<=0){preview.textContent=i18n.t("climate.ask.spectrum");return;}
      const flux=value/factor;
      preview.textContent=!Number.isFinite(flux)||flux<0||flux>10000||value>300000 ? i18n.t("science.invalid")
        : "PPFD ≈ "+formatLocalizedNumber(flux,i18n.getLocale(),{maximumFractionDigits:2})+" µmol m⁻² s⁻¹ · lux ÷ "+factor;
    };
    modeControls[side].update=update;
    inputs.get(lux).input.addEventListener("input",update);
    spectra.get(spectrum).select.addEventListener("change",update);
  }
  function syncModes(){
    const reading=["readings","calculate"].includes(q("climateDetailPanel").dataset.navigationKey);
    if(!reading)return;
    for(const {select,first,second,spectrumLabel,update} of Object.values(modeControls)){
      update();
      const lux=select.value==="lux";
      first.hidden=lux;second.hidden=!lux;spectrumLabel.hidden=!lux;
    }
  }
  for(const {select,ppfd,lux} of Object.values(modeControls))select.addEventListener("change",()=>{const destination=inputs.get(select.value==="lux"?lux:ppfd).input,source=inputs.get(select.value==="lux"?ppfd:lux).input;if(!destination.value.trim()&&source.value.trim())destination.value=source.value;syncModes();});
  function localize(){
    for(const mode of Object.values(modeControls))mode.update();
    for(const caption of document.querySelectorAll("[data-cs-light]"))caption.textContent=settingsLabel(i18n,caption.dataset.csLight==="inside"?"ppfd_umol_m2_s":"outside_ppfd_umol_m2_s");
    document.querySelectorAll("#climateDetailPanel [data-cs-label]").forEach(node=>node.textContent=settingsLabel(i18n,node.dataset.csLabel));
    for(const [key,title] of unitLabels)title.textContent=settingsLabel(i18n,key);
    for(const {button,key,sign} of stepperLabels)button.setAttribute("aria-label",i18n.t("climateUi.settings."+(sign<0?"decreaseField":"increaseField"),{field:settingsLabel(i18n,key)}));
    for(const {select,lux} of Object.values(modeControls))select.setAttribute("aria-label",i18n.t("climateUi.settings.lightUnit",{field:settingsLabel(i18n,lux)}));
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
