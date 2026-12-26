import {mountChat} from "./climate_online.js";
import { mountAssistant } from "./climate_assistant.js";
import { mountInsights } from "./climate_insights.js";
import { renderVpdLearning } from "./climate_sensors.js";
import { numberFormatter } from "../formatting.js";
import { renderExpert, appendExpertAction } from "./climate_reading_view.js";
import { createElement } from "../dom.js";
import { downloadBlob } from "../download.js";
import { copyClimatePanel, printFarmerReport, farmerReportText } from "./climate_reports.js";
import { textReportPdf } from "./climate_report_pdf.js";
import { cloudReports } from "./report_archive.js";
import { settingsLabel } from "./climate_v4_messages.js";
import { manualReadingContext } from "./climate_shared_context.js";
export function mountClimateCloud({ api, i18n, getReading, getLocalExpert, getLocalReport, getDay, getBank, getContext, getLearning, getDynamic, openReadings }) {
  const host = document.getElementById("climateCloudForm");
  const root=document.createElement("div");host.append(root);
  const advancedRoot=document.createElement("details");const advancedHeading=document.createElement("summary");advancedHeading.textContent=i18n.t("climate.ai.advanced");advancedHeading.dataset.i18n="climate.ai.advanced";advancedRoot.append(advancedHeading);document.getElementById("climateSimpleReport").append(advancedRoot);
  const insights = mountInsights({api,i18n,getLocalReport,getDay,getBank,getContext,root:advancedRoot});
  const assistant=mountAssistant({root,api,i18n,getLocalReport,getBank,getDynamic});
  const chat=mountChat(host,i18n,root,assistant,api);
  const resetInsights = ()=>{assistant.sync();insights.refresh();};
  const t = key => i18n.t("science." + key);
  const el = (tag, text) => createElement(tag, undefined, text || undefined);
  const labels = [];
  function translated(tag, key) {
    const node = el(tag, t(key));
    labels.push([node,key]);
    return node;
  }
  const provider = el("select");
  for (const [value,name] of [["both","cloudBoth"],["nemotron","cloudNemotron"],["gpt_oss","cloudGpt"]]) {
    const option = translated("option",name);
    option.value = value;
    provider.append(option);
  }

  const status = el("p");
  status.setAttribute("role","status");
  const output = el("div");
  let revision = 0, report = null, readingContext = null;
  const enter = translated("button","measurements");
  enter.type="button";
  enter.hidden=true;
  enter.addEventListener("click",openReadings);
  const run = translated("button","cloudAnalyze");
  const refresh = translated("button","cloudCheck");
  const copy = translated("button","lightCopy");
  const print = translated("button","climatePrint");
  const download=el("button",settingsLabel(i18n,"download")), save=el("button",settingsLabel(i18n,"save"));
  download.type=save.type="button"; download.dataset.clControl="download"; save.dataset.clControl="save";
  const archive=el("select"); archive.setAttribute("aria-label",settingsLabel(i18n,"savedReports"));
  const savedReports = () => cloudReports.list(() => { status.textContent=i18n.t("errors.archiveUnreadable"); });
  function refreshArchive(){const list=savedReports();archive.replaceChildren(new window.Option(settingsLabel(i18n,"current"),""),...list.map((row,i)=>new window.Option(row.saved_at,String(i))));archive.hidden=!list.length;}
  for (const [b,key] of [[run,"analyze"],[refresh,"check"],[copy,"copy"],[print,"print"]]) { b.type="button"; b.dataset.clControl=key; }
  output.className="cl-tool-results";
  let pending;
  function cancelCloud(){
    revision++;
    pending?.abort();
    pending=null;
    run.disabled=false;
  }
  function resetAnalysis() {
    cancelCloud();
    assistant.clear();
    insights.clear();
    archive.value="";
    report = null;
    readingContext = null;
    status.textContent = "";
    enter.hidden=true;
    output.replaceChildren();
    copy.disabled = print.disabled = download.disabled = save.disabled = true;
  }
  function invalidate(){chat.invalidate();resetAnalysis();}
  function render() {
    output.replaceChildren();
    if (!report) return;
    full.open=!report.local_only||Boolean(archive.value);
    const nf = numberFormatter(i18n.getLocale(),{maximumFractionDigits:3});
    if(i18n.getLocale()==="fa"&&report.farmer_advice_fa?.length){
      for(const paragraph of report.farmer_advice_fa)output.append(el("p",paragraph));
    }else if (report.local_expert) {
      renderExpert(report.local_expert, output, t, nf.format, el);
      if (report.local_expert.required_measurements.includes("leaf_temp_c")) output.append(el("p",t("leaf_missing")));
    }
    renderVpdLearning(report.vpd_learning, output, t, nf);
    if (report.cloud_failed) output.append(el("p",t("cloud_unavailable")));
    else if (!report.local_only && !report.reviews.length && !report.local_expert?.actions.length) output.append(el("p",t("cloudNoActions")));
    for (const row of report.reviews) {
      output.append(el("h3",row.model));
      output.append(el("p",t("cloud_" + row.status)));
      if(i18n.getLocale()!=="fa"||!report.farmer_advice_fa?.length)for (const action of row.ranked_actions || []) appendExpertAction(output, action, t, nf.format, el);
    }
    if (report.agreement !== null) output.append(el("p",t(report.agreement ? "cloudAgree" : "cloudDisagree")));
    copy.disabled = print.disabled = download.disabled = save.disabled = false;
  }
  function showLocal(){
    assistant.open();
    if(getLocalReport()?.reading)insights.summarize();
    if(report)return;
    const local=getLocalReport?.();
    if(!local){status.textContent=t("cloudNeedReading");enter.hidden=false;return;}
    enter.hidden=true;
    report={vpd_learning:getLearning?.(local.reading),local_expert:local.expert,farmer_advice_fa:local.farmer_advice_fa,reviews:[],agreement:null,local_only:true};
    readingContext=manualReadingContext(local.reading);
    status.textContent=i18n.t("climateUi.report.localAnalysis");
    render();
  }
  refresh.addEventListener("click",async()=>{
    resetAnalysis();
    const ticket=revision, task=pending=new AbortController();
    const timer=setTimeout(()=>task.abort(),10000);
    try {
      const data=await api.getJson("/climate/cloud/capabilities",t("invalid"),{signal:task.signal});
      if (ticket!==revision) return;
      full.open=true;
      for (const row of Object.values(data.providers)) output.append(el("p",row.model + " · " +
        t(row.configured ? "cloudConfigured" : "cloud_not_configured")));
    } catch (error) {if (ticket===revision) status.textContent=task.signal.aborted?i18n.t("climate.ai.timeout"):error.message;}
    finally {clearTimeout(timer);if(pending===task)pending=null;}
  });
  run.addEventListener("click",async()=>{
    resetAnalysis();
    const reading=getReading();
    if (!reading) {status.textContent=t("cloudNeedReading");enter.hidden=false;return;}
    const ticket=revision,task=pending=new AbortController();
    const timer=setTimeout(()=>task.abort(),60000);
    run.disabled=true;
    try {
      const data=await api.postJson("/climate/cloud/analyze",{provider:provider.value,consent:true,reading},t("invalid"),{signal:task.signal});
      if (ticket!==revision) return;
      report=data;
      readingContext=manualReadingContext(reading);
      render();
    } catch (error) {
      if (ticket===revision) {
        status.textContent=task.signal.aborted?i18n.t("climate.ai.timeout"):error.message;
        const expert=getLocalExpert();
        if (expert) {
          report={local_expert:expert,farmer_advice_fa:getLocalReport?.()?.farmer_advice_fa,reviews:[],agreement:null,cloud_failed:true};
          readingContext=manualReadingContext(reading);
          render();
        }
      }
    }
    finally {clearTimeout(timer);if(pending===task){pending=null;run.disabled=false;}}
  });
  copy.addEventListener("click", () =>
    copyClimatePanel(report, output, status, i18n));
  print.addEventListener("click",()=>{if(report) printFarmerReport(output,i18n);});
  save.addEventListener("click",()=>{
    if(!report)return;
    const row={saved_at:new Date().toISOString(),report,readingContext};
    if(cloudReports.save(row)) {refreshArchive();status.textContent=settingsLabel(i18n,"saved");}
    else status.textContent=i18n.t("errors.saveFailed");
  });
  archive.addEventListener("change",()=>{
    if(!archive.value){invalidate();return;}
    const row=savedReports()[Number(archive.value)];
    if(row){cancelCloud();chat.invalidate();assistant.clear();insights.clear();report=row.report;readingContext=row.readingContext;render();}
  });
  download.addEventListener("click",async()=>{
    if(!report)return;
    const ticket=revision;
    try{
      const blob=await textReportPdf(farmerReportText(output),i18n.getLocale());
      if(ticket!==revision)return;
      downloadBlob(blob, "agrinest-climate-ai-report.pdf");
    }catch(error){if(ticket===revision)status.textContent=error.message;}
  });
  provider.addEventListener("change",resetAnalysis);
  const actions=el("div");actions.className="cl-tool-actions cs-report-actions";actions.append(copy,download,save);
  const request=el("div");request.className="cs-ai-request";request.append(translated("p","cloudNotice"),provider,refresh,run);
  print.hidden=false;
  const full=el("details"),more=el("summary",i18n.t("climate.ask.details"));
  more.dataset.i18n="climate.ask.details";
  full.append(more,output,actions,print);
  const advanced=el("details"),caption=el("summary",i18n.t("climate.ai.advanced"));
  caption.dataset.i18n="climate.ai.advanced";
  advanced.append(caption,request);
  advancedRoot.append(enter,status,full,archive);
  advancedRoot.append(advanced);
  refreshArchive();
  i18n.onLocaleChange(()=>{
    for (const [node,key] of labels) node.textContent=t(key);
    download.textContent=settingsLabel(i18n,"download");save.textContent=settingsLabel(i18n,"save");archive.setAttribute("aria-label",settingsLabel(i18n,"savedReports"));refreshArchive();
    if (report) render();
  });
  invalidate();
  return {cancel(){cancelCloud();chat.close();assistant.cancel();},invalidate,resetInsights,showLocal,place:action=>assistant.place(action),getReport:()=>report ? {...report,reading_context:readingContext} : null};
}
