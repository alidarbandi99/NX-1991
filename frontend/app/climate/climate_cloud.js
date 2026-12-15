import { copyText } from "../notifications.js";
import { printFarmerReport } from "../farmer_report.js";
import { manualReadingContext } from "./climate_shared_context.js";
export function mountClimateCloud({ api, i18n, getReading, getLocalExpert, openReadings }) {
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
  for (const [b,key] of [[run,"analyze"],[refresh,"check"],[copy,"copy"],[print,"print"]]) { b.type="button"; b.dataset.clControl=key; }
  output.className="cl-tool-results";
  function invalidate() {
    revision++;
    report = null;
    readingContext = null;
    status.textContent = "";
    enter.hidden=true;
    output.replaceChildren();
    copy.disabled = print.disabled = true;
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
    renderLocal(report.local_expert, nf);
    if (report.cloud_failed) output.append(el("p",t("cloud_unavailable")));
    else if (!report.reviews.length && !report.local_expert?.actions.length) output.append(el("p",t("cloudNoActions")));
    for (const row of report.reviews) {
      output.append(el("h3",row.model));
      output.append(el("p",t("cloud_" + row.status)));
      for (const action of row.ranked_actions || []) appendAction(action, nf);
    }
    if (report.agreement !== null) output.append(el("p",t(report.agreement ? "cloudAgree" : "cloudDisagree")));
    copy.disabled = print.disabled = false;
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
          report={local_expert:expert,reviews:[],agreement:null,cloud_failed:true};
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
  provider.addEventListener("change",invalidate);
  consent.addEventListener("change",invalidate);
  const actions=el("div");actions.className="cl-tool-actions";actions.append(refresh,run,copy,print);
  root.append(translated("p","cloudNotice"),provider,label,actions,status,enter,output);
  i18n.onLocaleChange(()=>{
    for (const [node,key] of labels) node.textContent=t(key);
    if (report) render();
  });
  invalidate();
  return {invalidate,getReport:()=>report ? {...report,reading_context:readingContext} : null};
}
