import { mountTransient, copyChildren, tableTextRows, createTextElement as element } from "../dom.js";
import { localeDirection } from "../../i18n/runtime.js";
// Display exact numerical bands from the existing soil engine; no second classifier.
import { soilAdvice } from "./soil_advice.js";
export { makeSoilDocumentPdf } from "./soil_report_pdf.js";

const ORDER = "EC pH OC N_total P K Zn Fe Cu Mn TNV sand silt clay".split(" ");
const LOW = new Set(["low", "very_low", "acidic", "borderline"]);
const TARGET = new Set(["adequate", "non_saline", "slightly_alkaline", "lime_low", "lime_medium", "medium", "adequate_or_higher", "metal_below"]);
const HIGH = new Set(["high", "very_high", "saline", "slight_salinity", "moderate_salinity", "strong_salinity", "extreme_salinity", "alkaline", "lime_high", "possible_toxicity", "metal_above"]);
const tone = row => row.toxicity_risk || HIGH.has(row.status) ? "high" : LOW.has(row.status) ? "low" : TARGET.has(row.status) ? "ok" : "neutral";
const symbol = {EC:"EC",pH:"pH",OC:"OC",OM:"OM",N_total:"N total",TNV:"TNV",P:"P",K:"K",Zn:"Zn",Fe:"Fe",Cu:"Cu",Mn:"Mn"};
const bandGroup = status => LOW.has(status) ? 0 : TARGET.has(status) ? 1 : HIGH.has(status) ? 2 : -1;
export function limitColumns(bands, format, label) {
  const columns = [[], [], []];
  for (let i = 0; i < bands.length; i++) {
    const b = bands[i], previous = bands[i - 1];
    const column = bandGroup(b.status);
    if (column < 0) continue;
    const lower = previous ? (previous.inclusive ? "> " : "≥ ") + format(previous.upper) : "";
    const upper = b.upper === null ? "" : (b.inclusive ? "≤ " : "< ") + format(b.upper);
    const interval = [lower, upper].filter(Boolean).join(" · ");
    columns[column].push(interval + (["low","adequate","high"].includes(b.status) ? "" : " (" + label(b) + ")"));
  }
  return columns.map(entries => entries.join("\n") || "—");
}
function tableRow(table, values, row) {
  const tr = table.insertRow();
  tr.dataset.rating = row.status;
  tr.dataset.tone = tone(row);
  tr.dataset.element = row.key;
  for (const value of values) tr.insertCell().textContent = value;
}
function renderTable(root, lab, {t,fa,displayNumber,name}) {
  const table = element("table",undefined,"lab-report-table");
  const head = table.createTHead().insertRow();
  for (const key of ["parameter","soilReportValue","soilReportLow","soilReportTarget","soilReportHigh","labStatus"]) head.append(element("th",t(key)));
  const body = table.createTBody();
  const byKey = new Map(lab.rows.map(row => [row.key,row]));
  const keys = [...new Set([...ORDER, ...byKey.keys()])];
  for (const key of keys) {
    const row = byKey.get(key);
    if (!row) continue;
    const label = fa ? row.name_fa : name(key);
    const parameter = symbol[key] && symbol[key] !== label ? label + " (" + symbol[key] + ")" : label;
    const limits = limitColumns(row.bands,displayNumber,b => fa ? b.label_fa : t("rating_"+b.status));
    // Keep comparison signs and numbers in their mathematical reading order in RTL.
    const orderedLimits = fa ? limits.map(value => value.replace(/([<>≤≥]) ([^ ·\n(]+)/gu, "\u2066$1$2\u2069")) : limits;
    const status = (fa ? row.status_fa : t("rating_"+row.status)) + (row.toxicity_risk ? " · "+t("soilReportRisk") : "");
    tableRow(body,[parameter,displayNumber(row.value)+" "+(row.unit==="mg/kg_dry_soil"?t("drySoilUnit"):row.unit),...orderedLimits,status],row);
  }
  const scroll = element("div",undefined,"lab-table-scroll");
  scroll.append(table);
  root.append(scroll);
}
function interpretation(lab, {fa,t,name}) {
  if (fa) return lab.summary_fa || "—";
  const statuses = [...new Set(lab.rows.map(row => row.status))];
  const parts = statuses.map(status => t("rating_"+status)+": "+lab.rows.filter(row=>row.status===status).map(row=>name(row.key)).join(", "));
  if (lab.texture_code) parts.push(t("texture")+": "+t(lab.texture_code));
  return parts.join("; ")+".";
}
function advice(report, options) {
  const {fa,t,i18n,displayNumber,name} = options;
  const lab=report.laboratory_report;
  if (fa) return lab.recommendations_fa;
  const excluded=new Set(["adequate","measured","unknown","non_saline","slightly_alkaline","lime_low"]);
  const items=lab.rows.filter(row=>!excluded.has(row.status)||row.toxicity_risk).map(row=>name(row.key)+": "+soilAdvice(row,i18n.getLocale()));
  const limit=report.derived_metrics.crop_ece_threshold_ds_m,ec=lab.rows.find(row=>row.key==="EC");
  if(Number.isFinite(limit)&&ec&&ec.value>limit)items.unshift(t("cropSalinity")+" "+displayNumber(limit)+" dS/m");
  if(["sand","loamy_sand","sandy_loam"].includes(lab.texture_code))items.push(t("coarseAdvice"));
  return [...new Set(items)];
}
// Describe the selected laboratory convention without reclassifying the measurement.
function explainSoilFa(root,report,options){
  const text=(key, params)=>options.i18n.t("science.soilNarrative."+key,params);
  const lab=report.laboratory_report;
  const interpretations=new Map((report.expert_sections||[]).flatMap(section=>section.items||[]).map(item=>[item.code,item]));
  const index={EC:"ec",pH:"ph",TNV:"lime",OC:"organic",N_total:"nitrogen_reserve"};
  for(const key of ORDER){
    const row=lab.rows.find(item=>item.key===key);
    const item=interpretations.get(index[key]||"nutrient_"+key);
    if(!row||(!row.interpretation_fa&&!item?.meaning_fa))continue;
    const unit=row.unit==="mg/kg_dry_soil"?text("dryUnit"):row.unit==="pH"?"":row.unit;
    const reading=[options.displayNumber(row.value),unit].filter(Boolean).join(" ");
    const methodKey="science.method_"+row.method;
    const method=row.method_assumed?null:options.i18n.t(methodKey,{}, {optional:true});
    const label=method&&method!==methodKey?row.name_fa+" · "+method:row.name_fa;
    const heading=element("h3",label,"lab-doc-heading");
    root.append(heading,
      element("p",row.interpretation_fa || item.meaning_fa+" "+text("reading",{value:reading,rating:row.status_fa}),"lab-doc-text"));
  }
  const texture=interpretations.get("texture");
  if(lab.texture_fa&&texture?.meaning_fa)root.append(element("h3",text("textureTitle"),"lab-doc-heading"),
    element("p",text("textureReading",{texture:lab.texture_fa})+" "+texture.meaning_fa,"lab-doc-text"));
}
export function renderSoilDocument(root, report, options) {
  const {fields,t}=options,lab=report.laboratory_report;
  root.classList.add("lab-report-document", "soil-report-document");
  root.replaceChildren(element("h2","Agrinest NutriLab","lab-doc-brand"),element("h3",t("soilReportTitle"),"lab-doc-title"));
  const header=element("section",undefined,"lab-doc-meta");
  for(const [label,value] of fields.filter(([,value])=>value != null && String(value).trim())) {
    const field=element("p",undefined,"lab-doc-field");
    field.append(element("strong",label+": "),element("span",value||"—"));
    header.append(field);
  }
  if(header.children.length)root.append(header);
  renderTable(root,lab,options);
  if(options.fa)explainSoilFa(root,report,options);
  const summaryHeading=element("h3",t("labSummary"),"lab-doc-heading");
  root.append(summaryHeading,element("p",interpretation(lab,options),"lab-doc-text"));
  if(lab.reference_convention==="royan_report_examples"&&(lab.rows.some(row=>row.method_assumed)||lab.texture_assumed))root.append(element("p",t("royanAssumption"),"lab-doc-note"));
  root.append(element("h3",t("recommendations"),"lab-doc-heading"));
  for(const item of advice(report,options))root.append(element("p",item,"lab-doc-advice"));
}

export function soilText(root) {
  const sections = Array.from(root.children).flatMap(section => {
    if (section.dataset.reportExclude === "true") return [];
    const table = section.querySelector("table");
    if (table) return tableTextRows(table);
    if (section.matches("section,div")) return Array.from(section.childNodes, node => node.textContent.trim());
    return [section.textContent.trim()];
  });
  return ["Agrinest NutriLab", ...sections.filter(Boolean)].join("\n\n");
}

export function printSoil(root, i18n) {
  const sheet = document.createElement("article");
  sheet.id = "soilPrintableSheet";
  sheet.dir = localeDirection(i18n.getLocale());
  sheet.className = "lab-report-document soil-report-document";
  copyChildren(root, sheet);
  const cleanup = mountTransient(sheet, window, "afterprint");
  try { window.print(); } catch (error) { cleanup(); throw error; }
}

