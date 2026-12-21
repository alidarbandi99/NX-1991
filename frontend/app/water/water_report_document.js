import { mountTransient, copyChildren, tableTextRows, createTextElement as node } from "../dom.js";
import { localeDirection, labelsFor } from "../../i18n/runtime.js";
import { waterDocumentWords } from "./display_labels.js";

// Compact, printable laboratory report. All thresholds and classifications come from the API.
const good=new Set(["none","usual","non_saline","adequate","within_trace_max","rsc_low"]);
const caution=new Set(["moderate","low","acidic","alkaline","outside_usual","rsc_marginal","trace_limit_unresolved"]);
const bad=new Set(["severe","high","saline","restriction","above_trace_max","rsc_high"]);
const tone=status=>good.has(status)?"ok":caution.has(status)?"low":bad.has(status)?"high":"neutral";
function statusText(status,o){
 const codes={non_saline:"non_saline",saline:"saline",low:"low",adequate:"adequate",high:"high",acidic:"acidic",alkaline:"alkaline"};
 return codes[status]?o.i18n.t("science.rating_"+codes[status]):o.statusLabel(status);
}
function rangeCells(row,o){
 const cols=[[],[],[]];
 if(!row)return ["—","—","—"];
 if(row.maximum!==undefined)return ["—","≤ "+o.display(row.maximum)+" "+row.unit,"> "+o.display(row.maximum)+" "+row.unit];
 if(row.usual_range)return ["< "+o.display(row.usual_range[0]),row.usual_range.map(o.display).join("–")+" "+row.unit,"> "+o.display(row.usual_range[1])];
 for(let i=0;i<(row.bands||[]).length;i++){
  const band=row.bands[i],prev=row.bands[i-1];
  const index=good.has(band.status)?1:(bad.has(band.status)||band.status==="alkaline"||band.status==="above_trace_max")?2:0;
  const interval=[prev?(prev.inclusive?"> ":"≥ ")+o.display(prev.max):"",band.max===null?"":(band.inclusive?"≤ ":"< ")+o.display(band.max)].filter(Boolean).join(" · ");
  cols[index].push([interval,unitLabel(row.unit)].filter(Boolean).join(" "));
 }
 return cols.map(x=>x.join("\n")||"—");
}
function orderedRange(text,o){
 return localeDirection(o.i18n.getLocale())==="rtl"?text.replace(/([<>≤≥]) ([^ ·\n(]+)/gu,"\u2066$1$2\u2069"):text;
}
function calculated(value,o){return Number.isFinite(value)?new Intl.NumberFormat(o.i18n.getLocale(),{maximumSignificantDigits:5,useGrouping:false}).format(value):o.display(value);}
function unitLabel(unit){return unit==="ratio"?"":unit;}
function measuredValue(row,report,o){
 const original=report.reported_measurements?.[row.key];
 const primary=[o.display(original?.value??row.value),unitLabel(original?.unit||row.unit)].filter(Boolean).join(" ");
 const eq=report.analytics.ions_meq_L[row.key];
 if(!Number.isFinite(eq))return primary;
 return original?.unit==="meq/L"?primary+"\n"+calculated(row.value,o)+" "+row.unit:primary+"\n"+calculated(eq,o)+" meq/L";
}
function reportRows(report,o,labels){
 const byKey=new Map(report.results.map(r=>[r.key,r]));
 for(const r of report.laboratory_report?.rows||[])byKey.set(r.key,r);
 const rows=report.measurements.map(row=>({key:row.key,label:o.fieldLabel(row.key),value:measuredValue(row,report,o),rating:byKey.get(row.key)}));
 for(const key of ["Ca_Mg","SAR","RSC","ECw_iran_historical"]){
  const row=byKey.get(key);
  if(row&&!rows.some(r=>r.key===key))rows.push({key,label:key==="Ca_Mg"?labels.hardness:key==="SAR"?labels.sar:key==="ECw_iran_historical"?o.t("field.iranHistoricalEC"):o.fieldLabel(key),value:[calculated(row.value,o),unitLabel(row.unit)].filter(Boolean).join(" "),rating:row});
 }
 return rows;
}
function table(root,rows,o,labels){
 const el=node("table",undefined,"lab-report-table");
 const head=el.createTHead().insertRow();
 const headings = ["parameter","value","target","high"].map(key=>o.i18n.t("waterLab.report."+key));
 for(const heading of [headings[0],headings[1],labelsFor(o.i18n.getLocale()).waterAdvisory[0],headings[2],headings[3],o.t("interpretation")]) head.append(node("th",heading));
 const body=el.createTBody();
 for(const row of rows){
  const tr=body.insertRow(),status=row.rating?.status;
  tr.dataset.tone=tone(status);tr.dataset.element=row.key;
  const values=[row.label,row.value,...rangeCells(row.rating,o).map(value=>orderedRange(value,o)),status?statusText(status,o):labels.unrated];
  for(const value of values)tr.insertCell().textContent=value;
 }
 const wrap=node("div",undefined,"lab-table-scroll");wrap.append(el);root.append(wrap);
}
function royanAdvice(report,locale){
 const lab=report.laboratory_report;
 if(!lab?.reference||!lab.rows.length)return [];
 const words=labelsFor(locale).waterAdvisory, statuses=new Map(lab.rows.map(r=>[r.key,r.status]));
 const flagged=key=>["moderate","severe","low","high","saline","acidic","alkaline"].includes(statuses.get(key));
 const tests=[flagged("HCO3"),flagged("Na")||flagged("SAR"),statuses.get("Ca_Mg")==="low",flagged("Cl"),flagged("SO4"),flagged("ECw"),flagged("pH"),lab.balance?.status==="review"];
 const notes=tests.flatMap((flag,i)=>flag?[words[i+1]]:[]);
 return notes.length?notes:["ECw","pH","HCO3","Cl","SO4","Na","Ca_Mg","SAR"].every(key=>statuses.has(key))?[words[9]]:[];
}
// Explanatory copy only. Ratings, units and balances remain owned by the water API.
function explainWater(root,report,rows,o){
 const t=(key,params)=>o.i18n.t("waterLab.narrative."+key,params);
 const lang=o.i18n.getLocale(), lab=report.laboratory_report;
 const narrative=lang==="fa"?lab?.narrative_fa:null;
 const covered=new Set();
 if(narrative?.sections?.length){
  for(const section of narrative.sections){
   const row=rows.find(item=>item.key===section.key);
   const title=section.key==="balance"?waterDocumentWords(lang).balance:row?.label||o.fieldLabel(section.key);
   const heading=node("h3",title,"lab-doc-heading");
   root.append(heading,node("p",section.text,"lab-doc-text"));
   covered.add(section.key);
   if(section.key==="Ca_Mg"){covered.add("Ca");covered.add("Mg");}
  }
 }
 const details=[];
 for(const row of rows){
  if(covered.has(row.key))continue;
  const key="waterLab.meaning."+row.key;
  const meaning=o.i18n.t(key,{}, {optional:true});
  const rating=row.rating;
  const reading=row.value.split("\n")[0];
  const params={value:reading,rating:rating?statusText(rating.status,o):""};
  const result=t(rating?"rated":"measured",params);
  const limits=rating?orderedRange(o.referenceRanges?.(rating)||"",o):"";
  const heading=node("h3",row.label,"lab-doc-heading");
  const text=[meaning!==key?meaning:"",row.key==="ECw_iran_historical"?o.t("report.iranScope"):"",limits?o.t("limits")+": "+limits+".":"",result,!rating?o.t("noRating"):""].filter(Boolean).join(" ");
  root.append(heading,node("p",text,"lab-doc-text"));
  if(rating)details.push(t("detail",{label:row.label,...params}));
 }
 const additional=details.length?t("summary",{items:details.join(localeDirection(lang)==="rtl"?"؛ ":"; ")}):"";
 return [narrative?.summary,additional].filter(Boolean).join(" ")||null;
}
function summary(root,report,rows,o,labels){
 const lab=report.laboratory_report;
 const narrative=explainWater(root,report,rows,o);
 const parts=rows.filter(r=>r.rating).map(r=>r.label+": "+statusText(r.rating.status,o));
 const heading=node("h3",o.i18n.t("science.labSummary"),"lab-doc-heading");
 root.append(heading,node("p",narrative||(parts.length?parts.join(localeDirection(o.i18n.getLocale())==="rtl"?"؛ ":"; ")+".":o.t(report.use==="hydroponic"?"hydroScope":"noRating")),"lab-doc-text"));
 if(lab?.balance && !(o.i18n.getLocale()==="fa" && lab.narrative_fa?.sections?.some(section=>section.key==="balance"))){
  const b=lab.balance;
  root.append(node("p",labels.balance+": "+o.display(b.cations)+" / "+o.display(b.anions)+" meq/L · "+o.display(b.percent)+"%","lab-doc-text"));
  if(!b.complete)root.append(node("p",labels.partial,"lab-doc-note"));
 }
 if(lab?.reference)root.append(node("p",labels.scope,"lab-doc-note"));
}
export function renderWaterDocument(root,report,input,o){
 const labels=waterDocumentWords(o.i18n.getLocale());
 root.classList.add("lab-report-document", "water-report-document");
 root.replaceChildren(node("h2","Agrinest NutriLab","lab-doc-brand"),node("h3",labels.title,"lab-doc-title"));
 const meta=node("section",undefined,"lab-doc-meta");
 const fields=[[o.t("report.sampleName"),input.name],[o.t("report.labNumber"),input.labNumber],[o.t("report.labName"),input.labName],[o.t("report.fieldName"),input.fieldName],[o.tr("source"),input.source],[o.t("use"),input.use?o.t(input.use):""]];
 for(const [label,value] of fields.filter(([,value])=>value!=null&&String(value).trim())){const field=node("p",undefined,"lab-doc-field");field.append(node("strong",label+": "),node("span",value));meta.append(field);}
 if(meta.children.length)root.append(meta);
 const rows=reportRows(report,o,labels);
 if(report.laboratory_report?.reference)root.append(node("p",o.t("report.primaryReference"),"lab-doc-note"));
 else if(report.use==="hydroponic")root.append(node("p",o.t("hydroScope"),"lab-doc-note"));
 // The historical national salinity class is not a crop-specific suitability threshold.
 table(root,rows.filter(row=>row.key!=="ECw_iran_historical"),o,labels);summary(root,report,rows,o,labels);
 root.append(node("h3",o.i18n.t("science.recommendations"),"lab-doc-heading"));
 for(const advice of new Set(report.laboratory_report?.narrative_fa?.summary&&o.i18n.getLocale()==="fa"?o.guidance:[...royanAdvice(report,o.i18n.getLocale()),...o.guidance]))root.append(node("p",advice,"lab-doc-advice"));
 root.append(node("p",o.t("report.expertNote"),"lab-doc-advice"));
 if(report.conflicts.length)root.append(node("p",o.t("conflict")+" "+report.conflicts.map(o.fieldLabel).join(", "),"lab-doc-note"));
 if(report.results.some(r=>r.maximum!==undefined))root.append(node("p",o.t("traceScope"),"lab-doc-note"));
 const sources=[...new Set(report.results.map(r=>r.source).filter(Boolean))];
 if(sources.length)root.append(node("p",o.t("reference")+": "+sources.join(" · "),"lab-doc-note"));
}

export function waterText(root) {
  const lines = ["Agrinest NutriLab"];
  for (const child of root.children) {
    if (child.dataset.reportExclude === "true") continue;
    const table = child.querySelector("table");
    if (table) lines.push(...tableTextRows(table));
    else if (child.classList.contains("lab-doc-meta")) {
      for (const field of child.children) lines.push(field.textContent.trim());
    } else lines.push(child.textContent.trim());
  }
  return lines.filter(Boolean).join("\n\n");
}

export function printWater(root, i18n) {
  const sheet = document.createElement("article");
  sheet.id = "waterPrintableSheet";
  sheet.dir = localeDirection(i18n.getLocale());
  sheet.className = "lab-report-document water-report-document";
  copyChildren(root, sheet);
  const cleanup = mountTransient(sheet, window, "afterprint");
  try { window.print(); } catch (error) { cleanup(); throw error; }
}


