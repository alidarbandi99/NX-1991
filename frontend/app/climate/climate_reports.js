import { formatRecordedTimestamp } from "../civil_day.js";
import { mountTransient, tableTextRows } from "../dom.js";
import { downloadBlob } from "../download.js";
import { copyText } from "../notifications.js";
import { localeDirection } from "../../i18n/runtime.js";
import { textReportPdf } from "./climate_report_pdf.js";
import { localReports } from "./report_archive.js";
import { climateText, settingsLabel } from "./climate_v4_messages.js";
import { reportFields, physicsFields } from "./climate_shared_context.js";
import { renderExpert } from "./climate_reading_view.js";

export function mountClimateReports({
  q, t, i18n, formatNumber, session, calculate, element, getDayReport, getSavedReport, getJournalRevision,
}) {
  let selectedReport = null;
  function scientificText(report) {
    const lines = report?.scientific_report?.pdf_lines_fa;
    return i18n.getLocale() === "fa" && Array.isArray(lines) && lines.length ? ["Agrinest NutriLab", formatRecordedTimestamp(report.reading.timestamp,i18n.getLocale()), report.reading.zone_id, ...lines].join("\n\n") : null;
  }
  function renderSimpleReport() {
    const dayReport = getDayReport();
    const savedDashboardReport = getSavedReport();
    const host=q("climateSimpleReportText");
    if(!host)return;
    const archive=q("climateReportArchive"), selected=archive.value;
    const stored=localReports.list(() => { q("climateSimpleStatus").textContent=i18n.t("errors.archiveUnreadable"); });
    archive.replaceChildren(new window.Option(settingsLabel(i18n,"current"),""),...stored.map((row,i)=>new window.Option(formatRecordedTimestamp(row.reading.timestamp,i18n.getLocale())+" · "+row.reading.zone_id,String(i))));
    archive.hidden=!stored.length;archive.value=selected;
    const archived=archive.value===""?null:stored[Number(archive.value)];
    const report=archived || session.report || savedDashboardReport;
    selectedReport = report;
    host.replaceChildren();
    if(!report){host.append(element("p",settingsLabel(i18n,"empty")));}
    else {

      const r=report.reading,p=report.physics;
      host.append(element("h3",climateText(i18n.getLocale(),"report")),element("p",formatRecordedTimestamp(r.timestamp,i18n.getLocale())+" · "+r.zone_id));
      function appendReadings(){
      if(i18n.getLocale()==="fa"&&report.farmer_advice_fa?.length){
        for(const paragraph of report.farmer_advice_fa)host.append(element("p",paragraph));
      }else{
      for(const [key,unit] of reportFields){
        if(Number.isFinite(r[key]))host.append(element("p",settingsLabel(i18n,key)+" · "+formatNumber(r[key])+" "+unit));
      }
      for(const [key,unit,digits] of physicsFields){
        if(Number.isFinite(p[key]))host.append(element("p",t(key)+" · "+formatNumber(p[key],digits)+" "+unit));
      }
      if(p.humidity_ratio_kg_kg_dry_air==null)host.append(element("p",t("humidityRatioPressureMissing")));
      for(const advice of report.decision_support?.advice||[])host.append(element("p",t(advice.code)));
      if(report.expert)renderExpert(report.expert,host,t,formatNumber,element);
      }
      }
      appendReadings();
      function appendSources(){
      const sources=new Map();
      for(const row of report.expert?.diagnoses||[])if(row.reference)sources.set(row.metric,row.reference);
      for(const [key,row] of Object.entries(r.reference_limits||{}))if(row.reference)sources.set(key,row.reference);
      if(r.leaf_vpd_target_reference)sources.set("leaf_vpd_kpa",r.leaf_vpd_target_reference);
      if(sources.size){host.append(element("h3",t("targetSource")));for(const [key,ref] of sources){const paragraph=element("p",t(key==="dli"?"lightDli":key)+" · "+ref);host.append(paragraph);}}
      }
      appendSources();
      if(i18n.getLocale()==="fa" && Array.isArray(report.scientific_report?.pdf_lines_fa)){
        const details=element("details");details.append(element("summary",climateText(i18n.getLocale(),"report")));
        for(const line of report.scientific_report.pdf_lines_fa)if(typeof line==="string"&&line.trim())details.append(element("p",line));
        host.append(details);
      }
      const daily=report.daily_light ?? (dayReport?.day===r.timestamp.slice(0,10)?dayReport:null);
      if(Number.isFinite(daily?.dli_mol_m2_day))host.append(element("p",i18n.t("climateUi.report.dailyLight", { value: formatNumber(daily.dli_mol_m2_day) })));
    }
    q("climateSimpleCopy").disabled=q("climateSimpleDownload").disabled=!archived&&!session.report&&!savedDashboardReport;
    q("climateSimpleSave").disabled=!!archived||!session.report;
  }
  q("climateReportArchive").addEventListener("change",renderSimpleReport);
  q("climateSimpleCopy").addEventListener("click",async()=>{
    if(q("climateSimpleCopy").disabled)return;
    try{await copyText(scientificText(selectedReport) ?? farmerReportText(q("climateSimpleReportText")),i18n.t("errors.copyFailed"));}catch(error){q("climateSimpleStatus").textContent=error.message;}
  });
  q("climateSimpleDownload").addEventListener("click",async()=>{
    if(q("climateSimpleDownload").disabled)return;
    const revision=session.revision;
    try{
      const blob=await textReportPdf(scientificText(selectedReport) ?? farmerReportText(q("climateSimpleReportText")),i18n.getLocale());
      if(revision!==session.revision)return;
      downloadBlob(blob, "agrinest-climate-report.pdf");
    }catch(error){q("climateSimpleStatus").textContent=error.message;}
  });
  q("climateSimpleSave").addEventListener("click",async()=>{
    if(!session.report)return;
    if(await calculate(true,true)){
      q("climateSimpleStatus").textContent=localReports.save(session.report)?settingsLabel(i18n,"saved"):i18n.t("errors.saveFailed");
      renderSimpleReport();
    }
    else q("climateSimpleStatus").textContent=q("climateStatus").textContent;
  });
  q("climatePrint").addEventListener("click", () => { if (session.report) printFarmerReport(q("climateResult"), i18n, scientificText(session.report)); });
  q("climateHistoryPrint").addEventListener("click", () => { if (getDayReport()?.entries.length) printFarmerReport(q("climateHistoryResult"), i18n); });
  function bindPdf(id,rootId,statusId,revisionNow) {
    const button=q(id);
    button.addEventListener("click",async()=>{
      if(button.disabled)return;
      const revision=revisionNow();button.disabled=true;
      try {
        const blob=await textReportPdf((id === "climatePdf" ? scientificText(session.report) : null) ?? farmerReportText(q(rootId)),i18n.getLocale());
        if(revision!==revisionNow())return;
        downloadBlob(blob, "agrinest-" + id + ".pdf");
      }catch(error){if(revision===revisionNow())q(statusId).textContent=error.message;}
      finally{if(revision===revisionNow())button.disabled=false;}
    });
  }
  bindPdf("climatePdf","climateResult","climateStatus",()=>session.revision);
  bindPdf("climateHistoryPdf","climateHistoryResult","climateHistoryStatus",getJournalRevision);
  return renderSimpleReport;
}

// Each tool supplies its current result at click time, never a cached report.
export async function copyClimatePanel(report, output, status, i18n, title = "") {
  if (!report) return;
  const heading = title ? title + "\n" : "";
  try {
    await copyText("Agrinest NutriLab\n" + heading + output.innerText, i18n.t("errors.copyFailed"));
  } catch (error) {
    status.textContent = error.message;
  }
}

function reportLines(node) {
  if (node.dataset?.reportExclude === "true") return [];
  if (node.tagName === "TABLE") return tableTextRows(node);
  if (node.tagName === "CANVAS" || node.tagName === "METER") return [];
  if (node.querySelector?.("table") || ["DIV","SECTION","ARTICLE","FIELDSET"].includes(node.tagName)) {
    return Array.from(node.childNodes).flatMap(child => child.nodeType === 1 ? reportLines(child) : [child.textContent.trim()]);
  }
  return [node.textContent.trim()];
}

export function farmerReportText(root) {
  return ["Agrinest NutriLab", ...Array.from(root.children).flatMap(reportLines).filter(Boolean)].join("\n\n");
}


export function printFarmerReport(root, i18n, scientific = null) {
  const sheet = document.createElement("pre");
  sheet.id = "climatePrintableSheet";
  sheet.dir = localeDirection(i18n.getLocale());
  sheet.textContent = scientific ?? farmerReportText(root);
  const cleanup = mountTransient(sheet, window, "afterprint");
  try { window.print(); } catch (error) { cleanup(); throw error; }
}
