import { mountClimateQuickEdit } from "./climate_quick_edit.js";
import { allGrowingMediaChoices, cultivationOrStageLabel } from "../crop_profile_filters.js";
import { bindFormDraft, draftFields } from "../form_draft.js";
import { bindClimateOverview, renderClimateOverview, revealClimateControl, renderReferences, mountEquipment, selectClimateDetail } from "./climate_overview.js";
import { climateText, climateDetailText } from "./climate_v4_messages.js";
import { mountTargetPicker, selectedClimateReference } from "./climate_target_picker.js";
import { climateJournalPoints, renderClimateHistoryVisuals, renderClimateReferenceVisuals } from "./climate_visuals.js";
import { reportDial, reportVisuals } from "../report_visuals.js";
import { copyText } from "../notifications.js";
import { parseAssayInput } from "../formatting.js";
import { mountLightPlanner } from "./climate_light_planner.js";
import { mountClimateEngineering } from "./climate_engineering.js";
import { mountClimateCloud } from "./climate_cloud.js";
import { mountClimateSensors } from "./climate_sensors.js";
import { climateMeasurementFields as fields, collectClimateReports } from "./climate_shared_context.js";
import { createClimateSession } from "./climate_session.js";
import { mountApprovedSettings, settingsLabel } from "./climate_approved_settings.js";
import { storageGet, storageSet } from "../storage.js";
import { climateSampleReading, loadClimateSample } from "./climate_approved_dashboard.js";
import { printFarmerReport, farmerReportText } from "../farmer_report.js";
import { makeWaterReportPdf } from "../water_lab_pdf.js";



function element(tag, value) {
  const node = document.createElement(tag);
  if (value !== undefined) node.textContent = value;
  return node;
}

function localTime(date) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

function readingTime(value) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime()) || localTime(date) !== value) return null;
  const offset = -date.getTimezoneOffset();
  const hours = String(Math.floor(Math.abs(offset) / 60)).padStart(2, "0");
  const minutes = String(Math.abs(offset) % 60).padStart(2, "0");
  return `${value}:00${offset < 0 ? "-" : "+"}${hours}:${minutes}`;
}

function drawTimeline(canvas, entries, formatNumber) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const styles = window.getComputedStyle(canvas);
  const W = canvas.width;
  const H = canvas.height;
  const left = 44, right = W - 19, top = 16, bottom = H - 31;
  const series = [
    { key: "air_vpd_kpa", color: styles.getPropertyValue("--ag-cyan").trim() || styles.color },
    { key: "leaf_vpd_kpa", color: styles.getPropertyValue("--ag-green").trim() || styles.color },
  ];
  const plotted = series.map(({key,color}) => ({color,points:climateJournalPoints(entries,key,"physics")}));
  const values = plotted.flatMap(({points}) => points.map(({value})=>value));
  const low = Math.min(0, ...values), high = Math.max(1, ...values);
  const y = value => bottom - ((value - low) / (high - low)) * (bottom - top);
  const x = time => left + time * (right - left) / 1440;
  ctx.clearRect(0, 0, W, H);
  ctx.font = `13px ${styles.fontFamily}`;
  ctx.fillStyle = styles.color;
  ctx.strokeStyle = styles.getPropertyValue("--ag-border").trim() || styles.color;
  ctx.lineWidth = 1;
  for (const value of [low, (low + high) / 2, high]) {
    const row = y(value);
    ctx.beginPath();
    ctx.moveTo(left, row);
    ctx.lineTo(right, row);
    ctx.stroke();
    ctx.fillText(formatNumber(value, 1), 2, row + 4);
  }
  ctx.textAlign = "center";
  for (const hour of [0, 6, 12, 18, 24]) {
    ctx.fillText(`${String(hour).padStart(2, "0")}:00`, x(hour * 60), bottom + 21);
  }
  ctx.textAlign = "start";
  for (const { color, points } of plotted) {
    ctx.fillStyle = color;
    for (const { minute, value } of points) {
      ctx.beginPath();
      ctx.arc(x(minute), y(value), 4, 0, 2 * Math.PI);
      ctx.fill();
    }
  }
}

export function mountClimateWorkspace({ api, i18n, exportReport, onReading, onProfiles = () => {}, onNavigate, onBack }) {
  const q = id => document.getElementById(id);
  const t = key => i18n.t("science." + key);
  const inputs = new Map();
  const session = createClimateSession();
  let cloud;
  let onlineMode = false;
  let dayReport;
  let dashboardSample;
  let sampleRequested = false;
  let savedDashboardReport;
  let savedDashboardRevision = 0;
  let journalRevision = 0;
  let busy = false;
  let autoTimer;
  let referenceBank;
  let equipmentControls;
  let targetPicker;
  let lightPicker;
  let engineeringTools;
  let readingDraft;
  let settings;
  const draftKey = "horticalc.climate.readingDraft.v1";
  const exampleKey = "horticalc.climate.example.v1";
  const savedDraft = storageGet(draftKey,null);
  const firstVisit = !savedDraft;
  let exampleMode = storageGet(exampleKey,firstVisit);
  let sampleEnabled = exampleMode;
  const spectra = new Map(), rangeInputs = new Map();
  const substrate=element("select"), substrateTitle=element("span");
  substrate.id="climate-rootzone-substrate";
  substrate.setAttribute("aria-label","rootzone_substrate");
  const edit = mountClimateQuickEdit(i18n);
  const refreshOverview = () => {
    const draft = {zone_id:q("climateZone").value.trim()};
    for (const [key,{input}] of inputs) {
      if (exampleMode || settings?.excluded(key)) continue;
      const value = parseAssayInput(input.value);
      if (Number.isFinite(value)) draft[key] = value;
    }
    const editing = Number.isFinite(draft.air_temp_c) || Number.isFinite(draft.rh_percent);
    renderClimateOverview(session.report || (!editing ? savedDashboardReport : null), dayReport, i18n, selectedClimateReference(referenceBank), draft, sampleEnabled ? dashboardSample : null, lightPicker?.getReport());
    q("climateSettingsExample").hidden = !exampleMode || !["readings","calculate"].includes(q("climateDetailPanel").dataset.navigationKey);
    renderSimpleReport();
  };

  function renderSimpleReport() {
    const host=q("climateSimpleReportText");
    if(!host)return;
    const archive=q("climateReportArchive"), selected=archive.value;
    const stored=storageGet("horticalc.climate.savedReports.v1",[]);
    archive.replaceChildren(new window.Option(settingsLabel(i18n,"current"),""),...stored.map((row,i)=>new window.Option(row.reading.timestamp+" · "+row.reading.zone_id,String(i))));
    archive.hidden=!stored.length;archive.value=selected;
    const archived=archive.value===""?null:stored[Number(archive.value)];
    const report=archived || session.report || savedDashboardReport || (exampleMode ? dashboardSample?.report : null);
    host.replaceChildren();
    if(!report){host.append(element("p",settingsLabel(i18n,"empty")));}
    else {
      if(exampleMode&&!archived&&!session.report)host.append(element("p",settingsLabel(i18n,"example")));
      const r=report.reading,p=report.physics;
      host.append(element("h3",climateText(i18n.getLocale(),"report")),element("p",r.timestamp+" · "+r.zone_id));
      if(i18n.getLocale()==="fa"&&report.farmer_advice_fa?.length){
        for(const paragraph of report.farmer_advice_fa)host.append(element("p",paragraph));
      }else{
      for(const [key,unit] of fields.filter(([key])=>!key.startsWith("leaf_vpd_target_"))){
        if(Number.isFinite(r[key]))host.append(element("p",settingsLabel(i18n,key)+" · "+formatNumber(r[key])+" "+unit));
      }
      for(const [key,unit] of [["air_vpd_kpa","kPa"],["leaf_vpd_kpa","kPa"],["dewpoint_c","°C"]]){
        if(Number.isFinite(p[key]))host.append(element("p",t(key)+" · "+formatNumber(p[key])+" "+unit));
      }
      for(const advice of report.decision_support?.advice||[])host.append(element("p",t(advice.code)));
      }
      const daily=report.daily_light ?? (dayReport?.day===r.timestamp.slice(0,10)?dayReport:null);
      if(Number.isFinite(daily?.dli_mol_m2_day))host.append(element("p",(i18n.getLocale()==="fa"?"نور تجمعی روزانه بر اساس سوابق همان روز: ": "Daily light from the dated journal: ")+formatNumber(daily.dli_mol_m2_day)+" mol/m²/day"));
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
      const blob=await makeWaterReportPdf(farmerReportText(q("climateSimpleReportText")),i18n.getLocale()==="fa");
      if(revision!==session.revision)return;
      const url=window.URL.createObjectURL(blob),link=element("a");link.href=url;link.download="agrinest-climate-report.pdf";link.click();
      window.setTimeout(()=>window.URL.revokeObjectURL(url),1000);
    }catch(error){q("climateSimpleStatus").textContent=error.message;}
  });
  q("climateSimpleSave").addEventListener("click",async()=>{
    if(!session.report)return;
    if(await calculate(true,true)){
      const previous=storageGet("horticalc.climate.savedReports.v1",[]), report=session.report;
      const rows=[report,...previous.filter(row=>row.reading.timestamp!==report.reading.timestamp||row.reading.zone_id!==report.reading.zone_id||row.reading.station_id!==report.reading.station_id)].slice(0,30);
      q("climateSimpleStatus").textContent=storageSet("horticalc.climate.savedReports.v1",rows)?settingsLabel(i18n,"saved"):i18n.t("errors.saveFailed");
      renderSimpleReport();
    }
    else q("climateSimpleStatus").textContent=q("climateStatus").textContent;
  });
  function formatNumber(value, digits = 3) {
    return Number.isFinite(value)
      ? new Intl.NumberFormat(i18n.getLocale(), { maximumFractionDigits: digits }).format(value)
      : "—";
  }

  function clearOverview() {
    q("climateOverviewMetrics").replaceChildren(element("h3", t("readingContext")), element("p", t("measurements")));
  }

  function renderEmptyReport() {
    const message = element("p", climateText(i18n.getLocale(), "noReading"));
    message.id = "climateEmptyReport";
    message.className = "hint";
    const enter = element("button", climateText(i18n.getLocale(), "readings"));
    enter.type = "button";
    enter.addEventListener("click", () => openOverviewDetail("readings"));
    q("climateResult").replaceChildren(message, enter);
  }

  function clearReport() {
    const hadReport = session.report !== null;
    savedDashboardRevision++;
    savedDashboardReport = null;
    session.invalidate();
    if (hadReport) onReading?.(null);
    refreshOverview();
    if (!q("climateEmptyReport")) {
      renderEmptyReport();
      clearOverview();
    }
    q("climateStatus").textContent = "";
    q("climateExport").disabled = q("climateCopy").disabled = q("climatePrint").disabled = q("climatePdf").disabled = true;
  }

  function clearHistory() {
    journalRevision++;
    savedDashboardRevision++;
    savedDashboardReport = null;
    dayReport = null;
    refreshOverview();
    q("climateHistoryResult").replaceChildren();
    q("climateHistoryStatus").textContent = "";
    q("climateJournalAnalyze").disabled = q("climateHistoryExport").disabled = q("climateHistoryPrint").disabled = q("climateHistoryPdf").disabled = true;
  }

  fields.forEach(([key, unit], index) => {
    const label = element("label");
    const title = element("span", `${t(key)} (${unit})`);
    const input = element("input");
    input.inputMode = "decimal";
    if (Object.hasOwn(climateSampleReading, key)) input.placeholder = String(climateSampleReading[key]);
    input.setAttribute("aria-label", key);
    if (index < 2) input.required = true;
    input.addEventListener("input", () => { input.removeAttribute("aria-invalid"); clearReport(); });
    label.append(title, input);
    q(index < 3 ? "climateFields" : key.startsWith("leaf_vpd_target_") ? "climateTargetFields" : "climateExtraFields").append(label);
    inputs.set(key, { title, input, unit });
  });

  function refreshSpectra() {
    for (const [key, {select,title}] of spectra) {
      const current = select.value;
      title.textContent = t(key);
      select.replaceChildren(new window.Option(t("none"), ""), ...Object.keys(referenceBank?.lux_per_ppfd || {}).map(s => new window.Option(t("lightSpectrum_"+s),s)));
      select.value = current;
    }
  }
  for (const key of ["indoor_light_spectrum","outdoor_light_spectrum"]) {
    const label=element("label"), title=element("span",t(key)), select=element("select");
    select.id="climate-"+key;
    select.setAttribute("aria-label",key);
    label.append(title,select);
    q("climateExtraFields").append(label);
    spectra.set(key,{select,title});
    select.addEventListener("change",()=>{clearReport();scheduleManualCalculation();});
  }
  refreshSpectra();
  function refreshSubstrate() {
    const value=substrate.value;
    substrateTitle.textContent=t("rootzone_substrate");
    substrate.replaceChildren(new window.Option(t("none"),""),...allGrowingMediaChoices().map(key=>new window.Option(cultivationOrStageLabel(key,"substrates",i18n.t,i18n.getLocale()),key)));
    substrate.value=value;
  }
  const substrateLabel=element("label");
  substrateLabel.append(substrateTitle,substrate);
  q("climateExtraFields").append(substrateLabel);
  substrate.addEventListener("change",()=>{clearReport();scheduleManualCalculation();});
  refreshSubstrate();
  for (const key of ["rootzone_temp_c","rootzone_vwc_percent","co2_ppm"]) {
    const group=element("section"), heading=element("h3",t(key)), grid=element("div");
    grid.className="climate-grid";
    const controls={};
    const titles={};
    for (const [name,textKey] of [["min","climateRangeMin"],["max","climateRangeMax"],["reference","targetSource"]]) {
      const label=element("label"), title=element("span",t(textKey)), input=element("input");
      input.id="climate-range-"+key+"-"+name;
      if(name!=="reference")input.inputMode="decimal";else input.maxLength=500;
      label.append(title,input);grid.append(label);
      controls[name]=input;titles[name]=[title,textKey];
      input.addEventListener("input",()=>{clearReport();scheduleManualCalculation();});
    }
    group.append(heading,grid);
    q("climateTargetsPanel").append(group);
    rangeInputs.set(key,{controls,titles,heading});
  }

  function reset(initial = false) {
    if (!initial) { exampleMode=false; sampleEnabled=false; storageSet(exampleKey,false); }
    window.clearTimeout(autoTimer);
    equipmentControls?.reset();
    for (const { input } of inputs.values()) { input.value = ""; if(!initial)input.placeholder=""; }
    for (const {select} of spectra.values()) select.value="";
    substrate.value="";
    for (const {controls} of rangeInputs.values()) for (const field of Object.values(controls)) field.value="";
    q("climateTargetReference").value = "";
    q("climateTimestamp").value = localTime(new Date());
    q("climateHistoryDate").value = q("climateTimestamp").value.slice(0, 10);
    clearReport();
    clearHistory();
    if (!initial) { q("climateExpertCrop").value=""; q("climateExpertPeriod").value="day"; settings?.restoreModes(); readingDraft?.save(); }
  }
  reset(true);

  function payload() {
    const timestamp = readingTime(q("climateTimestamp").value);
    const zone_id = q("climateZone").value.trim();
    const station_id = q("climateStation").value.trim();
    if (!timestamp || !zone_id) throw new Error(t("invalid"));
    const data = { timestamp, zone_id };
    if (q("climateExpertCrop").value) {
      data.crop = q("climateExpertCrop").value;
      data.period = q("climateExpertPeriod").value;
    }
    if (station_id) data.station_id = station_id;
    for (const [key, { input }] of inputs) {
      if (settings?.excluded(key)) continue;
      const value = parseAssayInput(input.value);
      if (value === null) continue;
      if (!Number.isFinite(value)) throw new Error(t(key));
      data[key] = value;
    }
    for (const [key,{select}] of spectra) if(select.value && !settings?.excluded(key)) data[key]=select.value;
    if(substrate.value) data.rootzone_substrate=substrate.value;
    const limits={};
    for (const [key,{controls}] of rangeInputs) {
      if (!Number.isFinite(data[key]) || !Object.values(controls).every(input=>input.value.trim())) continue;
      const min=parseAssayInput(controls.min.value), max=parseAssayInput(controls.max.value), reference=controls.reference.value.trim();
      if (!Number.isFinite(min) || !Number.isFinite(max) || min>=max || reference.length<8) throw new Error(t(key)+" · "+t("targetSource"));
      limits[key]={min,max,reference};
    }
    if (Object.keys(limits).length) data.reference_limits=limits;
    const reference = q("climateTargetReference").value.trim();
    if (Number.isFinite(data.leaf_temp_c) && Number.isFinite(data.leaf_vpd_target_min_kpa) && Number.isFinite(data.leaf_vpd_target_max_kpa) && reference.length>=8) data.leaf_vpd_target_reference = reference;
    else {delete data.leaf_vpd_target_min_kpa;delete data.leaf_vpd_target_max_kpa;}
    return { ...data, ...equipmentControls?.payload() };
  }

  function snapshotPpfd(data) {return data.light_snapshot?.inside?.ppfd_umol_m2_s ?? data.reading.ppfd_umol_m2_s;}

  function renderSnapshotDetails(data,root) {
    if(data.reading.rootzone_substrate) root.append(element("p",t("rootzone_substrate")+" · "+cultivationOrStageLabel(data.reading.rootzone_substrate,"substrates",i18n.t,i18n.getLocale())));
    for (const [key,value,unit] of [["climateInsidePpfd",data.light_snapshot?.inside?.ppfd_umol_m2_s,"µmol/m²/s"],["climateOutsidePpfd",data.light_snapshot?.outside?.ppfd_umol_m2_s,"µmol/m²/s"],["climatePpfdRatio",data.light_snapshot?.inside_outside_ppfd_ratio_percent,"%"],["climateCo2Difference",data.inside_minus_outside_co2_ppm,"ppm"]]) {
      if(Number.isFinite(value)) root.append(element("p",t(key)+" · "+formatNumber(value)+" "+unit));
    }
    if ([data.light_snapshot?.inside,data.light_snapshot?.outside].some(point=>point?.method==="spectral_estimate")) root.append(element("p",t("lightSpectralEstimate")));
  }

  function renderReading(data) {
    const root = q("climateResult");
    const metric = data.vpd_chart.metric;
    const value = data.physics[metric];
    const summary = element("div");
    summary.className = "climate-reading-summary";
    const dial = element("div");
    dial.className = "climate-dial";
    const meter = element("meter");
    meter.min = Math.min(0, value);
    meter.max = Math.max(3, value);
    meter.value = value;
    meter.setAttribute("aria-label", t(metric));
    const range = element("span", `${formatNumber(meter.min)}–${formatNumber(meter.max)}`);
    range.className = "climate-dial-range";
    const ring = element("canvas");
    ring.width = ring.height = 240;
    ring.setAttribute("aria-hidden", "true");
    dial.append(ring, element("strong", formatNumber(value)), element("span", "kPa"), range, meter);
    const metrics = element("div");
    metrics.append(element("h3", t(metric)));
    for (const [key, unit] of [
      ["air_vpd_kpa", "kPa"], ["leaf_vpd_kpa", "kPa"], ["dewpoint_c", "°C"],
      ["leaf_dewpoint_margin_c", "°C"],
    ]) {
      metrics.append(element("p", `${t(key)} · ${formatNumber(data.physics[key])} ${unit}`));
    }
    summary.append(dial, metrics);
    const meta = element("section");
    meta.className = "cl-report-meta";
    for (const [key,value] of [["zone",data.reading.zone_id],["station",data.reading.station_id],["crop",data.reading.crop ? t("lightCrop_"+data.reading.crop) : null],["expertPeriod",data.reading.period ? t(data.reading.period==="day"?"expertDay":"expertNight") : null],["timestamp",data.reading.timestamp]]) {
      if (value) meta.append(element("p", t(key)+" · "+value));
    }
    for (const [key,unit] of fields.filter(([key])=>!key.startsWith("leaf_vpd_target_"))) {
      if (Number.isFinite(data.reading[key])) meta.append(element("p",t(key)+" · "+formatNumber(data.reading[key])+" "+unit));
    }
    root.replaceChildren(meta, summary);
    renderSnapshotDetails(data,root);
    const overview = q("climateOverviewMetrics");
    overview.replaceChildren(element("h3", data.reading.zone_id));
    const band = data.vpd_chart.target_kpa;
    const validBand = Array.isArray(band) && band.length === 2 && band.every(Number.isFinite) && band[1] > band[0];
    reportVisuals(overview, [reportDial({
      label: t(metric), value, unit: "kPa", low: validBand ? Math.min(0,band[0]) : 0, high: validBand ? Math.max(3,band[1]) : 3, format: formatNumber,
      note: validBand ? t("targetClimate")+" · "+band.map(item => formatNumber(item)).join("–") : t("none"),
      bands: validBand ? [{upper:band[0],status:"low"},{upper:band[1],status:"adequate"},{upper:null,status:"high"}] : [],
    })]);
    overview.append(element("p", t("air_temp_c") + " · " + formatNumber(data.reading.air_temp_c) + " °C"),
      element("p", t("rh_percent") + " · " + formatNumber(data.reading.rh_percent) + " %"),
      element("p", t("ppfd_umol_m2_s") + " · " + formatNumber(snapshotPpfd(data)) + " µmol/m²/s"),
      element("p", t("co2_ppm") + " · " + formatNumber(data.reading.co2_ppm) + " ppm"),
      element("p", t("timestamp") + " · " + data.reading.timestamp));
    renderClimateReferenceVisuals(overview,data,t,formatNumber);
    const ctx = ring.getContext("2d");
    if (ctx) {
      const colors = window.getComputedStyle(dial);
      const start = -Math.PI / 2;
      ctx.lineWidth = 17;
      for (const [fraction, variable] of [
        [1, "--ag-border"],
        [(value - meter.min) / (meter.max - meter.min), "--ag-green"],
      ]) {
        ctx.beginPath();
        ctx.strokeStyle = colors.getPropertyValue(variable).trim() || colors.color;
        ctx.arc(120, 120, 110, start, start + fraction * 2 * Math.PI);
        ctx.stroke();
      }
    }
    for (const advice of data.decision_support.advice) {
      const item = element("p", t(advice.code));
      if (advice.code === "condensation") item.className = "climate-warning";
      root.append(item);
    }
    const expert = data.expert;
    if (expert) renderExpert(expert, root);
    const target = data.vpd_chart.conditional_target_rh;
    if (target) {
      root.append(element("p", `${t("conditionalRh")} · ${formatNumber(target.min_percent, 1)}–${formatNumber(target.max_percent, 1)} %`));
    }
    renderVpdTable(data.vpd_chart, root);
  }

  function renderVpdTable(chart, root) {
    const details = element("details");
    details.dataset.reportExclude = "true";
    details.append(element("summary", t("vpdMatrix")));
    const wrapper = element("div");
    wrapper.className = "climate-table-scroll";
    const table = element("table");
    table.createCaption().textContent = t(chart.metric) + " (kPa)";
    const head = table.createTHead().insertRow();
    head.append(element("th", "°C / RH %"));
    for (const rh of chart.rh_percent) head.append(element("th", formatNumber(rh, 1)));
    const body = table.createTBody();
    for (const row of chart.rows) {
      const tr = body.insertRow();
      tr.append(element("th", formatNumber(row.air_temp_c, 1)));
      for (const cell of row.cells) {
        const td = tr.insertCell();
        td.textContent = formatNumber(cell.vpd_kpa);
        td.dataset.vpdState = cell.state;
        td.title = t("vpdState_" + cell.state);
        if (cell.state === "condensation") td.className = "climate-warning";
        if (cell.state === "within_target") td.style.fontWeight = "bold";
      }
    }
    wrapper.append(table);
    details.append(wrapper);
    root.append(details);
  }

  function renderExpert(expert, root) {
    root.append(element("h3", t("expertTitle")));
    const contextLabels = {crop: "crop", period: "expertPeriod", leaf_vpd_target: "targetClimate"};
    for (const key of expert.required_context || []) {
      root.append(element("p", t(contextLabels[key]) + " · " + t("none")));
    }
    for (const key of expert.missing_documented_ranges || []) root.append(element("p",t(key)+" · "+t("climateMissingRange")));
    for (const row of expert.diagnoses) {
      root.append(element("p", t(row.metric) + ": " + formatNumber(row.value) + " " + row.unit +
        " | " + t("expert_" + row.status) + " | " + formatNumber(row.min) + "–" + formatNumber(row.max)));
    }
    for (const row of expert.actions) {
      const relation = row.relation === "greater_than" ? "> " : "";
      root.append(element("p", t("expert_" + row.code) + " · " + t(row.metric) + ": " +
        formatNumber(row.current) + " → " + relation + formatNumber(row.target) + " " + row.unit));
    }
    if (expert.constraint_conflict) root.append(element("p", t("expertConflict")));
  }

  function renderHistory(data) {
    const root = q("climateHistoryResult");
    root.replaceChildren();
    if (!data.entries.length) {
      root.append(element("p", t("journalEmpty")));
      return;
    }
    const legend = element("p", `${t("air_vpd_kpa")} · ${t("leaf_vpd_kpa")} (kPa)`);
    legend.className = "climate-legend";
    const canvas = element("canvas");
    canvas.width = 610;
    canvas.height = 192;
    canvas.setAttribute("aria-hidden", "true");
    const table = element("table");
    table.createCaption().textContent = t("journalReadings");
    const header = table.createTHead().insertRow();
    for (const key of ["timestamp", "air_temp_c", "rh_percent", "air_vpd_kpa", "leaf_vpd_kpa"]) {
      header.append(element("th", t(key)));
    }
    const body = table.createTBody();
    for (const { reading, physics } of data.entries) {
      const row = body.insertRow();
      const values = [
        reading.timestamp.slice(11, 16), `${formatNumber(reading.air_temp_c)} °C`,
        `${formatNumber(reading.rh_percent)} %`, formatNumber(physics.air_vpd_kpa), formatNumber(physics.leaf_vpd_kpa),
      ];
      values.forEach(value => row.insertCell().append(value));
    }
    const scroller = element("div");
    scroller.className = "climate-table-scroll";
    scroller.append(table);
    const context=element("div");context.className="cl-report-meta";
    for (const [key,value] of [["zone",q("climateZone").value],["station",q("climateStation").value],["journalDate",q("climateHistoryDate").value]]) {
      if(value)context.append(element("p",t(key)+" · "+value));
    }
    root.append(context, legend, canvas, scroller);
    drawTimeline(canvas, data.entries, formatNumber);
    renderClimateHistoryVisuals(root,data.entries,t,formatNumber);
  }

  async function loadHistory() {
    clearHistory();
    const revision = journalRevision;
    const day = q("climateHistoryDate").value;
    const zone = q("climateZone").value.trim();
    const station = q("climateStation").value.trim();
    if (!day || !zone) return;
    const query = new window.URLSearchParams({ day, zone, station });
    try {
      const data = await api.getJson(`/climate/journal?${query}`, t("journalError"));
      if (revision !== journalRevision) return;
      dayReport = data;
      renderHistory(data);
      if(data.entries.length>1){
        const observations=data.entries.map(({reading,light_snapshot})=>({timestamp:reading.timestamp,zone_id:reading.zone_id,sensor_id:reading.station_id||"manual-journal",...(Number.isFinite(light_snapshot?.inside?.ppfd_umol_m2_s)?{ppfd_umol_m2_s:light_snapshot.inside.ppfd_umol_m2_s}:{air_temp_c:reading.air_temp_c,rh_percent:reading.rh_percent})}));
        void api.postJson("/climate/analyze",{data:{observations}},t("invalid")).then(result=>{
          if(revision!==journalRevision||dayReport!==data)return;
          const daily=result.streams?.[0]?.daily?.find(row=>row.local_date===day);
          data.dli_mol_m2_day=daily?.dli_mol_m2_day??null;
          data.light_time_coverage_fraction=daily?.light_time_coverage_fraction??null;
          refreshOverview();
        }).catch(()=>{});
      }
      if (data.entries?.length && !session.report) {
        const token = ++savedDashboardRevision;
        const latest = data.entries.at(-1);
        void api.postJson("/climate/manual-reading", latest.reading, t("invalid")).then(report => {
          if (token !== savedDashboardRevision || revision !== journalRevision || session.report) return;
          savedDashboardReport = {...report, stored: true};
          refreshOverview();
        }).catch(() => {});
      }
      refreshOverview();
      q("climateJournalAnalyze").disabled = q("climateHistoryExport").disabled = q("climateHistoryPrint").disabled = q("climateHistoryPdf").disabled = !data.entries.length;
    } catch (error) {
      if (revision === journalRevision) q("climateHistoryStatus").textContent = `${t("journalError")} · ${error.message}`;
    }
  }

  function validateReading() {
    const zone = q("climateZone");
    const required = [zone, q("climateTimestamp"), inputs.get("air_temp_c").input, inputs.get("rh_percent").input];
    for(const [lux,spectrum] of [["illuminance_lux","indoor_light_spectrum"],["outside_illuminance_lux","outdoor_light_spectrum"]]) if(!settings.excluded(lux)&&inputs.get(lux).input.value.trim())required.push(spectra.get(spectrum).select);
    const missing = required.find(field => !field.value.trim());
    if (!missing) return true;
    openOverviewDetail("readings");
    missing.setAttribute("aria-invalid","true");
    q("climateStatus").textContent = climateDetailText(i18n.getLocale(),"missing");
    window.requestAnimationFrame(() => { missing.focus(); missing.scrollIntoView({block:"center"}); });
    return false;
  }
  async function calculate(save, automatic = false) {
    window.clearTimeout(autoTimer);
    if (busy || exampleMode) return false;
    if (!automatic && !validateReading()) return false;
    const revision = session.revision;
    const origin = q("climateDetailPanel").dataset.navigationKey;
    busy = true;
    q("climateCalculate").disabled = q("climateSave").disabled = q("climateApplyReading").disabled = true;
    try {
      const submitted = payload();
      for(const [lux,spectrum] of [["illuminance_lux","indoor_light_spectrum"],["outside_illuminance_lux","outdoor_light_spectrum"]]) if(Number.isFinite(submitted[lux])&&!submitted[spectrum])throw Error(t(spectrum));
      if (!save && session.matches(submitted)) {
        if (!automatic) openOverviewDetail("report");
        return true;
      }
      const endpoint = save ? "/climate/journal" : "/climate/manual-reading";
      const data = await api.postJson(endpoint, submitted, t("invalid"));
      if (!session.accept(revision, submitted, data)) return false;
      renderReading(data);
      refreshOverview();
      onReading?.(data);
      q("climateExport").disabled = q("climateCopy").disabled = q("climatePrint").disabled = q("climatePdf").disabled = false;
      q("climateStatus").textContent = t(save ? (data.inserted ? "readingSaved" : "alreadySaved") : "done");
      if (!automatic && !q("climateDetailPanel").hidden && q("climateDetailPanel").dataset.navigationKey === origin) openOverviewDetail("report");
      if (save) {
        q("climateHistoryDate").value = data.reading.timestamp.slice(0, 10);
        readingDraft?.save();
        void loadHistory();
      }
      return true;
    } catch (error) {
      if (revision === session.revision) q("climateStatus").textContent = error.status === 409
        ? t("readingConflict") : `${t("invalid")} · ${error.message}`;
      return false;
    } finally {
      busy = false;
      q("climateCalculate").disabled = q("climateSave").disabled = q("climateApplyReading").disabled = false;
    }
  }

  function cropLabel(key) {
    const documented=referenceBank?.greenhouse_climate_profiles?.[key];
    return documented ? t("lightCrop_"+key) : cultivationOrStageLabel(key,"crop",i18n.t,i18n.getLocale())+" · "+settingsLabel(i18n,"noProfile");
  }
  function refreshCropLabels() {
    for (const option of q("climateExpertCrop").options) if(option.value)option.textContent=cropLabel(option.value);
  }
  void api.getJson("/climate/reference-bank", t("invalid")).then(bank => {
    referenceBank = bank;
    refreshSpectra();
    for(const key of spectra.keys()) readingDraft?.restore(key);
    lightPicker?.setBank(bank);
    onProfiles(bank.greenhouse_climate_profiles);
    if (!q("climateV4References").hidden) renderReferences(referenceBank,i18n);
    for (const key of bank.crop_catalog || Object.keys(bank.greenhouse_climate_profiles)) {
      const option = element("option", cropLabel(key));
      option.value = key;
      q("climateExpertCrop").append(option);
    }
    readingDraft?.restore("climateExpertCrop");
    if (exampleMode && !q("climateExpertCrop").value) q("climateExpertCrop").value="cucumber";
    if (exampleMode) for (const {select} of spectra.values()) if(!select.value) select.value="sunlight";
    targetPicker?.refresh();
    if (!q("climateDetailPanel").hidden && q("climateDetailPanel").dataset.navigationKey === "crop") selectClimateDetail("crop",i18n,onBack);
    refreshOverview();
    scheduleManualCalculation();
  }).catch(error => { q("climateStatus").textContent = error.message; });
  q("climateExpertCrop").addEventListener("change", clearReport);
  q("climateExpertPeriod").addEventListener("change", clearReport);
  q("climateCopy").addEventListener("click", async () => {
    if (!session.report) return;
    try {
      await copyText(farmerReportText(q("climateResult")), i18n.t("errors.copyFailed"));
    } catch (error) { q("climateStatus").textContent = error.message; }
  });
  const getReading = () => session.report?.reading;
  lightPicker = mountLightPlanner({ api, i18n, exportReport, getReading, getSnapshot: () => session.report?.light_snapshot });
  engineeringTools = mountClimateEngineering({ api, i18n, exportReport, getReading });
  cloud = mountClimateCloud({ api, i18n, getReading:()=> (session.report||savedDashboardReport)?.reading, getLocalExpert: () => (session.report||savedDashboardReport)?.expert, getLocalReport:()=> session.report||savedDashboardReport, openReadings: () => openOverviewDetail("readings") });
  const sensorTool = mountClimateSensors({ api, i18n, exportReport });
  session.subscribe(reading => {
    cloud.invalidate();
    engineeringTools.syncReading(reading);
    lightPicker.syncReading(reading);
  });
  function setMode(online) {
    onlineMode = online;
    q("climateModeNotice").removeAttribute("data-i18n");
    q("climateModeNotice").textContent = t(online ? "modeOnlineNotice" : "localNotice");
    q("climateV4").querySelectorAll("[data-cl-action=offline], [data-cl-action=online]").forEach(button => button.setAttribute("aria-pressed", String((button.dataset.clAction === "online") === online)));
  }
  q("climatePrint").addEventListener("click", () => { if (session.report) printFarmerReport(q("climateResult"), i18n); });
  q("climateHistoryPrint").addEventListener("click", () => { if (dayReport?.entries.length) printFarmerReport(q("climateHistoryResult"), i18n); });
  function bindPdf(id,rootId,statusId,revisionNow) {
    const button=q(id);
    button.addEventListener("click",async()=>{
      if(button.disabled)return;
      const revision=revisionNow();button.disabled=true;
      try {
        const blob=await makeWaterReportPdf(farmerReportText(q(rootId)),i18n.getLocale()==="fa");
        if(revision!==revisionNow())return;
        const url=window.URL.createObjectURL(blob),link=element("a");
        link.href=url;link.download="agrinest-"+id+".pdf";link.click();
        window.setTimeout(()=>window.URL.revokeObjectURL(url),1000);
      }catch(error){if(revision===revisionNow())q(statusId).textContent=error.message;}
      finally{if(revision===revisionNow())button.disabled=false;}
    });
  }
  bindPdf("climatePdf","climateResult","climateStatus",()=>session.revision);
  bindPdf("climateHistoryPdf","climateHistoryResult","climateHistoryStatus",()=>journalRevision);
  setMode(false);
  q("openClimate").addEventListener("click", () => openOverviewDetail("readings"));
  q("climateApplyReading").addEventListener("click", async () => {
    const panel = q("climateDetailPanel");
    const action = panel.dataset.navigationKey;
    if (["readings", "calculate"].includes(action)) {
      if (!validateReading()) return;
      const wasExample=exampleMode;
      exampleMode=false; sampleEnabled=false;
      if (!await calculate(false, true)) { exampleMode=wasExample; sampleEnabled=wasExample; refreshOverview(); return; }
      storageSet(exampleKey,false);
      if (panel.hidden || panel.dataset.navigationKey !== action) return;
      q("climateHistoryDate").value=session.report.reading.timestamp.slice(0,10);
      readingDraft?.save();
      void loadHistory();
    } else {
      readingDraft?.save();
      scheduleManualCalculation();
    }
    onBack();
  });
  for (const id of ["climateZone", "climateStation"]) q(id).addEventListener("input", () => {
    q(id).removeAttribute("aria-invalid");
    clearReport();
    if (!q("climateDetailPanel").hidden && q("climateDetailPanel").dataset.navigationKey === "history") void loadHistory();
    else clearHistory();
  });
  for (const id of ["climateTimestamp", "climateTargetReference"]) q(id).addEventListener("input", clearReport);
  q("climateCalculate").addEventListener("click", () => calculate(false));
  q("climateSave").addEventListener("click", () => calculate(true));
  q("climateReset").addEventListener("click", () => reset());
  q("climateResetSettings").addEventListener("click", () => reset());
  q("climateHistoryDate").addEventListener("change", loadHistory);
  q("climateJournalAnalyze").addEventListener("click", () => {
    if (!dayReport?.entries.length) return;
    openOverviewDetail("sensors");
    sensorTool.analyzeJournal(dayReport.entries);
  });
  q("climateHistoryExport").addEventListener("click", () => exportReport(dayReport, "agrinest-nutrilab-climate-day.json"));
  q("climateExport").addEventListener("click", () => exportReport(session.report, "agrinest-nutrilab-climate-report.json"));
  q("climateBundle").addEventListener("click", () => {
    const bundle=collectClimateReports({
      manual:session.report, journal:dayReport?.entries.length ? dayReport : null,
      light:lightPicker.getReport(), ...engineeringTools.getReports(),
      imported_observations:sensorTool.getReport(), cloud:cloud.getReport(),
    });
    if (!bundle) { q("climateStatus").textContent=t("none"); return; }
    exportReport(bundle,"agrinest-nutrilab-climate-session.json");
  });
  function openOverviewDetail(action) {
    onNavigate(action, {replace: !q("climateDetailPanel").hidden});
  }
  function renderDetail(action) {
    const key=action || "overview";
    setMode(key === "online");
    selectClimateDetail(key,i18n,onBack);
    if (key === "overview") { refreshOverview(); ensureSample(); return; }
    if (["readings","calculate"].includes(key)) { settings?.localize(); settings?.syncModes(); refreshOverview(); }
    if (key === "reports") renderSimpleReport();
    if (key === "online") cloud.showLocal();
    if (key === "history") void loadHistory();
    if (key === "reference") renderReferences(referenceBank,i18n);
    targetPicker?.refresh();
    revealClimateControl(key);
  }
  function openCard(action) {
    const field = inputs.get(action);
    if (field) return edit(field.input, field.title.textContent);
    const id = {zone:"climateZone", crop:"climateExpertCrop", period:"climateExpertPeriod"}[action];
    if (id) return edit(q(id), climateText(i18n.getLocale(), action === "zone" ? "zone_id" : action));
    openOverviewDetail(action);
  }
  bindClimateOverview({openDetail:openCard, refresh:refreshOverview, setOffline:()=>openOverviewDetail("readings")});
  document.addEventListener("agrinest:climate-detail-open", event => {
    if (["context", "history"].includes(event.detail)) openOverviewDetail(event.detail);
  });
  function ensureSample() {
    if (sampleRequested || !sampleEnabled) return;
    sampleRequested = true;
    void loadClimateSample(api).then(sample => { dashboardSample = sample; refreshOverview(); }).catch(() => { sampleRequested = false; });
  }
  document.addEventListener("agrinest:climate-overview-open", () => {
    refreshOverview();
    ensureSample();
    void loadHistory();
  });
  q("climateDetailPanel").addEventListener("keydown",event=>{
    if(event.key==="Escape"&&!event.defaultPrevented){
      event.preventDefault();
      if(!event.repeat)onBack();
    }
  });
  function scheduleManualCalculation() {
    window.clearTimeout(autoTimer);
    autoTimer = window.setTimeout(() => {
      if (exampleMode) return;
      if (busy) { scheduleManualCalculation(); return; }
      const air = parseAssayInput(inputs.get("air_temp_c").input.value);
      const rh = parseAssayInput(inputs.get("rh_percent").input.value);
      if (!Number.isFinite(air) || !Number.isFinite(rh) || !q("climateZone").value.trim()) return;
      void calculate(false, true);
    }, 450);
  }
  targetPicker = mountTargetPicker({i18n,edit,getBank:()=>referenceBank,onChange:refreshOverview});
  equipmentControls = mountEquipment(() => { clearReport(); scheduleManualCalculation(); });
  settings=mountApprovedSettings({inputs,spectra,substrate,i18n});
  readingDraft = bindFormDraft(draftKey, q("climateDetailPanel"), {
    ...settings.controls,
    ...draftFields(["climateZone", "climateStation", "climateTimestamp", "climateTargetReference",
      "climateExpertCrop", "climateExpertPeriod", "climateHistoryDate"]),
    ...Object.fromEntries(Array.from(inputs, ([key, field]) => [key, field.input])),
    rootzone_substrate:substrate,
    ...Object.fromEntries(Array.from(spectra, ([key, field]) => [key, field.select])),
    ...Object.fromEntries(Array.from(rangeInputs, ([key, {controls}]) => Object.entries(controls).map(([name,input])=>[key+"_"+name,input])).flat()),
    ...Object.fromEntries(Array.from(q("climateEquipmentFields").querySelectorAll("select"), field => [field.id, field])),
  }, { onFailure: () => { q("climateStatus").textContent = i18n.t("errors.saveFailed"); } });
  if (firstVisit && exampleMode) {
    for (const [key,{input}] of inputs) if (Number.isFinite(climateSampleReading[key])) input.value=String(climateSampleReading[key]);
    substrate.value=Array.from(substrate.options).some(o=>o.value==="coir")?"coir":"";
    storageSet(exampleKey,true);
    readingDraft.save();
  }
  settings.restoreModes(savedDraft);
  for(const control of Object.values(settings.controls)) control.addEventListener("change",()=>{clearReport();scheduleManualCalculation();});
  for (const {input} of inputs.values()) input.addEventListener("input", scheduleManualCalculation);
  for (const id of ["climateZone", "climateStation", "climateTimestamp", "climateTargetReference", "climateExpertCrop", "climateExpertPeriod"]) {
    q(id).addEventListener("change", scheduleManualCalculation);
  }
  refreshOverview();
  scheduleManualCalculation();
  i18n.onLocaleChange(() => {
    if (!q("climateDetailPanel").hidden) selectClimateDetail(q("climateDetailPanel").dataset.navigationKey,i18n,onBack);
    equipmentControls.localize();
    refreshCropLabels();
    refreshSpectra();
    refreshSubstrate();
    for(const [key,{heading,titles}] of rangeInputs){heading.textContent=t(key);for(const [title,textKey] of Object.values(titles))title.textContent=t(textKey);}
    targetPicker.refresh();
    refreshOverview();
    if (!q("climateV4References").hidden) renderReferences(referenceBank,i18n);
    q("climateModeNotice").textContent = t(onlineMode ? "modeOnlineNotice" : "localNotice");
    for (const [key, { title, unit }] of inputs) title.textContent = `${t(key)} (${unit})`;
    settings.localize(); settings.syncModes();
    if (session.report) renderReading(session.report);
    else { clearOverview(); renderEmptyReport(); }
    if (dayReport) renderHistory(dayReport);
  });
  return {renderDetail};
}
