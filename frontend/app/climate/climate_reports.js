import { downloadBlob } from "../download.js";
import { copyText } from "../notifications.js";
import { localeDirection } from "../../i18n/runtime.js";
import { loadReportTypography } from "../typography.js";
import { downloadJson } from "../download.js";
import { localReports } from "./report_archive.js";
import { climateText, settingsLabel } from "./climate_v4_messages.js";
import { reportFields, physicsFields } from "./climate_shared_context.js";
import { renderExpert } from "./climate_reading_view.js";

export function mountClimateReports({
  q, t, i18n, formatNumber, session, calculate, element, getDayReport, getSavedReport, getJournalRevision,
}) {
  function renderSimpleReport() {
    const dayReport = getDayReport();
    const savedDashboardReport = getSavedReport();
    const host=q("climateSimpleReportText");
    if(!host)return;
    const archive=q("climateReportArchive"), selected=archive.value;
    const stored=localReports.list(() => { q("climateSimpleStatus").textContent=i18n.t("errors.archiveUnreadable"); });
    archive.replaceChildren(new window.Option(settingsLabel(i18n,"current"),""),...stored.map((row,i)=>new window.Option(row.reading.timestamp+" · "+row.reading.zone_id,String(i))));
    archive.hidden=!stored.length;archive.value=selected;
    const archived=archive.value===""?null:stored[Number(archive.value)];
    const report=archived || session.report || savedDashboardReport;
    host.replaceChildren();
    if(!report){host.append(element("p",settingsLabel(i18n,"empty")));}
    else {

      const r=report.reading,p=report.physics;
      host.append(element("h3",climateText(i18n.getLocale(),"report")),element("p",r.timestamp+" · "+r.zone_id));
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
      const daily=report.daily_light ?? (dayReport?.day===r.timestamp.slice(0,10)?dayReport:null);
      if(Number.isFinite(daily?.dli_mol_m2_day))host.append(element("p",i18n.t("climateUi.report.dailyLight", { value: formatNumber(daily.dli_mol_m2_day) })));
    }
    q("climateSimpleCopy").disabled=q("climateSimpleDownload").disabled=!archived&&!session.report&&!savedDashboardReport;
    q("climateSimpleSave").disabled=!!archived||!session.report;
  }
  q("climateReportArchive").addEventListener("change",renderSimpleReport);
  q("climateSimpleCopy").addEventListener("click",async()=>{
    if(q("climateSimpleCopy").disabled)return;
    try{await copyText(farmerReportText(q("climateSimpleReportText")),i18n.t("errors.copyFailed"));}catch(error){q("climateSimpleStatus").textContent=error.message;}
  });
  q("climateSimpleDownload").addEventListener("click",async()=>{
    if(q("climateSimpleDownload").disabled)return;
    const revision=session.revision;
    try{
      const blob=await textReportPdf(farmerReportText(q("climateSimpleReportText")),i18n.getLocale());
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
  q("climatePrint").addEventListener("click", () => { if (session.report) printFarmerReport(q("climateResult"), i18n); });
  q("climateHistoryPrint").addEventListener("click", () => { if (getDayReport()?.entries.length) printFarmerReport(q("climateHistoryResult"), i18n); });
  function bindPdf(id,rootId,statusId,revisionNow) {
    const button=q(id);
    button.addEventListener("click",async()=>{
      if(button.disabled)return;
      const revision=revisionNow();button.disabled=true;
      try {
        const blob=await textReportPdf(farmerReportText(q(rootId)),i18n.getLocale());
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

// Climate-owned offline PDF, print and report serialization.
const encoder = new globalThis.TextEncoder();
const bytes = s => encoder.encode(s);
function jpegPagesPdf(pages) {
  const chunks=[], offsets=[0]; let length=0;
  function append(value) { const data=typeof value==="string"?bytes(value):value;chunks.push(data);length+=data.length; }
  function object(id, parts) { offsets[id]=length;append(id+" 0 obj\n");for(const p of parts) append(p);append("\nendobj\n"); }
  append("%PDF-1.4\n");
  object(1,["<< /Type /Catalog /Pages 2 0 R >>"]);
  object(2,[`<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_,i)=>`${3+i*3} 0 R`).join(" ")}] >>`]);
  pages.forEach(({width,height,jpeg},i)=>{
    const id=3+i*3, code="q 595 0 0 842 0 0 cm /Im0 Do Q\n";
    object(id,[`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Im0 ${id+1} 0 R >> >> /Contents ${id+2} 0 R >>`]);
    object(id+1,[`<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`,jpeg,"\nendstream"]);
    object(id+2,[`<< /Length ${bytes(code).length} >>\nstream\n${code}endstream`]);
  });
  const xref=length;append(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);
  for(let i=1;i<offsets.length;i++) append(String(offsets[i]).padStart(10,"0")+" 00000 n \n");
  append(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(chunks,{type:"application/pdf"});
}

const pageWidth = 1240;
const pageHeight = 1754;

function paperPalette() {
  const style = window.getComputedStyle(document.documentElement);
  const color = name => {
    const value = style.getPropertyValue("--ag-paper-" + name).trim();
    if (!value) throw new Error("Missing report color: " + name);
    return value;
  };
  return Object.fromEntries([
    "background", "ink", "rule", "heading", "low", "low-bg", "high", "high-bg", "ok-bg",
    "neutral", "neutral-bg", "accent", "text", "band", "row",
  ].map(name => [name, color(name)]));
}

function createReportPage(paper) {
  const canvas = document.createElement("canvas");
  canvas.width = pageWidth;
  canvas.height = pageHeight;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, pageWidth, pageHeight);
  return ctx;
}

async function capturePage(ctx, quality) {
  const { canvas } = ctx;
  const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/jpeg", quality));
  if (!blob) throw new Error("PDF page rendering failed");
  return { width: canvas.width, height: canvas.height, jpeg: new Uint8Array(await blob.arrayBuffer()) };
}

function wrapParagraph(ctx, paragraph, max) {
  const lines = [];
  let line = "";
  for (const word of paragraph.split(/\s+/)) {
    const next = line ? line + " " + word : word;
    if (ctx.measureText(next).width <= max) { line = next; continue; }
    if (line) { lines.push(line); line = ""; }
    for (const char of word) {
      if (ctx.measureText(line + char).width > max) { lines.push(line); line = ""; }
      line += char;
    }
  }
  if (line) lines.push(line);
  return lines;
}

const width = pageWidth;
const height = pageHeight;
// Offline PDF export with Unicode shaping by the browser canvas. The text report
// remains available separately for searchable/copyable content.



async function makeTextPagesPdf(text,rtl,content) {
  const colors = paperPalette();
  const typography = await loadReportTypography(rtl);
  const margin=84,lineHeight=typography.lineHeight,pages=[];
  let ctx,y;
  function start() {
    ctx = createReportPage(colors.background);
    ctx.fillStyle=colors.accent;ctx.fillRect(margin,54,width-2*margin,5);
    ctx.fillStyle=colors.text;ctx.font=typography.body;ctx.direction=rtl?"rtl":"ltr";ctx.textAlign=rtl?"right":"left";y=112;
  }
  async function finish() {
    ctx.fillStyle=colors.accent;ctx.font=typography.pageNumber;ctx.textAlign="center";ctx.fillText(String(pages.length+1),width/2,height-50);
    pages.push(await capturePage(ctx, 0.93));
  }
  async function write(line) {
    if(y>height-margin-lineHeight) {await finish();start();}
    ctx.fillText(line,rtl?width-margin:margin,y);y+=lineHeight;
  }
  start();
  function band(title) {
    ctx.fillStyle=colors.accent;ctx.fillRect(margin,y-32,width-2*margin,52);
    ctx.fillStyle=colors.background;ctx.fillText(title,rtl?width-margin-16:margin+16,y+3,width-2*margin-32);
    ctx.fillStyle=colors.text;y+=60;
  }
  const blocks=content ?? text.split("\n");
  for(const para of blocks) {
    if(para.heading!=null) {
      if(y>height-margin-240){await finish();start();}
      y+=12;band(para.heading);continue;
    }
    if(para.cells) {
      const [leftCell,rightCell]=para.cells;
      const labels=leftCell.split("\n");
      if(y+labels.length*lineHeight+10>height-margin){await finish();start();band(para.scope);}
      ctx.fillStyle=para.header?colors.band:colors.row;
      ctx.fillRect(margin,y-28,width-2*margin,labels.length*lineHeight+6);
      ctx.fillStyle=colors.text;
      ctx.textAlign=rtl?"left":"right";
      ctx.fillText(rightCell,rtl?margin+14:width-margin-14,y,310);
      ctx.textAlign=rtl?"right":"left";
      for(const label of labels){
        ctx.direction=rtl&&/[\u0600-\u06ff]/u.test(label)?"rtl":"ltr";
        ctx.fillText(label,rtl?width-margin-14:margin+14,y,width-2*margin-360);
        y+=lineHeight;
      }
      ctx.direction=rtl?"rtl":"ltr";
      y+=10;continue;
    }
    if(!para.trim()) {y+=lineHeight/2;continue;}
    for (const line of wrapParagraph(ctx, para, width - 2 * margin)) await write(line);
  }
  await finish();return jpegPagesPdf(pages);
}

function reportLines(node) {
  if (node.dataset?.reportExclude === "true") return [];
  if (node.tagName === "TABLE") return [
    node.caption?.textContent.trim() || "",
    ...Array.from(node.rows, row => Array.from(row.cells, cell => cell.textContent.trim()).join(" | ")),
  ];
  if (node.tagName === "CANVAS" || node.tagName === "METER") return [];
  if (node.querySelector?.("table") || ["DIV","SECTION","ARTICLE","FIELDSET"].includes(node.tagName)) {
    return Array.from(node.childNodes).flatMap(child => child.nodeType === 1 ? reportLines(child) : [child.textContent.trim()]);
  }
  return [node.textContent.trim()];
}

export function farmerReportText(root) {
  return ["Agrinest NutriLab", ...Array.from(root.children).flatMap(reportLines).filter(Boolean)].join("\n\n");
}

export function printFarmerReport(root, i18n, structured = false) {
  const sheet = document.createElement(structured ? "article" : "pre");
  sheet.id = "sciencePrintableSheet";
  sheet.dir = localeDirection(i18n.getLocale());
  if (structured) {
    sheet.className = "lab-report-document";
    sheet.append(...Array.from(root.children, child => child.cloneNode(true)));
    for (const child of sheet.querySelectorAll("[id]")) child.removeAttribute("id");
  } else sheet.textContent = farmerReportText(root);
  document.getElementById(sheet.id)?.remove();
  document.body.append(sheet);
  const cleanup = () => sheet.remove();
  window.addEventListener("afterprint", cleanup, { once: true });
  try { window.print(); } catch (error) { cleanup(); throw error; }
}


function textReportPdf(text, locale) {
  return makeTextPagesPdf(text, localeDirection(locale) === "rtl");
}

export function exportClimateReport(value, filename) {
  if (value) downloadJson(value, filename);
}
