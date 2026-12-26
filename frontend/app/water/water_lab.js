import { expertPanel } from "./private_expert.js";
import { bindCopyButton } from "../notifications.js";
import { workspaceRoutes } from "./routes.js";
// OWNER LAW — MODULE REMOVABILITY (AGENTS.md): every function must preserve other domains when this domain or its UI is physically removed. Cross-domain runtime coupling is forbidden; violations block acceptance.
import { numberFormatter } from "../formatting.js";
import { waterSamples } from "./archive.js";
import { createWaterLabMeasurements, resetWaterMeasurements } from "./water_lab_measurements.js";
import { createWaterLabHistory } from "./water_lab_history.js";
import { bindJsonTransfer, downloadBlob, downloadText, downloadJson } from "../download.js";
import { workspaceHelp } from "../workspace_help.js";
import { createLatestRequestGate } from "../../request_gate.js";
import { stiffChart, piperChart, usslChart } from "./water_lab_charts.js";
import { waterReportPdf } from "./water_report_pdf.js";
import { waterDocumentWords } from "./display_labels.js";
import { renderWaterDocument, waterText, printWater } from "./water_report_document.js";
import { storageGet, storageSet } from "../storage.js";
import { sampleId, identifySamples, saveSample, referenceScale } from "./water_lab_display.js";
import { phGuidance } from "./water_lab_ph.js";
import { svgNode } from "../graphics.js";
import { bindTabNavigation } from "../gestures.js";

const SETTINGS_KEY = "horticalc.waterLab.settings.v1";
const labels = {
  ECw: "EC", pH: "pH", TDS: "TDS", NO3_N: "NO₃–N", NH4_N: "NH₄–N",
  SAR: "SAR", RSC: "RSC", ECw_iran_historical: "EC (Iran)",
  hardness_calculated: "CaCO₃", SAR_calculated: "SAR", RSC_meq_L: "RSC",
};

function mountWaterLab({ api, i18n, onNavigate, onBack }) {
  const q = (name) => document.getElementById("waterLab" + name);
  const t = (key) => i18n.t("waterLab." + key);
  const gate = createLatestRequestGate();
  const output = q("Result");
  const saveText = q("ReportDownload");
  const printDocument = q("ReportPrint");
  const jsonButton = document.createElement("button");
  jsonButton.type = "button";
  jsonButton.className = saveText.className;
  jsonButton.textContent = "JSON";
  jsonButton.disabled = true;
  saveText.after(jsonButton);
  jsonButton.addEventListener("click", () => {
    if (report?.dissolved_mg_per_l && lastInput) downloadJson({
      schema: "water-assay-v1", sample: lastInput.id, date: lastInput.date,
      mg_per_l: report.dissolved_mg_per_l, kh_dkh: report.carbonate_hardness_dkh,
    }, "water-assay.json");
  });
  const copyButton=bindCopyButton(saveText,i18n,()=>waterText(output),()=>gate.current(),q("Status"));
  saveText.addEventListener("click", () => {
    if (!saveText.disabled) downloadText(waterText(output), "agrinest-nutrilab-waterLab-report.txt");
  });
  printDocument.addEventListener("click", () => {
    if (!printDocument.disabled) printWater(output, i18n);
  });
  const fields = new Map();
  let schema;
  let opening = false;
  let resetOnActivation = false;
  let report;
  let lastInput;
  let sampleDraft;
  let tab = "overview";
  const comparisonGate = createLatestRequestGate();
  let samples;
  let unreadable = false;
  try { samples = waterSamples.read(); }
  catch { samples = []; unreadable = true; }

  let activeId = null;
  let settings = storageGet(SETTINGS_KEY, {} ) || {};
  settings = { use: typeof settings.use === "string" ? settings.use : "unspecified", precision: [2,3,4].includes(settings.precision) ? settings.precision : 2 };
  const migrated = identifySamples(samples);
  const migrationFailed = samples.some((s,i)=>s.id !== migrated[i].id) && !waterSamples.tryWrite(migrated);
  samples = migrated;

  function node(tag, value) {
    const element = document.createElement(tag);
    if (value !== undefined) element.textContent = value;
    return element;
  }


  const tr = key => t("workspace." + key);
  function showTab(next, record = true) {
    if (record && onNavigate && next !== tab) { onNavigate(next); return; }
    if (next === tab && q("").dataset.activeWaterTab === next) return;
    tab = next;
    for (const panel of q("").querySelectorAll("[data-water-panel]")) panel.hidden = panel.dataset.waterPanel !== tab;
    for (const button of q("").querySelectorAll("[data-water-tab], [data-water-route]")) {
      if ((button.dataset.waterTab || button.dataset.waterRoute) === tab) button.setAttribute("aria-current","page");
      else button.removeAttribute("aria-current");
    }
    q("").dataset.activeWaterTab = next;
    workspaceHelp(q("").querySelector(".water-lab-tabs"), "water." + (next === "compare" ? "history" : next), i18n.getLocale());
    q("").closest(".workspace")?.scrollTo({top:0,behavior:"instant"});
    q("").closest(".app-shell")?.scrollTo({top:0,behavior:"instant"});
    document.scrollingElement?.scrollTo({top:0,behavior:"instant"});
    document.body.scrollTo({top:0,behavior:"instant"});
  }
  function card(root, title, value, note, graph) {
    const div = node("div"); div.className = "water-lab-card";
    div.append(node("span",title),node("strong",value));
    if(note) div.append(node("small",note));
    if(graph) div.append(graph);
    root.append(div);
  }
  function icon(name) {
    const svg=svgNode("svg", {});
    svg.setAttribute("viewBox","0 0 24 24");svg.setAttribute("class","wl-icon");svg.setAttribute("aria-hidden","true");
    svgNode("use",{href:"#"+name},svg);return svg;
  }
  function compact(value, digits=settings.precision) {
    return typeof value==="number"?numberFormatter(i18n.getLocale(),{maximumFractionDigits:digits,minimumFractionDigits:digits}).format(value):"—";
  }
  function metric(root,title,value,unit,kind,symbol,note) {
    const box=node("div");box.className="wl-metric wl-"+kind;
    const main=node("div");main.className="wl-metric-main";
    const emblem=node("span");emblem.className="wl-metric-icon";emblem.append(icon(symbol));
    const content=node("div");const reading=node("div");reading.className="wl-reading";
    reading.append(node("strong",value));if(unit)reading.append(node("small",unit));
    content.append(node("span",title),reading);main.append(emblem,content);box.append(main);
    if(note){const pill=node("small",note);pill.className="wl-pill";box.append(pill);}
    root.append(box);return box;
  }
  function stats() {
    const root=q("Stats");root.replaceChildren();
    const sources=new Set(samples.map(s=>s.sourceId || (s.source||"").trim().normalize("NFKC").toLowerCase()).filter(Boolean));
    const avg=key=>{const values=samples.map(s=>s.measurements?.[key]).filter(Number.isFinite);return {value:values.length?compact(values.reduce((a,b)=>a+b,0)/values.length):"—",count:values.length};};
    const ec=avg("ECw"),ph=avg("pH");
    metric(root,t("caption.samplesShort"),display(samples.length),"","blue","home-flask");
    metric(root,t("caption.sourcesShort"),display(sources.size),"","purple","home-map");
    metric(root,t("caption.avgEcShort"),ec.value,"dS/m","green","home-leaf").title="n = "+ec.count;
    metric(root,t("caption.avgPhShort"),ph.value,"","blue","home-drop").title="n = "+ph.count;
  }
  function iwqiText(a) {
    if (a.status==="exact") return display(a.value)+" / 100 · "+tr(a.class_lower);
    if (a.status==="bounded") return display(a.lower)+"–"+display(a.upper)+" / 100 · "+tr(a.class_lower)+" / "+tr(a.class_upper);
    return tr(a.status==="insufficient"?"missing":a.status);
  }
  function overviewCard(root,title,kind,info) {
    const box=node("article");box.className="wl-overview-card wl-"+kind;
    const head=node("div");head.className="wl-card-heading";head.append(node("h3",title));
    if(info){const detail=node("details");detail.className="wl-info";const toggle=node("summary","ⓘ");toggle.setAttribute("aria-label",t("caption.about")+title);detail.append(toggle,node("p",info));head.append(detail);}
    box.append(head);root.append(box);return box;
  }
  function gauge(a) {
    const svg=svgNode("svg", {});svg.setAttribute("viewBox","0 0 180 92");svg.setAttribute("class","wl-gauge");svg.setAttribute("role","img");svg.setAttribute("aria-label",a?iwqiText(a):tr("noSample"));
    const part=(tag,attrs,text)=>svgNode(tag,attrs,svg,text);
    const colors=["var(--ag-chart-water-iwqi-1)","var(--ag-chart-water-iwqi-2)","var(--ag-chart-water-iwqi-3)","var(--ag-chart-water-iwqi-4)","var(--ag-chart-water-iwqi-5)"], bands=[0,40,55,70,85,100];
    const point=v=>[90+73*Math.cos(Math.PI*(1-v/100)),82-73*Math.sin(Math.PI*(1-v/100))];
    for(let i=0;i<5;i++){const [x,y]=point(bands[i]),[x2,y2]=point(bands[i+1]);part("path",{d:`M${x} ${y} A73 73 0 0 1 ${x2} ${y2}`,fill:"none",stroke:colors[i],"stroke-width":13,"stroke-linecap":i===0||i===4?"round":"butt"});}
    if(a?.status==="exact"||a?.status==="bounded"){const vals=a.status==="exact"?[a.value]:[a.lower,a.upper];for(const v of vals){const [x,y]=point(Math.max(0,Math.min(100,v)));part("circle",{cx:x,cy:y,r:5,fill:"var(--ag-background)",stroke:"var(--ag-text)","stroke-width":2});}}
    const value=a?.status==="exact"?compact(a.value,1):a?.status==="bounded"?compact(a.lower,0)+"–"+compact(a.upper,0):"—";
    part("text",{x:90,y:65,"text-anchor":"middle","font-size":"var(--ag-type-size-25px)","font-weight":"var(--ag-type-weight-750)",fill:"var(--ag-text)"},value);return svg;
  }
  function renderQuality(summary,a) {
    const w=overviewCard(summary,t("caption.qualityTitle"),"quality",t("caption.qualityNote"));
    w.append(gauge(a?.iwqi));const quality=node("small",a?.iwqi.status==="exact"?tr(a.iwqi.class_lower):a?.iwqi.status==="bounded"?tr(a.iwqi.class_lower)+" / "+tr(a.iwqi.class_upper):a?iwqiText(a.iwqi):t("caption.awaitingSample"));quality.className="wl-quality-pill";quality.dataset.rated=a?.iwqi.status==="exact"?a.iwqi.class_lower:"unknown";w.append(quality);
  }
  function renderClassification(summary,a) {
    const c=overviewCard(summary,t("caption.classificationTitle"),"classification",t("caption.usslNote"));
    const code=node("strong",a?.ussl.classification||"—");code.className="wl-class-code";c.append(code);
    for(const [title,key,ic] of [[t("caption.saltHazard"),"salinity_class","home-drop"],[t("caption.sodiumHazard"),"sodium_class","home-layers"]]){const row=node("div");row.className="wl-hazard";const code=a?.ussl[key];const words=[t("caption.low"),t("caption.medium"),t("caption.high"),t("caption.veryHigh")];const pill=node("span",code?words[Number(code.slice(1))-1]+" ("+code+")":"—");pill.className="wl-pill";pill.dataset.hazard=a?.ussl[key]?.slice(1)||"unknown";row.append(icon(ic),node("span",title),pill);c.append(row);}
  }
  function renderIonCards(summary,a) {
    const ionCard=overviewCard(summary,t("caption.mainIons"),"ions");const tiles=node("div");tiles.className="wl-ion-tiles";
    for(const [key,label,color] of [["Ca","Ca²⁺","violet"],["Mg","Mg²⁺","cyan"],["Na","Na⁺","pink"],["K","K⁺","orange"],["HCO3","HCO₃⁻","lime"],["Cl","Cl⁻","teal"],["SO4","SO₄²⁻","blue"],["NO3","NO₃⁻","indigo"],["CO3","CO₃²⁻","teal"]]){const tile=node("div");tile.className="wl-ion wl-"+color;tile.append(node("span",label),node("strong",compact(a?.ions_meq_L?.[key])));tiles.append(tile);}ionCard.append(tiles);
    const stiff=overviewCard(summary,t("caption.stiffTitle"),"stiff",t("caption.missingIonNote"));
    const groups=a?.major_ion_groups;
    const plot=node("div");plot.className="wl-stiff-plot";
    plot.append(stiffChart(groups, v=>compact(v,0),true));
    if(!groups){const missing=node("span",t("caption.noMeasuredData"));missing.className="wl-stiff-empty";plot.append(missing);}
    const partial=report?.laboratory_report?.balance;
    const measuredBalance=groups?.major_ion_balance_percent??partial?.percent;
    const balance=node("p",t("caption.chargeBalance")+" · "+(Number.isFinite(measuredBalance)?compact(measuredBalance,1)+"%":"—"));
    if(partial&&!partial.complete)balance.append(node("small",waterDocumentWords(i18n.getLocale()).partial));
    balance.className="wl-stiff-balance";
    stiff.append(plot,balance);
  }
  function renderMetrics(summary,a) {
    const metrics=node("div");metrics.className="wl-metrics";summary.append(metrics);
    const measured=key=>report?.measurements.find(r=>r.key===key)?.value;
    const status=key=>{const item=report?.results.find(r=>r.key===key);return item?statusLabel(item.status):"—";};
    const alk=a?.alkalinity_meq_L;
    metric(metrics,"EC",compact(measured("ECw")),"dS/m","blue","home-climate",status("ECw"));
    metric(metrics,"pH",compact(measured("pH")),"","purple","home-flask",status("pH"));
    metric(metrics,"SAR",compact(a?.sar),"","green","home-layers",a?.ussl.sodium_class||"—");
    metric(metrics,t("caption.alkalinity"),compact(alk),"meq/L","blue","home-drop","—");
  }
  function renderSampleCard() {
    const root=q("SampleCard");root.replaceChildren(node("h3",t("caption.sampleInfo")));
    if(!lastInput){root.append(node("p",tr("noSample")));return;}
    const grid=node("dl");
    for(const [label,value] of [[t("caption.sampleId"),lastInput.id],[tr("sample"),lastInput.name],[tr("source"),lastInput.source],[tr("date"),lastInput.date],[t("caption.intendedUse"),t(lastInput.use)]]){
      grid.append(node("dt",label),node("dd",value||"—"));
    }
    root.append(grid);
  }
  function rangeGraphic(row) {
    const scale=referenceScale(row);if(!scale)return null;
    const root=node("div");root.className="wl-range";root.dir="ltr";root.dataset.reportExclude="true";
    const bar=node("div");bar.className="wl-range-track";
    for(const seg of scale.segments){const part=node("span");part.className="wl-range-"+seg.tone;part.style.left=seg.start+"%";part.style.width=(seg.end-seg.start)+"%";bar.append(part);}
    const marker=node("i");marker.style.left=scale.position+"%";bar.append(marker);
    const legend=node("small",display(scale.min)+" — "+display(scale.high)+" "+row.unit);root.append(bar,legend);
    root.setAttribute("role","img");root.setAttribute("aria-label",referenceRanges(row)+" · "+display(row.value)+" "+row.unit);return root;
  }
  function appendEvidence(root) {
    root.append(node("h3",t("caption.evidenceRanges")));
    if(!report.results.length){root.append(node("p",t(report.use==="hydroponic"?"hydroScope":"noRating")));return;}
    addTable([i18n.t("science.labElement"),i18n.t("science.value"),t("limits"),t("interpretation"),t("reference")],report.results.map(row=>{
      const range=node("div",referenceRanges(row));const graphic=rangeGraphic(row);if(graphic)range.append(graphic);
      const link=node("a",row.source);link.href=row.source;link.target="_blank";link.rel="noopener noreferrer";
      return [fieldLabel(row.key),display(row.value)+" "+row.unit,range,statusLabel(row.status),link];
    }),root);
  }
  function coloredGauge(title, value, unit, breaks, colors, note) {
    const svg=svgNode("svg", {});
    svg.setAttribute("viewBox","0 0 180 104");svg.setAttribute("class","wl-gauge wl-reading-dial");svg.setAttribute("role","img");
    svg.setAttribute("aria-label",title+" · "+compact(value)+" "+unit);
    const draw=(tag,attrs,text)=>svgNode(tag,attrs,svg,text);
    const low=breaks[0],high=breaks.at(-1),point=v=>{const angle=Math.PI*(1-(v-low)/(high-low));return [90+69*Math.cos(angle),82-69*Math.sin(angle)];};
    for(let i=0;i<colors.length;i++){const [x,y]=point(breaks[i]),[x2,y2]=point(breaks[i+1]);draw("path",{d:`M${x} ${y} A69 69 0 0 1 ${x2} ${y2}`,stroke:colors[i],fill:"none","stroke-width":12,"stroke-linecap":"butt"});}
    for(const v of breaks){const [x,y]=point(v);const tx=90+(x-90)*1.13,ty=82+(y-82)*1.13;draw("text",{x:tx,y:ty+3,"text-anchor":"middle","font-size":"var(--ag-type-size-7px)",fill:"var(--ag-muted)"},display(v));}
    if(Number.isFinite(value)){const [x,y]=point(Math.max(low,Math.min(high,value)));draw("line",{x1:90+(x-90)*.74,y1:82+(y-82)*.74,x2:x,y2:y,stroke:"var(--ag-cyan)","stroke-width":2});draw("circle",{cx:x,cy:y,r:5,fill:"var(--ag-cyan)",stroke:"var(--ag-text)","stroke-width":2});}
    draw("text",{x:90,y:70,"text-anchor":"middle","font-size":"var(--ag-type-size-23px)","font-weight":"var(--ag-type-weight-750)",fill:"var(--ag-text)"},compact(value));
    draw("text",{x:90,y:83,"text-anchor":"middle","font-size":"var(--ag-type-size-10px)",fill:"var(--ag-muted)"},unit);
    const root=node("div");root.append(svg);if(note){const pill=node("small",note);pill.className="wl-quality-pill";root.append(pill);}return root;
  }
  function syncCommands() {
    for(const button of q("").querySelectorAll("[data-water-requires-report]"))button.disabled=!report;
  }
  function sectionLink(root, key, label) {
    const button=node("button",label);button.type="button";button.className="wl-section-link";button.addEventListener("click",()=>key === "report" ? q("ReportPdf").click() : showTab(key));root.append(button);
  }
  function renderOverviewExtras(a) {
    const evidence=q("OverviewEvidence"),indices=q("OverviewIndices"),charts=q("OverviewCharts"),advice=q("OverviewAdvice");
    evidence.replaceChildren(node("h3",t("caption.keyAnalytes")));
    indices.replaceChildren(node("h3",tr("indices")));
    charts.replaceChildren(node("h3",t("caption.hydroDiagrams")));
    advice.replaceChildren(node("h3",tr("recommendation")));
    if(!a){for(const root of [evidence,indices,charts,advice])root.append(node("p",tr("noSample")));}
    else {
      const rows=report.results.filter(r=>["Ca","Mg","Na","K","Cl","B","HCO3","SO4","ECw","pH"].includes(r.key));
      if(rows.length)addTable([i18n.t("science.labElement"),i18n.t("science.value"),t("limits"),t("interpretation")],rows.map(row=>{const range=node("div",referenceRanges(row));const graphic=rangeGraphic(row);if(graphic)range.append(graphic);return [fieldLabel(row.key),display(row.value)+" "+row.unit,range,statusLabel(row.status)];}),evidence);
      else evidence.append(node("p",t(report.use==="hydroponic"?"hydroScope":"noRating")));
      const grid=node("div");grid.className="wl-index-grid";indices.append(grid);
      for(const [key,value] of Object.entries(a.indices))card(grid,tr(key),display(value),a.index_screening?.find(r=>r.key===key)?screeningText(a.index_screening.find(r=>r.key===key)):null);
      if(a.major_ion_groups)card(grid,tr("balance"),display(a.major_ion_groups.major_ion_balance_percent)+"%",balanceText(a.major_ion_groups.charge_balance));
      const graphGrid=node("div");graphGrid.className="wl-diagram-grid";charts.append(graphGrid);
      for(const [key,graph] of [["stiff",stiffChart(a.major_ion_groups,display)],["piper",piperChart(a.major_ion_groups)],["usslGraph",usslChart(a.ussl)]])card(graphGrid,tr(key),graph?"":tr("missing"),null,graph);
      advice.append(...guidance().map(x=>node("p",x)));
    }
    sectionLink(evidence,"ions",t("caption.allEvidence"));sectionLink(indices,"ions",t("caption.allRisks"));sectionLink(charts,"charts",t("caption.openCharts"));
    if(a)sectionLink(advice,"report",tr("viewReport"));
  }
  function guidance(forReport=false) {
    const a=report.analytics,notes=forReport?[]:[tr("independent")];
    const flagged=report.results.filter(r=>["moderate","severe","restriction","rsc_high","rsc_marginal","above_trace_max","trace_limit_unresolved"].includes(r.status));
    if(report.use==="hydroponic")notes.push(tr("hydroAdvice"));
    if(flagged.some(r=>r.key==="ECw"))notes.push(tr("salinityAdvice"));
    if(flagged.some(r=>["SAR","RSC","Na","infiltration"].includes(r.key))||a.index_screening?.some(r=>r.status!=="below"))notes.push(tr("sodiumAdvice"));
    if(flagged.some(r=>r.maximum!==undefined))notes.push(tr("traceAdvice"));
    if(a.clogging.some(r=>r.status!=="none"))notes.push(tr("clogAdvice"));
    const ph=report.measurements.find(r=>r.key==="pH")?.value;
    if(Number.isFinite(ph)&&ph>7.5)notes.push(t("caption.alkalineAdvice"));
    return notes;
  }
  function renderPanels() {
    const summary=q("Summary"),ions=q("Ions"),charts=q("Charts");
    for(const root of [summary,ions,charts])root.replaceChildren();
    q("ViewReport").disabled=!report;q("AnalysisReport").disabled=!report;
    const a=report?.analytics;
    q("CurrentSample").textContent=lastInput?lastInput.name||tr("sample"):t("caption.noSelection");
    renderSampleCard();

    renderQuality(summary,a);renderClassification(summary,a);renderIonCards(summary,a);renderMetrics(summary,a);
    const measured=key=>report?.measurements.find(r=>r.key===key)?.value;
    const reading=key=>report?.results.find(r=>r.key===key);
    const ec=measured("ECw"),ph=measured("pH"),sar=a?.sar,alk=a?.alkalinity_meq_L;
    const specs=[
      ["ec","EC",ec,"dS/m",[0,.25,.75,2.25,Math.max(3,Number.isFinite(ec)?ec:0)],["var(--ag-chart-water-ec-1)","var(--ag-chart-water-ec-2)","var(--ag-chart-water-ec-3)","var(--ag-chart-water-ec-4)"],reading("ECw")&&statusLabel(reading("ECw").status)],
      ["ph","pH",ph,"",[Math.min(5,Number.isFinite(ph)?ph:5),5.8,6.5,7.5,Math.max(9,Number.isFinite(ph)?ph:9)],["var(--ag-chart-water-ph-1)","var(--ag-chart-water-ph-2)","var(--ag-chart-water-ph-3)","var(--ag-chart-water-ph-4)"],Number.isFinite(ph)?({acidic:t("caption.reviewAcidity"),optimal:t("caption.managementTarget"),caution:t("caption.caution"),alkaline:t("caption.alkaline")})[phGuidance(String(ph))?.status]:null],
      ["sar","SAR",sar,"",[0,Math.max(30,Number.isFinite(sar)?sar:0)],["var(--ag-chart-water-reading-1)"],a?.ussl.sodium_class],
      ["alk",t("caption.alkalinity"),alk,"meq/L",[0,Math.max(10,Number.isFinite(alk)?alk:0)],["var(--ag-chart-water-reading-1)"],null]
    ];
    for(const [key,title,value,unit,breaks,colors,note] of specs){const box=overviewCard(summary,title,"reading-gauge");box.classList.add("wl-dial-"+key);box.append(coloredGauge(title,value,unit,breaks,colors,note));}
    renderOverviewExtras(a);syncCommands();
    if(!a){ions.append(node("p",tr("noSample")));for(const key of ["stiff","piper","usslGraph"])card(charts,tr(key),tr("noSample"));return; }
    ions.append(node("h3",tr("ionsTitle")));
    appendEvidence(ions);
    addTable([i18n.t("science.labElement"),"mg/L","meq/L"],Object.entries(a.ions_meq_L).map(([k,v])=>[fieldLabel(k),display(report.measurements.find(r=>r.key===k)?.value ?? "—"),display(v)]),ions);
    if(a.missing_major_ions.length) ions.append(node("p",tr("missingFields")+": "+a.missing_major_ions.join(", ")));
    for(const [key,value] of Object.entries(a.indices)) {const screening=a.index_screening?.find(row=>row.key===key);card(ions,tr(key),display(value),screening?screeningText(screening):null);}
    if(a.major_ion_groups) card(ions,tr("balance"),display(a.major_ion_groups.major_ion_balance_percent),balanceText(a.major_ion_groups.charge_balance));
    card(ions,tr("ussl"),a.ussl.classification||tr(a.ussl.status));
    for(const row of a.clogging)card(ions,tr("clogging")+" · "+fieldLabel(row.key),display(row.value),statusLabel(row.status));
    for(const [title,graph] of [["stiff",stiffChart(a.major_ion_groups,display)], ["piper",piperChart(a.major_ion_groups)], ["usslGraph",usslChart(a.ussl)]])card(charts,tr(title),graph?"":tr("missing"),null,graph);
  }
  function balanceText(row) {
    if(!row)return "";
    const state = row.status === "review" ? "balanceReview" : "balanceWithin";
    return tr("balanceScreen") + ": " + display(row.percent) + "% · " + tr(state) + " · " + row.included.join(", ");
  }
  function screeningText(row) {
    return tr("screening." + row.status) + " (" + display(row.threshold) + ")";
  }
  function localizedTabs() {
    const names={compare:tr("compare"),report:tr("report"),settings:t("caption.labSettings")};
    for(const button of q("").querySelectorAll("[data-water-tab], [data-water-route]"))button.textContent=names[button.dataset.waterTab||button.dataset.waterRoute]||tr(button.dataset.waterTab||button.dataset.waterRoute);
    q("EntrySampleTitle").textContent=t("caption.sampleInfo");
    q("HistorySearchLabel").textContent=t("caption.searchSamples");
    q("TrendSourceLabel").textContent=tr("source");
    q("TrendGroupLabel").textContent=t("caption.measuredTrend");
    q("TrendGroup").options[2].textContent=t("caption.ionsMg");
    for(const [id,key] of [["New","newTest"],["CompareOpen","compare"],["Compare","compare"],["ViewReport","viewReport"],["SourceLabel","source"],["DateLabel","date"],["CompareLabel","compareWith"],["ReportPdf","pdf"]]) q(id).textContent=tr(key);
    for(const [id,key] of [["Subtitle","caption.subtitle"],["AnalysisTitle","caption.newWaterTest"],["CompareTitle","caption.compareSamples"],["FirstLabel","caption.firstSample"],["ReportTitle","caption.scientificReport"],["AnalysisReport","caption.viewReport"]]) q(id).textContent=t(key);
    for(const [id,key] of [["SettingsOpenLabel","caption.labSettings"],["SettingsTitle","caption.labSettings"],["DefaultUseLabel","caption.defaultUse"],["PrecisionLabel","caption.precision"],["SettingsSave","caption.saveSettings"],["SampleIdLabel","caption.sampleId"]]) q(id).textContent=t(key);
    const settingsLabel=t("caption.labSettings");
    q("SettingsOpen").setAttribute("aria-label",settingsLabel);
    q("SettingsOpen").title=settingsLabel;
    for(const [id,symbol] of [["New","icon-recipe"],["CompareOpen","home-compare"],["ViewReport","home-reports"]])q(id).prepend(icon(symbol));
  }
  function compareReady() {q("Compare").disabled=q("FirstSample").value===""||q("CompareSample").value===""||q("FirstSample").value===q("CompareSample").value;}
  async function compareSamples() {
    const version=comparisonGate.reserve();
    const first=samples[q("FirstSample").value],second=samples[q("CompareSample").value];
    const root=q("Comparison");root.replaceChildren();
    if(!first||!second||first===second) {root.append(node("p",tr("noCompare")));return;}
    try {
      const results=await Promise.all([first,second].map(s=>api.postJson("/water-test/diagnose",{measurements:s.measurements,use:s.use},t("interpretError"))));
      if(!comparisonGate.isCurrent(version))return;
      const maps=results.map(r=>new Map([...r.measurements.map(x=>[x.key,x.value]),...Object.entries(r.analytics.indices),["SAR_calculated",r.analytics.sar],["RSC_meq_L",r.metrics.RSC_meq_L]]));
      const keys=new Set(maps.flatMap(m=>[...m.keys()]));
      addTable([tr("sample"),first.name,second.name,tr("difference")],[...keys].map(k=>{const a=maps[0].get(k),b=maps[1].get(k);return [fieldLabel(k),display(a),display(b),Number.isFinite(a)&&Number.isFinite(b)?display(b-a):"—"]; }),root);
      addTable([tr("sample"),first.name,second.name],[[tr("source"),first.source||tr("sourceUnknown"),second.source||tr("sourceUnknown")],[tr("date"),first.date||"—",second.date||"—"],[tr("iwqi"),...results.map(r=>iwqiText(r.analytics.iwqi))],[tr("ussl"),...results.map(r=>r.analytics.ussl.classification||"—")]],root);
    } catch(error) {if(comparisonGate.isCurrent(version))root.append(node("p",error.message));}
  }
  function fieldLabel(key) {
    if (["H2S","bacteria"].includes(key)) return tr(key);
    if (["magnesium_hazard_percent","kelly_ratio","sodium_percent_including_K","carbonate_alkalinity_as_CaCO3","reported_alkalinity_as_CaCO3","KH_as_CaCO3"].includes(key)) return tr(key);
    const localKey = "waterLab.field." + key;
    const local = i18n.t(localKey, {}, { optional: true });
    if (local !== localKey) return local;
    const ion = "element." + key;
    const label = i18n.t(ion, {}, { optional: true });
    return label === ion ? labels[key] || key : label;
  }

  function display(value) {
    return typeof value === "number"
      ? numberFormatter(i18n.getLocale(), { maximumSignificantDigits: 9 }).format(value)
      : value ?? "—";
  }

  function sampleOptions(selected = "") {
    comparisonGate.invalidate();
    q("Comparison").replaceChildren();
    q("Samples").replaceChildren(new window.Option(i18n.t("common.selectEmpty"), ""));
    samples.forEach((sample, index) => q("Samples").append(new window.Option(sample.name, String(index))));
    q("Samples").value = selected;
    const enabled = q("Samples").value !== "";
    q("Load").disabled = !enabled;
    q("Delete").disabled = !enabled;
    q("CompareSample").replaceChildren(...Array.from(q("Samples").options,o=>o.cloneNode(true)));
    q("FirstSample").replaceChildren(...Array.from(q("Samples").options,o=>o.cloneNode(true)));q("FirstSample").value=selected;
    q("CompareSample").value="";compareReady();stats();renderHistory();
  }

  const { renderHistoryTrend, renderHistory } = createWaterLabHistory({ q, t, tr, i18n, node, display, compact, icon, addTable, sampleOptions, getSamples: () => samples });
  function persist(next, selected) {
    let unchanged=false;
    try{unchanged=JSON.stringify(waterSamples.read())===JSON.stringify(samples);}
    catch{unreadable=true;}
    if (!unchanged || unreadable || !waterSamples.tryWrite(next)) {
      q("Status").textContent = i18n.t("errors.saveFailed");
      return;
    }
    samples = next;
    sampleOptions(selected);
    sampleDraft?.save();
    q("Status").textContent = i18n.t("science.labSaved");
  }

  function updatePhGuide() {
    const result = phGuidance(fields.get("pH")?.input.value);
    q("PhTitle").textContent = t("caption.phGuidance");
    q("PhOptimal").textContent = t("caption.phOptimal");
    q("PhCaution").textContent = t("caption.phCaution");
    q("PhAlkaline").textContent = t("caption.phAlkaline");
    q("PhNote").textContent = t("caption.phNote");
    const marker = q("PhMarker"), reading = q("PhReading");
    marker.hidden = !result;
    reading.dataset.status = result?.status || "unknown";
    if (!result) {
      reading.textContent = t("caption.phEnter");
      return;
    }
    marker.style.left = result.position + "%";
    const labels = {
      acidic: t("caption.reviewAcidity"),
      optimal: t("caption.phTarget"),
      caution: t("caption.caution"),
      alkaline: t("caption.phAlkalineAdvice"),
    };
    reading.textContent = "pH " + numberFormatter(i18n.getLocale(), {maximumFractionDigits: 8}).format(result.value) + " · " + labels[result.status] + (result.outsideScale ? t("caption.outsideScale") : "");
  }
  function updateProgress() {updatePhGuide();q("Progress").textContent=display([...fields.values()].filter(f=>f.input.value.trim()).length)+" / "+display(fields.size);}
  function invalidate() {
    updateProgress();
    gate.invalidate();
    report = undefined;
    lastInput = undefined;
    output.replaceChildren();
    sampleExport.disabled = copyButton.disabled = saveText.disabled = printDocument.disabled = true;
    jsonButton.disabled=true; q("ReportPdf").disabled=true;renderPanels();
    q("Status").textContent = "";
    q("Save").disabled = true;
    q("Interpret").disabled = !schema;syncCommands();
  }

  function addTable(headers, rows, root = output) {
    const wrap = node("div");
    wrap.className = "table-wrap";
    const table = node("table");
    const header = table.createTHead().insertRow();
    headers.forEach((text) => header.append(node("th", text)));
    const body = table.createTBody();
    for (const cells of rows) {
      const row = body.insertRow();
      for (const value of cells) {
        const cell = row.insertCell();
        if (value instanceof window.Node) cell.append(value);
        else cell.textContent = value;
      }
    }
    wrap.append(table);
    root.append(wrap);
  }

  function statusLabel(status) {
    const label = i18n.t("waterLab.status." + status, {}, { optional: true });
    return label === "waterLab.status." + status ? status : label;
  }

  function referenceRanges(row) {
    if (row.maximum !== undefined) return "≤ " + display(row.maximum) + " " + row.unit;
    if (row.usual_range) return row.usual_range.map(display).join("–") + " " + row.unit;
    let previous;
    return (row.bands || []).map((band) => {
      const lower = previous ? (previous.inclusive ? "> " : "≥ ") + display(previous.max) : "";
      const upper = band.max === null ? "" : (band.inclusive ? "≤ " : "< ") + display(band.max);
      previous = band;
      return statusLabel(band.status) + " · " + [lower, upper].filter(Boolean).join(" / ");
    }).join(" | ");
  }

  function render() {
    renderWaterDocument(output,report,lastInput,{
      i18n,t,tr,display,fieldLabel,statusLabel,referenceRanges,
      guidance:guidance(true),
    });
    renderPanels();
    sampleExport.disabled = copyButton.disabled = saveText.disabled = printDocument.disabled = false;
    expertPanel(output,report.private_expert,{measurements:lastInput.measurements,use:lastInput.use},api,i18n.getLocale(),samples.map(s=>({name:s.name||s.date,input:{measurements:s.measurements,use:s.use}})));
    jsonButton.disabled = !report?.dissolved_mg_per_l; q("ReportPdf").disabled = false;
    q("Save").disabled = false;syncCommands();
  }

  function refreshLocalized() {
    localizedTabs();sampleOptions(q("Samples").value);
    workspaceHelp(q("").querySelector(".water-lab-tabs"), "water." + (tab === "compare" ? "history" : tab), i18n.getLocale());
    for(const heading of q("Measurements").querySelectorAll("[data-water-group]")) heading.textContent=tr(heading.dataset.waterGroup);
    refreshMeasurementGroups();
    for (const [key, field] of fields) {
      const full = fieldLabel(key);
      const short = {ECw:"EC",pH:"pH",TDS:"TDS",Ca:"Ca",Mg:"Mg",Na:"Na",K:"K",Cl:"Cl",SO4:"SO₄",S:"S",NO3:"NO₃",NO3_N:"NO₃–N",NH4:"NH₄",NH4_N:"NH₄–N",PO4:"PO₄",P:"P",HCO3:"HCO₃",CO3:"CO₃",CaCO3:"CaCO₃",KH:"KH",SAR:"SAR",B:"B",Fe:"Fe",Mn:"Mn",Cu:"Cu",Zn:"Zn",Mo:"Mo",SiO2:"SiO₂"}[key];
      field.label.textContent = short || full;
      field.label.title = full;
      field.input.setAttribute("aria-label", full);
    }
    for (const select of [q("Use"),q("DefaultUse")])for (const option of select.options) option.textContent = t(option.value);
    updateProgress();if (report) render(); else renderPanels();
  }

  const { drawMeasurements, readMeasurements, refreshMeasurementGroups } = createWaterLabMeasurements({ q, t, tr, i18n, fields, node });
  async function activate() {
    if (schema || opening) return;
    opening = true;
    try {
      schema = await api.getJson("/water-test/schema", t("loadError"));
      drawMeasurements(schema);
      q("Use").replaceChildren(...schema.uses.map((use) => new window.Option(t(use), use)));
      q("Use").value = schema.uses.includes(settings.use)?settings.use:"unspecified";
      q("DefaultUse").replaceChildren(...Array.from(q("Use").options,o=>o.cloneNode(true)));
      q("DefaultUse").value=q("Use").value;
      q("Precision").value=String(settings.precision);
      sampleDraft = bindFormDraft("horticalc.waterLab.sampleDraft.v1", q("Form"), {
        id: q("SampleId"), name: q("Name"), labNumber:q("LabNumber"), labName:q("LabName"), fieldName:q("FieldName"), source: q("Source"), date: q("Date"), use: q("Use"),
        ...Object.fromEntries(Array.from(fields, ([key, field]) => [key, field.input])),
        ...Object.fromEntries(Array.from(fields).filter(([,field])=>field.unitSelect).map(([key,field])=>["unit_"+key,field.unitSelect])),
      }, { onFailure: () => { q("Status").textContent = i18n.t("errors.saveFailed"); } });
      if(resetOnActivation){resetOnActivation=false;q("Reset").click();}
      const rememberedId = q("SampleId").value;
      activeId = samples.some(sample => sample.id === rememberedId) ? rememberedId : null;
      q("SampleId").value = activeId || "—";
      q("Interpret").disabled = false;
      q("Status").textContent = "";
      refreshLocalized();
    } catch (error) {
      schema = undefined;
      q("Status").textContent = error.message;
    } finally {
      opening = false;
    }
  }

  q("Form").addEventListener("input", invalidate);
  q("Form").addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!schema) return;
    invalidate();
    const version = gate.reserve();
    const payload = readMeasurements();
    const name = q("Name").value.trim();
    q("Interpret").disabled = true;syncCommands();
    q("Status").textContent = t("working");
    try {
      const result = await api.postJson("/water-test/diagnose", payload, t("interpretError"));
      if (!gate.isCurrent(version)) return;
      const source=q("Source").value.trim(),date=q("Date").value;
      activeId ||= sampleId();q("SampleId").value=activeId;
      lastInput = { id:activeId, name, labNumber:q("LabNumber").value.trim(),labName:q("LabName").value.trim(),fieldName:q("FieldName").value.trim(), source, sourceId:source.normalize("NFKC").toLowerCase(), date, use:payload.use,
        measurements:Object.fromEntries(result.measurements.map(row=>[row.key,row.value])), reported_measurements:result.reported_measurements };
      report = result;

      render();
      q("Status").textContent = "";
    } catch (error) {
      if (gate.isCurrent(version)) q("Status").textContent = error.message;
    } finally {
      if (gate.isCurrent(version)) {q("Interpret").disabled = false;syncCommands();}
    }
  });
  q("Reset").addEventListener("click", () => {
    if(!schema || !sampleDraft) resetOnActivation=true;
    q("Form").reset();
    for(const key of ["Name","LabNumber","LabName","FieldName","Source","Date"])q(key).value="";
    resetWaterMeasurements(fields);
    refreshMeasurementGroups("standard");
    q("Use").value = schema?.uses.includes(settings.use)?settings.use:"unspecified";
    activeId=null;q("SampleId").value="—";
    sampleOptions();
    invalidate();
    sampleDraft?.save();
    if (!schema && !opening) void activate();
  });
  q("HistorySearch").addEventListener("input", renderHistory);
  q("TrendSource").addEventListener("change", renderHistoryTrend);
  q("TrendGroup").addEventListener("change", renderHistoryTrend);
  q("Samples").addEventListener("change", () => sampleOptions(q("Samples").value));
  q("Save").addEventListener("click", () => {
    if (!lastInput) return;
    if (!lastInput.name) {
      q("Status").textContent = i18n.t("errors.profileNameRequired");
      q("Name").focus();
      return;
    }
    const next=saveSample(samples,lastInput);persist(next,String(next.findIndex(s=>s.id===lastInput.id)));
  });
  const sampleExport=bindJsonTransfer(q("Load"),{
    i18n,filename:"water-sample.json",
    importKey:"science.labImportFile",exportKey:"science.labExportFile",
    version:()=>JSON.stringify([gate.current(), q("Samples").value]),
    read:()=>lastInput&&{schema:"agrinest.water.sample.v1",sample:lastInput},
    failed:()=>{q("Status").textContent=t("interpretError");},
    async receive(doc,current){
      const s=doc?.sample;
      if(doc?.schema!=="agrinest.water.sample.v1"||!schema||!schema.uses.includes(s?.use)||
        !s.measurements||typeof s.measurements!=="object"||Array.isArray(s.measurements)||
        !Object.keys(s.measurements).length)throw Error();
      const measurements={},units={};
      for(const [key,value] of Object.entries(s.measurements)){
        const field=fields.get(key);
        if(!field)throw Error();
        const raw=s.reported_measurements?.[key];
        const unit=raw?.unit??schema.measurements[key];
        if(unit!==schema.measurements[key]&&!(field.unitSelect&&unit==="meq/L"))throw Error();
        measurements[key]=raw?.value??value;
        if(field.unitSelect)units[key]=unit;
      }
      for(const key of ["name","labNumber","labName","fieldName","source","date"]){
        if(s[key]!=null&&(typeof s[key]!=="string"||s[key].length>256))throw Error();
      }
      const checked=await api.postJson("/water-test/diagnose",{measurements,units,use:s.use},t("interpretError"));
      if(!current())return;
      // Only restore values and units actually verified by the private API.
      loadSample({...s,name:s.name??"",id:sampleId(),
        measurements:Object.fromEntries(checked.measurements.map(row=>[row.key,row.value])),
        reported_measurements:checked.reported_measurements});
    }
  });
  sampleExport.disabled=true;
  q("Load").addEventListener("click", () => loadSample(samples[q("Samples").value]));
  function loadSample(sample){
    if (!schema || !sample) return;
    invalidate();
    showTab("analysis");
    refreshMeasurementGroups(null);
    activeId=sample.id;q("SampleId").value=activeId;
    q("Name").value = sample.name;
    q("LabNumber").value=sample.labNumber||"";q("LabName").value=sample.labName||"";q("FieldName").value=sample.fieldName||"";
    q("Source").value=sample.source||"";q("Date").value=sample.date||"";
    q("Use").value = sample.use;
    for (const [key, { input, unitSelect }] of fields) {
      const original=sample.reported_measurements?.[key];
      input.value=original?.value ?? sample.measurements[key] ?? "";
      if(unitSelect)unitSelect.value=original?.unit || schema.measurements[key];
    }
    sampleDraft?.save();
    q("Form").requestSubmit();
  }
  q("Delete").addEventListener("click", () => {
    const index = q("Samples").value;
    if (index !== "") persist(samples.filter((_, position) => String(position) !== index), "");
  });
  for(const button of q("").querySelectorAll("[data-water-tab], [data-water-route]")) button.addEventListener("click",()=>showTab(button.dataset.waterTab||button.dataset.waterRoute));
  q("New").addEventListener("click",()=>{q("Reset").click();showTab("analysis");q("Name").focus();});
  q("CompareOpen").addEventListener("click",()=>showTab("compare"));
  function comparisonChanged() {
    comparisonGate.invalidate();
    q("Comparison").replaceChildren();
    compareReady();
  }
  q("FirstSample").addEventListener("change",comparisonChanged);
  q("CompareSample").addEventListener("change",comparisonChanged);
  q("Compare").addEventListener("click",()=>void compareSamples());
  q("ViewReport").addEventListener("click",()=>q("ReportPdf").click());
  q("AnalysisReport").addEventListener("click",()=>q("ReportPdf").click());
  for(const button of q("").querySelectorAll("[data-water-back]"))button.addEventListener("click",()=>onBack ? onBack() : showTab("overview"));
  q("ReportPdf").addEventListener("click",async()=>{
    if(!report)return;const version=gate.reserve();q("ReportPdf").disabled=true;syncCommands();
    try {
      const blob=await waterReportPdf(output,i18n.getLocale());
      if(!gate.isCurrent(version))return;
      downloadBlob(blob, "agrinest-water-report.pdf");
    } catch {if(gate.isCurrent(version))q("Status").textContent=tr("pdfError");}
    finally {if(gate.isCurrent(version)){q("ReportPdf").disabled=false;syncCommands();}}
  });
  q("SettingsOpen").addEventListener("click",()=>showTab("settings"));
  q("SettingsSave").addEventListener("click",()=>{
    const use=q("DefaultUse").value, precision=Number(q("Precision").value);
    if(!schema?.uses.includes(use)||![2,3,4].includes(precision))return;
    const next={use,precision};
    if(!storageSet(SETTINGS_KEY,next)){q("Status").textContent=i18n.t("errors.saveFailed");return;}
    settings=next;stats();renderHistory();renderPanels();if(onBack)onBack();else showTab("overview");
  });
  refreshLocalized();showTab("overview", false);
  if(unreadable || migrationFailed)q("Status").textContent=i18n.t(unreadable ? "errors.archiveUnreadable" : "errors.saveFailed");
  return { activate, refreshLocalized, renderTab: next => showTab(next, false) };
}

export function register({ api, shell, i18n }) {
  const page = mountWaterLab({ api, i18n,
    onNavigate: detail => shell.show("water-lab", { detail, scroll: false }), onBack: () => shell.back("water-lab"),
  });
  i18n.onLocaleChange(() => page.refreshLocalized());
  bindTabNavigation(document.querySelector("#waterLab .water-lab-tabs"), "[data-water-tab]");
  return {
    layout(mode) { document.getElementById("waterLab")?.classList.toggle("is-hidden", mode !== "water-lab"); },
    routes: workspaceRoutes,
    view(view) { if (view === "water-lab") page.activate(); },
    detail(view, key) { if (view === "water-lab") page.renderTab(key); },
  };
}

// Keep provisional form text separate from saved samples and scientific results.
function bindFormDraft(key, root, controls, { onFailure = () => {} } = {}) {
  const fields = () => Object.entries(typeof controls === "function" ? controls() : controls);
  const saved = storageGet(key, null);
  let failed = false;

  function restore(name) {
    const field = fields().find(([key]) => key === name)?.[1];
    const value = saved?.[name];
    if (!field || typeof value !== "string") return;
    if (field.tagName === "SELECT" && !Array.from(field.options).some(option => option.value === value)) return;
    field.value = value;
  }

  function save() {
    const values = Object.fromEntries(fields().map(([name, input]) => [name, input.value]));
    const savedSuccessfully = storageSet(key, values);
    if (!savedSuccessfully && !failed) onFailure();
    failed = !savedSuccessfully;
  }

  for (const [name] of fields()) restore(name);
  function onEdit(event) {
    if (fields().some(([, input]) => input === event.target)) save();
  }
  root.addEventListener("input", onEdit);
  root.addEventListener("change", onEdit);
  return { restore, save };
}

