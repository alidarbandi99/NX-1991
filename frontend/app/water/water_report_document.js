import { mountTransient, copyChildren, tableTextRows, createTextElement as node } from "../dom.js";
import { localeDirection, labelsFor } from "../../i18n/runtime.js";
import { waterDocumentWords } from "./display_labels.js";
import { dateFormatter } from "../civil_day.js";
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
  const index=good.has(band.status)?1:bad.has(band.status)?2:0;
  const interval=[prev?(prev.inclusive?"> ":"≥ ")+o.display(prev.max):"",band.max===null?"":(band.inclusive?"≤ ":"< ")+o.display(band.max)].filter(Boolean).join(" · ");
  cols[index].push(interval+" "+row.unit);
 }
 return cols.map(x=>x.join("\n")||"—");
}
function measuredValue(row,report,o){
 const original=report.reported_measurements?.[row.key];
 const primary=o.display(original?.value??row.value)+" "+(original?.unit||row.unit);
 const eq=report.analytics.ions_meq_L[row.key];
 if(!Number.isFinite(eq))return primary;
 return original?.unit==="meq/L"?primary+"\n"+o.display(row.value)+" "+row.unit:primary+"\n"+o.display(eq)+" meq/L";
}
function reportRows(report,o,labels){
 const byKey=new Map(report.results.map(r=>[r.key,r]));
 for(const r of report.laboratory_report?.rows||[])byKey.set(r.key,r);
 const rows=report.measurements.map(row=>({key:row.key,label:o.fieldLabel(row.key),value:measuredValue(row,report,o),rating:byKey.get(row.key)}));
 for(const key of ["Ca_Mg","SAR","RSC","ECw_iran_historical"]){
  const row=byKey.get(key);
  if(row&&!rows.some(r=>r.key===key))rows.push({key,label:key==="Ca_Mg"?labels.hardness:key==="SAR"?labels.sar:o.fieldLabel(key),value:o.display(row.value)+" "+row.unit,rating:row});
 }
 return rows;
}
function table(root,rows,o,labels){
 const el=node("table",undefined,"lab-report-table");
 const head=el.createTHead().insertRow();
 for(const key of ["science.labElement","science.soilReportValue","science.soilReportLow","science.soilReportTarget","science.soilReportHigh","waterLab.interpretation"]){const heading=key==="science.soilReportLow"?(labelsFor(o.i18n.getLocale()).waterAdvisory)[0]:o.i18n.t(key);head.append(node("th",heading));}
 const body=el.createTBody();
 for(const row of rows){
  const tr=body.insertRow(),status=row.rating?.status;
  tr.dataset.tone=tone(status);tr.dataset.element=row.key;
  const values=[row.label,row.value,...rangeCells(row.rating,o),status?statusText(status,o):labels.unrated];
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
 return notes.length?notes:[words[9]];
}
// Explanatory copy only. Ratings, units and balances remain owned by the water API.
const meaningFa = {
 ECw:"هدایت الکتریکی نشان‌دهنده مقدار کل نمک‌های محلول است. حساسیت محصول و زهکشی خاک در ارزیابی اثر شوری اهمیت دارد.",
 pH:"این شاخص واکنش آب را نشان می‌دهد. برای بررسی نیاز به اصلاح آب، قلیائیت و بی‌کربنات را نیز باید در نظر گرفت.",
 HCO3:"بی‌کربنات در ظرفیت بافری آب نقش دارد و می‌تواند در حضور کلسیم و با افزایش پی‌اچ، زمینه رسوب در قطره‌چکان را فراهم کند.",
 Cl:"کلراید در محصولات حساس می‌تواند در حاشیه برگ تجمع یابد. روش آبیاری و امکان شست‌وشوی نمک در ناحیه ریشه مهم است.",
 SO4:"سولفات بخشی از گوگرد محلول و شوری آب را تأمین می‌کند. در برنامه تغذیه، سهم آب باید پیش از افزودن کود سولفاته محاسبه شود.",
 Ca:"کلسیم به پایداری ساختمان خاک کمک می‌کند. مقدار آن در کنار منیزیم و سدیم اهمیت دارد.",
 Mg:"منیزیم از اجزای کلروفیل است و همراه کلسیم در سختی آب نقش دارد.",
 Na:"اثر سدیم بر نفوذپذیری خاک به مقدار کلسیم و منیزیم، شوری و بافت خاک وابسته است.",
 Ca_Mg:"مجموع کلسیم و منیزیم برای ارزیابی سختی آب و مقایسه با سدیم به کار می‌رود.",
 SAR:"نسبت جذب سدیم، غلبه نسبی سدیم بر کلسیم و منیزیم را نشان می‌دهد. خطر افت نفوذ آب باید همراه با هدایت الکتریکی بررسی شود."
};
function explainWaterFa(root,report,rows,o){
 const rated=new Map((report.laboratory_report?.rows||[]).map(r=>[r.key,r]));
 const details=[];
 for(const row of rows){
  const meaning=meaningFa[row.key];
  if(!meaning)continue;
  const rating=rated.get(row.key);
  const reading=row.value.split("\n")[0];
  const result=rating?" در رده «"+statusText(rating.status,o)+"» قرار دارد.":" ثبت شده است.";
  const heading=node("h3",row.label,"lab-doc-heading");
  if(rows.length>=8 && (row.key==="ECw" || row.key==="Cl"))heading.dataset.reportBreak="before";
  root.append(heading,
    node("p",meaning+" مقدار این شاخص در نمونه حاضر "+reading+result,"lab-doc-text"));
  if(rating&&["ECw","pH","HCO3","Na","SAR"].includes(row.key))
   details.push(row.label+" برابر "+reading+" و در رده «"+statusText(rating.status,o)+"» است");
 }
 return details.length?"در آب آبیاری بررسی‌شده، "+details.join("؛ ")+".":null;
}
function summary(root,report,rows,o,labels){
 const lab=report.laboratory_report;
 const narrative=o.i18n.getLocale()==="fa"?explainWaterFa(root,report,rows,o):null;
 const parts=rows.filter(r=>r.rating).map(r=>r.label+": "+statusText(r.rating.status,o));
 const heading=node("h3",o.i18n.t("science.labSummary"),"lab-doc-heading");
 if(narrative && rows.length>=8)heading.dataset.reportBreak="before";
 root.append(heading,node("p",narrative||parts.join("؛ ")+".","lab-doc-text"));
 if(lab?.balance){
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
 const fields=[[o.tr("sample"),input.name],[o.t("caption.sampleId"),input.id],[o.tr("source"),input.source],[o.tr("date"),input.date],[o.i18n.t("science.soilIssueDate"),dateFormatter(o.i18n.getLocale()).format(o.reportDate)],[o.t("use"),o.t(input.use)]];
 for(const [label,value] of fields){const field=node("p",undefined,"lab-doc-field");field.append(node("strong",label+": "),node("span",value||"—"));meta.append(field);}
 root.append(meta);
 const rows=reportRows(report,o,labels);
 table(root,rows,o,labels);summary(root,report,rows,o,labels);
 root.append(node("h3",o.i18n.t("science.recommendations"),"lab-doc-heading"));
 for(const advice of new Set([...royanAdvice(report,o.i18n.getLocale()),...o.guidance]))root.append(node("p",advice,"lab-doc-advice"));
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
