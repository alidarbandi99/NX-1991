import { copyText } from "../notifications.js";
import { printFarmerReport, farmerReportText } from "../farmer_report.js";
import { makeWaterReportPdf } from "../water_lab_pdf.js";
import { storageGet, storageSet } from "../storage.js";
import { settingsLabel } from "./climate_approved_settings.js";
import { manualReadingContext } from "./climate_shared_context.js";
export function mountClimateCloud({ api, i18n, getReading, getLocalExpert, getLocalReport, openReadings }) {
  const root = document.getElementById("climateCloudForm");
  const t = key => i18n.t("science." + key);
  const el = (tag, text) => {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    return node;
  };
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
  const consent = el("input");
  consent.type = "checkbox";
  const label = el("label");
  label.append(consent, translated("span","cloudConsent"));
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
  const archiveKey="horticalc.climate.aiReports.v1";
  function refreshArchive(){const list=storageGet(archiveKey,[]);archive.replaceChildren(new window.Option(settingsLabel(i18n,"current"),""),...list.map((row,i)=>new window.Option(row.saved_at,String(i))));archive.hidden=!list.length;}
  for (const [b,key] of [[run,"analyze"],[refresh,"check"],[copy,"copy"],[print,"print"]]) { b.type="button"; b.dataset.clControl=key; }
  output.className="cl-tool-results";
  function invalidate() {
    archive.value="";
    revision++;
    report = null;
    readingContext = null;
    status.textContent = "";
    enter.hidden=true;
    output.replaceChildren();
    copy.disabled = print.disabled = download.disabled = save.disabled = true;
  }
  function appendAction(action, nf) {
    output.append(el("p",t("expert_" + action.code) + " · " + t(action.metric) + ": " +
      nf.format(action.current) + " → " + (action.relation === "greater_than" ? "> " : "") +
      nf.format(action.target) + " " + action.unit));
  }
  function renderLocal(expert, nf) {
    if (!expert) return;
    output.append(el("h3",t("expertTitle")));
    const contextLabels={crop:"crop",period:"expertPeriod",leaf_vpd_target:"targetClimate"};
    for (const key of expert.required_context || []) output.append(el("p",t(contextLabels[key])+" · "+t("none")));
    for (const key of expert.missing_documented_ranges || []) output.append(el("p",t(key)+" · "+t("climateMissingRange")));
    for (const row of expert.diagnoses) {
      output.append(el("p",t(row.metric) + ": " + nf.format(row.value) + " " + row.unit +
        " | " + t("expert_" + row.status) + " | " + nf.format(row.min) + "–" + nf.format(row.max)));
    }
    for (const action of expert.actions) appendAction(action, nf);
    if (expert.constraint_conflict) output.append(el("p",t("expertConflict")));
    if (expert.required_measurements.includes("leaf_temp_c")) output.append(el("p",t("leaf_missing")));
  }
  function render() {
    output.replaceChildren();
    if (!report) return;
    const nf = new Intl.NumberFormat(i18n.getLocale(),{maximumFractionDigits:3});
    if(i18n.getLocale()==="fa"&&report.farmer_advice_fa?.length){
      for(const paragraph of report.farmer_advice_fa)output.append(el("p",paragraph));
    }else renderLocal(report.local_expert, nf);
    if (report.cloud_failed) output.append(el("p",t("cloud_unavailable")));
    else if (!report.local_only && !report.reviews.length && !report.local_expert?.actions.length) output.append(el("p",t("cloudNoActions")));
    for (const row of report.reviews) {
      output.append(el("h3",row.model));
      output.append(el("p",t("cloud_" + row.status)));
      if(i18n.getLocale()!=="fa"||!report.farmer_advice_fa?.length)for (const action of row.ranked_actions || []) appendAction(action, nf);
    }
    if (report.agreement !== null) output.append(el("p",t(report.agreement ? "cloudAgree" : "cloudDisagree")));
    copy.disabled = print.disabled = download.disabled = save.disabled = false;
  }
  function showLocal(){
    if(report)return;
    const local=getLocalReport?.();
    if(!local){status.textContent=t("cloudNeedReading");enter.hidden=false;return;}
    report={local_expert:local.expert,farmer_advice_fa:local.farmer_advice_fa,reviews:[],agreement:null,local_only:true};
    readingContext=manualReadingContext(local.reading);
    status.textContent=i18n.getLocale()==="fa"?"تحلیل محلی موتور اقلیم؛ بررسی آنلاین اختیاری است.":"Local climate analysis; optional online review.";
    render();
  }
  refresh.addEventListener("click",async()=>{
    invalidate();
    const ticket=revision;
    try {
      const data=await api.getJson("/climate/cloud/capabilities",t("invalid"));
      if (ticket!==revision) return;
      for (const row of Object.values(data.providers)) output.append(el("p",row.model + " · " +
        t(row.configured ? "cloudConfigured" : "cloud_not_configured")));
    } catch (error) {if (ticket===revision) status.textContent=error.message;}
  });
  run.addEventListener("click",async()=>{
    invalidate();
    const reading=getReading();
    if (!reading) {status.textContent=t("cloudNeedReading");enter.hidden=false;return;}
    if (!consent.checked) {status.textContent=t("cloudNeedConsent");return;}
    const ticket=revision;
    run.disabled=true;
    try {
      const data=await api.postJson("/climate/cloud/analyze",{provider:provider.value,consent:true,reading},t("invalid"));
      if (ticket!==revision) return;
      report=data;
      readingContext=manualReadingContext(reading);
      render();
    } catch (error) {
      if (ticket===revision) {
        status.textContent=error.message;
        const expert=getLocalExpert();
        if (expert) {
          report={local_expert:expert,farmer_advice_fa:getLocalReport?.()?.farmer_advice_fa,reviews:[],agreement:null,cloud_failed:true};
          readingContext=manualReadingContext(reading);
          render();
        }
      }
    }
    finally {run.disabled=false;}
  });
  copy.addEventListener("click",async()=>{
    if (!report) return;
    try {await copyText("Agrinest NutriLab\n"+output.innerText, i18n.t("errors.copyFailed"));}
    catch (error) {status.textContent=error.message;}
  });
  print.addEventListener("click",()=>{if(report) printFarmerReport(output,i18n);});
  save.addEventListener("click",()=>{
    if(!report)return;
    const list=storageGet(archiveKey,[]);
    const row={saved_at:new Date().toISOString(),report,readingContext};
    if(storageSet(archiveKey,[row,...list].slice(0,30))) {refreshArchive();status.textContent=settingsLabel(i18n,"saved");}
    else status.textContent=i18n.t("errors.saveFailed");
  });
  archive.addEventListener("change",()=>{
    if(!archive.value){invalidate();return;}
    const row=storageGet(archiveKey,[])[Number(archive.value)];
    if(row){revision++;report=row.report;readingContext=row.readingContext;render();}
  });
  download.addEventListener("click",async()=>{
    if(!report)return;
    const ticket=revision;
    try{
      const blob=await makeWaterReportPdf(farmerReportText(output),i18n.getLocale()==="fa");
      if(ticket!==revision)return;
      const url=window.URL.createObjectURL(blob),a=el("a");a.href=url;a.download="agrinest-climate-ai-report.pdf";a.click();
      window.setTimeout(()=>window.URL.revokeObjectURL(url),1000);
    }catch(error){status.textContent=error.message;}
  });
  provider.addEventListener("change",invalidate);
  consent.addEventListener("change",invalidate);
  const actions=el("div");actions.className="cl-tool-actions cs-report-actions";actions.append(copy,download,save);
  const request=el("div");request.className="cs-ai-request";request.append(translated("p","cloudNotice"),provider,label,refresh,run);
  print.hidden=true;
  root.append(request,archive,status,enter,output,actions,print);
  refreshArchive();
  i18n.onLocaleChange(()=>{
    for (const [node,key] of labels) node.textContent=t(key);
    download.textContent=settingsLabel(i18n,"download");save.textContent=settingsLabel(i18n,"save");refreshArchive();
    if (report) render();
  });
  invalidate();
  return {invalidate,showLocal,getReport:()=>report ? {...report,reading_context:readingContext} : null};
}
