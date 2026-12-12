// Display exact numerical bands from the existing soil engine; no second classifier.
import { soilAdvice } from "../i18n/soil_advice.js";
import { makeSoilTablePdf } from "./soil_report_pdf.js";

const ORDER = "EC pH OC N_total P K Zn Fe Cu Mn TNV sand silt clay".split(" ");
const LOW = new Set(["low", "very_low", "acidic", "borderline"]);
const TARGET = new Set(["adequate", "non_saline", "slightly_alkaline", "lime_low", "lime_medium", "medium", "adequate_or_higher", "metal_below"]);
const HIGH = new Set(["high", "very_high", "saline", "slight_salinity", "moderate_salinity", "strong_salinity", "extreme_salinity", "alkaline", "lime_high", "possible_toxicity", "metal_above"]);
const tone = row => row.toxicity_risk || HIGH.has(row.status) ? "high" : LOW.has(row.status) ? "low" : TARGET.has(row.status) ? "ok" : "neutral";
const symbol = {EC:"EC",pH:"pH",OC:"OC",OM:"OM",N_total:"N total",TNV:"TNV",P:"P",K:"K",Zn:"Zn",Fe:"Fe",Cu:"Cu",Mn:"Mn"};
const element = (tag, text, cls) => {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (cls) node.className = cls;
  return node;
};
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
  const table = element("table",undefined,"soil-lab-report-table");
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
    const status = (fa ? row.status_fa : t("rating_"+row.status)) + (row.toxicity_risk ? " · "+t("soilReportRisk") : "");
    tableRow(body,[parameter,displayNumber(row.value)+" "+row.unit,...limits,status],row);
  }
  const scroll = element("div",undefined,"sl-table-scroll");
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
export function renderSoilDocument(root, report, options) {
  const {fields,t}=options,lab=report.laboratory_report;
  root.classList.add("soil-report-document");
  root.replaceChildren(element("h2","Agrinest NutriLab","soil-doc-brand"),element("h3",t("soilReportTitle"),"soil-doc-title"));
  const header=element("section",undefined,"soil-doc-meta");
  for(const [label,value] of fields) {
    const field=element("p",undefined,"soil-doc-field");
    field.append(element("strong",label+": "),element("span",value||"—"));
    header.append(field);
  }
  root.append(header);
  renderTable(root,lab,options);
  root.append(element("h3",t("labSummary"),"soil-doc-heading"),element("p",interpretation(lab,options),"soil-doc-text"));
  if(lab.reference_convention==="royan_report_examples"&&(lab.rows.some(row=>row.method_assumed)||lab.texture_assumed))root.append(element("p",t("royanAssumption"),"soil-doc-note"));
  root.append(element("h3",t("recommendations"),"soil-doc-heading"));
  for(const item of advice(report,options))root.append(element("p",item,"soil-doc-advice"));
}
export function makeSoilDocumentPdf(root,rtl) {
  const blocks=Array.from(root.children,node=>{
    const table=node.querySelector("table");
    if(table)return {rows:Array.from(table.rows,row=>({cells:Array.from(row.cells,cell=>cell.textContent),tone:row.dataset.tone||"header"}))};
    return {text:node.classList.contains("soil-doc-meta")?Array.from(node.children,child=>child.textContent).join("\n"):node.textContent,heading:node.matches("h2,h3")};
  });
  return makeSoilTablePdf(blocks,rtl);
}
