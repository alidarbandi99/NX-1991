import { mountTransient, createTextElement as el, copyChildren, tableTextRows } from "../dom.js";
import { dateFormatter } from "../civil_day.js";
import { localeDirection } from "../../i18n/runtime.js";
import { fieldWalk } from "./atlas_scouting.js";
import { walkText } from "./atlas_walk_text.js";
import { downloadText } from "../download.js";


const directions=["nw","ne","sw","se"];
function addRows(report,result,t){
  const table=el("table"),head=el("thead"),header=el("tr"),body=el("tbody");
  for(const key of ["place","finding","task"]){
    const cell=el("th",t(key));
    cell.scope="col";
    header.append(cell);
  }
  head.append(header);
  for(const flag of ["pond","dry","thin","pale","moist"]){
    const places=directions.filter((_,i)=>result.zones[i].flags.includes(flag));
    if(!places.length)continue;
    const row=el("tr"),place=el("th",places.map(t).join(" · "));
    place.scope="row";
    row.dataset.walkFlag=flag;
    row.append(place,el("td",t(flag)),el("td",t(flag+"Do")));
    body.append(row);
  }
  table.append(head,body);
  report.append(table);
}

export function renderWalk(root,field,data,i18n){
  const locale=i18n.getLocale(), t=walkText(locale);
  const result=fieldWalk(data,field.use);
  const report=el("article");
  report.className="atlas-walk";
  report.dir=localeDirection(locale);
  report.dataset.walkState=result.state;
  const date=dateFormatter(locale,{dateStyle:"medium",timeZone:"UTC"});
  report.append(el("h3",t("title")+" · "+field.name),el("p",[field.crop,i18n.t("land."+field.use),
    t("date")+" "+date.format(new Date(data.scene.datetime))].filter(Boolean).join(" · ")));
  report.append(el("p",t(result.state)));
  report.firstElementChild.className="atlas-walk-print";
  if(result.state==="visit")addRows(report,result,t);
  if(result.partial)report.append(el("p",t("partial")));
  const actions=el("div");
  actions.className="land-actions";
  const print=el("button",i18n.t("science.climatePrint")),save=el("button",i18n.t("common.save")+" · TXT");
  print.type=save.type="button";
  print.onclick=()=>printWalk(report,i18n);
  save.onclick=()=>downloadText(walkSummary(report),"agrinest-nutrilab-atlas-"+data.scene.datetime.slice(0,10)+"-report.txt");
  actions.append(print,save);
  root.append(report,actions);
  const technical=el("details");
  technical.className="atlas-measurements";
  technical.append(el("summary",t("more")));
  root.append(technical);
  return technical;
}

function walkSummary(report) {
  const rows = Array.from(report.children).flatMap(node =>
    node.tagName === "TABLE" ? tableTextRows(node) : [node.textContent.trim()]);
  return ["Agrinest NutriLab", ...rows.filter(Boolean)].join("\n\n");
}

function printWalk(root, i18n) {
  const sheet = document.createElement("article");
  sheet.id = "atlasPrintableSheet";
  sheet.dir = localeDirection(i18n.getLocale());
  sheet.className = "lab-report-document atlas-report-document";
  copyChildren(root, sheet);
  const cleanup = mountTransient(sheet, window, "afterprint");
  try { window.print(); } catch (error) { cleanup(); throw error; }
}
