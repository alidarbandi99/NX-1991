import { labelsFor } from "../../i18n/runtime.js";
// Direct laboratory pages share the existing entry form, saved selection and interpretation.
import { renderSoilAssessment } from "./soil_lab_visuals.js";
export const textureKeys = new Set(["sand","silt","clay"]);
export const fertilityKeys = new Set(["OC","N_total","P","K","Zn","Fe","Cu","Mn"]);
export function soilDetailWords(locale) {
  const values=labelsFor(locale).soilDetailLabels;
  return Object.fromEntries(["texture","fertility","physical","empty","newTest","compare","choose","noMatch","nutrients","strict"].map((key,i)=>[key,values[i]]));
}
function node(tag,text,cls) {
  const el=document.createElement(tag);
  if(text!==undefined)el.textContent=text;
  if(cls)el.className=cls;
  return el;
}
function route(text,key,reset=false) {
  const button=node("button",text,"sl-detail-action");button.type="button";button.dataset.slGo=key;
  if(reset)button.dataset.slNew="true";
  return button;
}
function nutrientCard(row,{fa,t,name,displayNumber}) {
  const card=node("article",undefined,"sl-nutrient-result");
  card.dataset.rating=row.status;
  card.dataset.tone=row.toxicity_risk||["high","very_high","metal_above"].includes(row.status)?"high":
    ["low","very_low"].includes(row.status)?"low":row.status==="adequate"?"ok":"neutral";
  card.append(node("strong",fa?row.name_fa:name(row.key)),node("b",displayNumber(row.value)+" "+(row.unit==="mg/kg_dry_soil"?"mg/kg":row.unit)),node("small",fa?row.status_fa:t("rating_"+row.status)));
  return card;
}
export function renderFertilityDetails(root,report,options,labels) {
  root.replaceChildren(node("h3",labels.nutrients));
  const rows=(report?.laboratory_report?.rows||[]).filter(row=>fertilityKeys.has(row.key)||["N","OM","Ca","Mg","S","B","Mo","NO3_N","NH4_N"].includes(row.key));
  if(!rows.length){root.append(node("p",labels.fertility,"sl-detail-empty"));return;}
  const grid=node("div",undefined,"sl-nutrient-results");
  for(const row of rows)grid.append(nutrientCard(row,options));
  root.append(grid);
  const specialist=node("details",undefined,"sl-specialist-results");
  specialist.append(node("summary",labels.strict));
  renderSoilAssessment(specialist,report,options.t,options.displayNumber,options.name,"fertility");
  root.append(specialist);
}
function sampleButton(option,sample,select,t) {
  const card=node("button",undefined,"sl-history-sample");
  card.type="button";card.dataset.sampleIndex=option.value;card.setAttribute("aria-pressed",String(select.value===option.value));
  const meta=sample?.input?.sample_metadata||{};
  const depth=sample?.input?.sample_depth_cm;
  const details=[meta.field_id&&t("soilField")+": "+meta.field_id,meta.analysis_date&&t("soilAnalysisDate")+": "+meta.analysis_date,depth&&t("depth")+": "+depth.join("–")].filter(Boolean);
  card.append(node("strong",option.textContent),node("small",details.join(" · ")));
  card.addEventListener("click",()=>{
    select.value=option.value;
    select.dispatchEvent(new Event("change",{bubbles:true}));
    document.querySelector('#soilHistoryList [data-sample-index="'+option.value+'"]')?.focus({preventScroll:true});
  });
  return card;
}
export function renderSoilHistory(root,select,samples,labels,t) {
  const options=Array.from(select.options).filter(option=>option.value!=="");
  root.replaceChildren();
  const actions=node("div",undefined,"sl-history-actions");
  const compare=route(labels.compare,"compare");
  compare.disabled=(samples||[]).length<2;
  actions.append(route(labels.newTest,"analysis",true),compare);
  root.append(actions);
  if(!options.length){
    root.append(node("p",(samples||[]).length?labels.noMatch:labels.empty,"sl-detail-empty"));
    return;
  }
  root.append(node("p",labels.choose,"sl-detail-empty"));
  const list=node("div",undefined,"sl-history-cards");
  for(const option of options)list.append(sampleButton(option,samples?.[Number(option.value)],select,t));
  root.append(list);
}
