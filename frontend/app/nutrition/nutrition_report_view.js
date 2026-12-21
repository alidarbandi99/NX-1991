import { alignmentScale } from "./nutrition_report_format.js";
import { localeDirection } from "../../i18n/runtime.js";
import { createElement } from "../dom.js";
// Screen and export consume one structured report model; no independent arithmetic.
const el = (tag, text, cls) => createElement(tag, cls, text);
function renderTable(section) {
  const wrap=el("div",null,"nutrition-report-table-wrap");
  const table=el("table",null,"nutrition-report-table");
  if(section.key==="comparison")table.dataset.farmerNutrientComparison="";
  if(section.key==="comparisonSummary")table.dataset.farmerSummaryComparison="";
  if(section.key==="doses")table.dataset.farmerDoseSummary="";
  const isComparison=section.key==="comparison"||section.key==="comparisonSummary";
  const headers=section.displayHeaders||section.headers;
  const rows=section.displayRows||section.rows;
  const head=table.createTHead().insertRow();
  for(const label of headers){const th=el("th",label);th.scope="col";head.append(th);}
  const body=table.createTBody();
  for(const [index,values] of rows.entries()) {
    const row=body.insertRow(),meta=section.rowMeta?.[index];
    if(meta){row.dataset.materialName=meta.name;row.dataset.canonicalAmount=String(meta.amount);row.dataset.canonicalUnit=meta.unit;}
    values.forEach((value,i)=>{
      const cell=el(i===0&&isComparison?"th":"td",i===0&&!isComparison?null:value);
      if(i===0&&!isComparison){
        for(const [j,label] of String(value).split("\n").entries()){
          const line=el(j?"small":"span",label,"nutrition-material-line");
          line.dir="auto";
          cell.append(line);
        }
      }
      if(cell.tagName==="TH"){
        cell.scope="row";cell.dataset.ionSymbol=value;
        if(section.rowLabels?.[index]){
          cell.title=section.rowLabels[index];
          const label=el("small",section.rowLabels[index],"nutrition-ion-label");
          cell.append(label);
        }
      }
      if(i>0){cell.dir="ltr";cell.className="nutrition-report-number";cell.dataset.columnLabel=headers[i];}
      if(i===0&&!isComparison)cell.className="nutrition-report-material";
      if(i>0&&section.key==="comparisonSummary"&&i===3)cell.classList.add("nutrition-report-final");
      if(section.differenceKinds&&i===headers.length-1)cell.dataset.difference=section.differenceKinds[index];
      row.append(cell);
    });
  }
  wrap.append(table);
  return wrap;
}
export function renderFarmerReportSection(parent,section,locale) {
  const expandable=section.expandable||["warnings","science"].includes(section.key);
  const block=el(expandable?"details":"section",null,"nutrition-report-section");
  block.dir=localeDirection(locale);
  block.dataset.reportSection=section.key;
  if(section.scope)block.dataset.reportScope=section.scope;
  if(section.key==="control")block.dataset.reportDiagnostics="";
  block.append(el(expandable?"summary":"h4",section.title));
  if(expandable)block.open=section.key==="comparison";
  for(const line of section.leadLines||[])if(line)block.append(el("p",line,"nutrition-report-lead"));
  if(section.ratios){
    const chart=el("div",null,"nutrition-alignment");
    const scale = alignmentScale(section.ratios);
    for(const item of section.ratios){
      const row=el("div",null,"nutrition-alignment-row");
      const track=el("div",null,"nutrition-alignment-track");
      const fill=el("span",null,"nutrition-alignment-fill");
      const marker=el("span",null,"nutrition-alignment-marker");
      marker.style.insetInlineStart=`${100 * scale.target}%`;
      fill.style.width="0%";
      if(item.percent!==null){fill.style.width=`${100 * scale.fraction(item)}%`;fill.dataset.deviation=String(scale.deviation(item));}
      track.append(fill,marker);row.append(el("span",item.label,"nutrition-alignment-label"),track,el("span",item.display,"nutrition-alignment-value"));chart.append(row);
    }
    block.append(chart);
  }else if(section.headers&&section.rows?.length)block.append(renderTable(section));
  for(const line of section.lines||[])if(line)block.append(el("p",line));
  for(const child of section.children||[])renderFarmerReportSection(block,child,locale);
  parent.append(block);
}
export function renderFarmerDocument(root,doc,locale) {
  root.replaceChildren();
  root.dir=localeDirection(locale);
  root.lang=locale;
  // Keep the structured report accessible without changing any engine values.
  root.append(el("h3",doc.title));
  if(doc.statusTitle||doc.notices.length) {
    const notice=el("div",null,"nutrition-report-notice");
    notice.dataset.reportStatus=doc.status||"review";
    notice.setAttribute("role","status");
    if(doc.statusTitle)notice.append(el("strong",doc.statusTitle));
    for(const text of doc.notices)notice.append(el("p",text));
    root.append(notice);
  }
  root.append(el("p",doc.header?.length?doc.header.map(([label,value])=>label+": "+value).join(" · "):doc.context,"nutrition-report-context"));
  if(doc.expertNote)root.append(el("p",doc.expertNote,"nutrition-report-context"));
  for(const section of doc.sections)renderFarmerReportSection(root,section,locale);
  if(doc.status==="blocked"){
    const details=root.querySelector('[data-report-section="warnings"]');
    if(details)root.querySelector(".nutrition-report-notice").after(details);
  }
}

