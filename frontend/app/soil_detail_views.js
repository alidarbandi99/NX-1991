// Direct laboratory pages share the existing entry form, saved selection and interpretation.
import { renderSoilAssessment } from "./soil_lab_visuals.js";
export const textureKeys = new Set(["sand","silt","clay"]);
export const fertilityKeys = new Set(["OC","N_total","P","K","Zn","Fe","Cu","Mn"]);
const words = {
 en:["Enter sand, silt and clay percentages above; calculate to see the texture class.","Enter nutrient results above and calculate to see the ratings.","No physical assessment yet. Enter measured physical values and calculate.","No saved samples. Start a new soil test.","New soil test","Compare samples","Select a sample to restore or delete.","No matching samples.","Nutrient interpretation","Method-matched fertility assessment"],
 fa:["درصد شن، سیلت و رس را وارد و محاسبه کنید تا کلاس بافت مشخص شود.","مقادیر عناصر را وارد و محاسبه کنید تا وضعیت حاصلخیزی مشخص شود.","برای بررسی فیزیکی خاک، مقادیر اندازه‌گیری‌شده را وارد و محاسبه کنید.","آزمایشی ذخیره نشده است. یک آزمایش جدید ثبت کنید.","آزمایش جدید","مقایسه نمونه‌ها","نمونه‌ای را برای بازیابی یا حذف انتخاب کنید.","نمونه‌ای با این جست‌وجو یافت نشد.","تفسیر عناصر غذایی","ارزیابی تخصصی حاصلخیزی"],
 de:["Sand, Schluff und Ton eingeben und berechnen.","Nährstoffwerte eingeben und berechnen.","Physikalische Messwerte eingeben und berechnen.","Keine gespeicherten Proben.","Neue Bodenanalyse","Proben vergleichen","Probe zum Laden oder Löschen auswählen.","Keine passenden Proben.","Nährstoffbewertung","Methodengerechte Fruchtbarkeitsbewertung"],
 es:["Introduzca arena, limo y arcilla y calcule.","Introduzca los nutrientes y calcule.","Introduzca las medidas físicas y calcule.","No hay muestras guardadas.","Nuevo análisis","Comparar muestras","Seleccione una muestra para restaurar o eliminar.","No hay coincidencias.","Interpretación de nutrientes","Evaluación con métodos compatibles"],
 nl:["Voer zand, silt en klei in en bereken.","Voer nutriënten in en bereken.","Voer fysieke metingen in en bereken.","Geen opgeslagen monsters.","Nieuwe bodemtest","Monsters vergelijken","Selecteer een monster om te herstellen of verwijderen.","Geen overeenkomende monsters.","Nutriëntenbeoordeling","Methodegebonden vruchtbaarheid"],
 zh:["输入砂粒、粉粒和黏粒百分比并计算。","输入养分数据并计算。","输入实测物理数据并计算。","尚无保存的样品。","新建土壤检测","比较样品","选择样品以恢复或删除。","无匹配样品。","养分解读","方法匹配肥力评价"]
};
export function soilDetailWords(locale) {
  const values=words[locale]||words.en;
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
