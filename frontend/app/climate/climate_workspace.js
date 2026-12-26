import { publishClimateSummary } from "./public_summary.js";
import { formatRecordedTime, validDay } from "../civil_day.js";
import { downloadJson } from "../download.js";
import { numberFormatter, parseAssayInput } from "../formatting.js";
import { byId as q } from "../element_lookup.js";
import { mountPhysiologyForm } from "./climate_physiology_form.js";
import { createReadingForm, localTime } from "./climate_reading_form.js";
import { createReadingView } from "./climate_reading_view.js";
import { mountClimateReports, farmerReportText } from "./climate_reports.js";
import { mountPhotoperiod } from "./photoperiod.js";
import { createElement } from "../dom.js";
const element = (tag, value) => createElement(tag, "", value);
import { mountClimateQuickEdit } from "./climate_quick_edit.js";
import { cultivationOrStageLabel } from "./climate_v4_messages.js";
const allGrowingMediaChoices = () => ["bark","coir","dwc","inert","nft","organic","organicDrainage","organicEbb","perlite","pineBark","rockwool","soil","water","coirPerlite"];
import { bindClimateOverview, renderClimateOverview, revealClimateControl, renderReferences, mountEquipment, selectClimateDetail } from "./climate_overview.js";
import { climateText, settingsLabel } from "./climate_v4_messages.js";
import { mountTargetPicker, selectedClimateReference } from "./climate_target_picker.js";
import { climateJournalPoints, renderClimateHistoryVisuals } from "./climate_visuals.js";
import { copyText } from "../notifications.js";
import { mountLightPlanner } from "./climate_light_planner.js";
import { mountClimateEngineering } from "./climate_engineering.js";
import { mountClimateCloud } from "./climate_cloud.js";
import { mountClimateSensors } from "./climate_sensors.js";
import { climateMeasurementFields as fields, collectClimateReports, journalClimateObservations, readClimateDayV1, legacyClimateDemoDraftSignature, lightPairs } from "./climate_shared_context.js";
import { createClimateSession } from "./climate_session.js";
import { mountApprovedSettings } from "./climate_approved_settings.js";
import { storageGet, storageSet } from "../storage.js";
import { readLatestClimateReading, saveLatestClimateReading } from "./report_archive.js";
import { canvasLabelFont } from "../typography.js";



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
  ctx.font = canvasLabelFont(styles, "--ag-type-size-13px");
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

function exportReport(report, filename) {
  if (report) downloadJson(report, filename);
}

export function mountClimateWorkspace({ api, i18n, onNavigate, onBack, publicInfo }) {
  const t = key => i18n.t("science." + (key==="dli"?"lightDli":key));
  const inputs = new Map();
  const session = createClimateSession();
  publishClimateSummary(publicInfo,readLatestClimateReading());
  let cloud;
  let onlineMode = false;
  let dayReport, solar;
  // Overview follows the active reading, never the date selected for Reports.
  let overviewScope, overviewDay, overviewLatest, overviewRequest = 0;
  function activeOverviewScope() {
    return {day:q("climateTimestamp").value.slice(0,10),zone:q("climateZone").value.trim(),station:q("climateStation").value.trim()};
  }
  const scopeKey = ({day,zone,station})=>JSON.stringify([day,zone,station]);
  function readingScope(reading) {
    return reading && scopeKey({day:reading.timestamp?.slice(0,10),zone:reading.zone_id?.trim(),station:reading.station_id?.trim()||""});
  }
  function loadOverviewHistory(force=false) {
    const scope=activeOverviewScope(),key=scopeKey(scope);
    if(!force&&key===overviewScope)return;
    if(key!==overviewScope){overviewDay=undefined;overviewLatest=undefined;}
    overviewScope=key;
    const request=++overviewRequest;
    if(!validDay(scope.day)||!scope.zone)return;
    void readClimateDayV1(api,scope,t("journalError")).then(async data=>{
      if(request!==overviewRequest||key!==scopeKey(activeOverviewScope()))return;
      overviewDay=data;
      if(overviewLatest?.reading.timestamp!==data.entries.at(-1)?.reading.timestamp)overviewLatest=undefined;
      refreshOverview();
      if(!data.entries.length)return;
      // Recover a complete engine report for the most recent saved observation
      // when the grower has no active manual reading.
      const latest=data.entries.at(-1);
      if(session.report?.stored && session.report.reading.timestamp===latest.reading.timestamp && readingScope(session.report.reading)===key){
        overviewLatest=session.report;
      }else{
        const report=await api.postJson("/climate/manual-reading",latest.reading,t("invalid"));
        if(request!==overviewRequest||key!==scopeKey(activeOverviewScope()))return;
        overviewLatest={...report,stored:true};
        refreshOverview();
      }
      publishClimateSummary(publicInfo,overviewLatest,data.entries);
    }).catch(()=>{
      if(request!==overviewRequest||key!==scopeKey(activeOverviewScope()))return;
      // Keep the current valid reading and any already obtained journal rows.
      q("cvCharts").title=t("journalError");
      overviewScope=undefined;
    });
  }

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
  
  const savedDraft = storageGet(draftKey,null);
  // Earlier versions auto-filled and persisted an entire synthetic exercise.
  // Never present that exact auto-seeded draft as a real measurement. Keep the
  // stored bytes until the grower explicitly edits the new draft.
  const legacyDemoDraft = Boolean(savedDraft) && !savedDraft.__userEdited && Object.entries(legacyClimateDemoDraftSignature)
    .filter(([, value]) => Number.isFinite(value))
    .every(([key, value]) => savedDraft[key] === String(value));


  const spectra = new Map(), rangeInputs = new Map();
  const substrate=element("select"), substrateTitle=element("span");
  substrate.id="climate-rootzone-substrate";
  substrate.setAttribute("aria-label","rootzone_substrate");
  substrateTitle.id="climate-label-rootzone_substrate";
  substrate.setAttribute("aria-labelledby",substrateTitle.id);
  const edit = mountClimateQuickEdit(i18n);
  const morphologyFields = {};
  const morphologySpec = [
    ["plants_per_m2","تراکم بوته (بوته/مترمربع)","Plants/m²",true],
    ["plant_height_cm","ارتفاع بوته (سانتی‌متر)","Plant height (cm)",true],
    ["stems_per_plant","ساقه در هر بوته","Stems/plant",true],
    ["leaves_per_plant","برگ در هر بوته","Leaves/plant"],
    ["mean_leaf_area_cm2","میانگین سطح برگ (سانتی‌متر مربع)","Mean leaf area (cm²)"],
    ["measured_leaf_area_m2_per_plant","سطح برگ اندازه‌گیری‌شده هر بوته (مترمربع)","Measured leaf area/plant (m²)"],
    ["fruits_per_plant","میوه در هر بوته","Fruits/plant"],
    ["mean_fruit_fresh_mass_g","میانگین وزن میوه (گرم)","Mean fruit mass (g)"],
    ["fruit_dry_matter_fraction","کسر ماده خشک میوه (۰ تا ۱)","Fruit dry matter fraction (0–1)",false,1],
    ["fruit_carbon_fraction_dm","کسر کربن ماده خشک (۰ تا ۱)","Dry matter carbon fraction (0–1)",false,1],
    ["canopy_extinction_coefficient","ضریب خاموشی نور تاج","Canopy extinction coefficient"],
    ["incident_ppfd","نور ورودی تاج (PPFD)","Incident canopy PPFD"]
  ];
  const morphologyPanel = element("section");
  morphologyPanel.className="climate-card cs-group";
  const fruitPanel=element("section"); fruitPanel.className="climate-card cs-group";
  const fruitGrid=element("div"); fruitGrid.className="climate-grid cs-grid"; fruitPanel.append(fruitGrid);
  const morphologyGrid=element("div"); morphologyGrid.className="climate-grid cs-grid";
  const morphologyTitle = element("h3");
  morphologyPanel.append(morphologyTitle,morphologyGrid);
  const morphologyLabels = [];
  for (const [key,fa,en] of morphologySpec) {
    const label=element("label"), title=element("span"), input=element("input");
    input.type="text"; input.inputMode="decimal"; input.id="climate-morphology-"+key;
    label.append(title,input); (key.includes("fruit")?fruitGrid:morphologyGrid).append(label);
    morphologyFields[key]=input; morphologyLabels.push([title,fa,en]);
    input.addEventListener("input",onManualEdit);
  }
  function localizeMorphology(){
    const fa=i18n.getLocale()==="fa";
    morphologyTitle.textContent=fa?"معماری و فیزیولوژی گیاه":"Plant architecture & physiology";
    for(const [title,a,b] of morphologyLabels) title.textContent=fa?a:b;
  }
  localizeMorphology();
  q("climateExtraFields").append(morphologyPanel,fruitPanel);
  morphologyPanel.id="climateMorphologyPanel"; fruitPanel.id="climateFruitPanel";

  const advancedPanel=element("section"); advancedPanel.id="climateAdvancedPhysiology"; advancedPanel.className="climate-card cs-group";
  const advancedGrid=element("div"); advancedGrid.className="climate-grid cs-grid"; advancedPanel.append(advancedGrid);
  const advancedFields={};
  const vectorKeys=new Set(["hydraulic_k","hydraulic_c","heights_m","initial_psi"]);
  for(const key of ["parameter_reference", "vcmax25", "jmax25", "kc25", "ko25", "gamma25", "rd25", "ha_vcmax", "ha_jmax", "ha_kc", "ha_ko", "ha_gamma", "ha_rd", "oxygen", "alpha", "theta", "g0", "g1", "gs_max", "psi50_stomata", "psi_slope", "tau_open_s", "tau_close_s", "leaf_area_m2_plant", "leaf_temp_min_c", "leaf_temp_max_c", "psi_min", "psi_max", "ci_upper_ppm", "max_step_s", "max_interval_s", "initial_gs", "hydraulic_k", "hydraulic_c", "heights_m", "initial_psi"]){
    const label=element("label"), title=element("span"), input=element("input");
    title.textContent=key; input.type="text"; input.id="climate-advanced-"+key;
    if(key!=="parameter_reference"&&!vectorKeys.has(key))input.inputMode="decimal";
    if(vectorKeys.has(key))input.placeholder="[x, y, z]";
    label.append(title,input); advancedGrid.append(label); advancedFields[key]=input;
    input.addEventListener("input",onManualEdit);
  }
  const hydraulicPanel=element("section"); hydraulicPanel.className="climate-card cs-group";
  const hydraulicGrid=element("div"); hydraulicGrid.className="climate-grid cs-grid"; hydraulicPanel.append(hydraulicGrid);
  const hydraulicFields={};
  const hydraulicSpec=[
    ["atmospheric_pressure_kpa","فشار هوا (kPa)","Air pressure (kPa)",30,120],
    ["stomatal_water_conductance_mol_m2_s","هدایت روزنه‌ای آب (mol/m²/s)","Stomatal water conductance (mol/m²/s)",0,10],
    ["boundary_water_conductance_mol_m2_s","هدایت لایه مرزی (mol/m²/s)","Boundary conductance (mol/m²/s)",1e-8,100],
    ["hydraulic_conductance_mmol_m2_s_mpa","هدایت هیدرولیکی بر سطح برگ (mmol/m²/s/MPa)","Leaf-area hydraulic conductance (mmol/m²/s/MPa)",0,10000],
    ["root_water_potential_mpa","پتانسیل آب ریشه (MPa)","Root water potential (MPa)",-20,2],
    ["leaf_water_potential_mpa","پتانسیل آب برگ (MPa)","Leaf water potential (MPa)",-20,2],
    ["minimum_leaf_water_potential_mpa","حد پتانسیل آب برگ (MPa)","Leaf water potential limit (MPa)",-20,2],
    ["net_assimilation_umol_m2_s","جذب خالص کربن (µmol/m²/s)","Net assimilation (µmol/m²/s)",-200,200]
  ];
  for(const [key,fa,en] of hydraulicSpec){
    const label=element("label"), title=element("span"), input=element("input");
    const localize=()=>title.textContent=i18n.getLocale()==="fa"?fa:en;
    localize(); i18n.onLocaleChange(localize);
    input.type="text"; input.inputMode="decimal"; input.id="climate-hydraulic-"+key;
    label.append(title,input); hydraulicGrid.append(label); hydraulicFields[key]=input;
    input.addEventListener("input",onManualEdit);
  }
  q("climateExtraFields").append(hydraulicPanel);
  const historyLabel=element("label"), historyTitle=element("span"), historyInput=element("textarea");
  historyTitle.textContent="Dynamic forcing history (JSON)"; historyInput.id="climate-advanced-history"; historyInput.placeholder="[]";
  historyLabel.className="cs-wide"; historyLabel.append(historyTitle,historyInput); advancedGrid.append(historyLabel);
  historyInput.addEventListener("input",onManualEdit);
  q("climateExtraFields").append(advancedPanel);
  const physiologyForm=mountPhysiologyForm({element,i18n,onChange:onManualEdit,root:q("climateExtraFields")});
  const { payload: basePayload, validateReading } = createReadingForm({
    q, t, i18n, inputs, spectra, substrate, rangeInputs, openOverviewDetail,
    getSettings: () => settings, getEquipment: () => equipmentControls, getBank:()=>referenceBank,
  });
  function payload(options={}) {
    const data=basePayload(options), morphology={};
    for(const [key,fa,en,positive,max] of morphologySpec){
      const input=morphologyFields[key];
      if(!input.value.trim()) continue;
      const value=parseAssayInput(input.value);
      if(!Number.isFinite(value)||value<0||(positive&&value===0)||(max!==undefined&&value>max)){
        input.setAttribute("aria-invalid","true");
        throw Error(i18n.getLocale()==="fa"?fa:en);
      }
      input.removeAttribute("aria-invalid"); morphology[key]=value;
    }
    if(Object.keys(morphology).length) data.plant_morphology=morphology;
    const hydraulic={};
    for(const [key,fa,en,min,max] of hydraulicSpec){
      const input=hydraulicFields[key]; if(!input.value.trim())continue;
      const value=parseAssayInput(input.value);
      if(!Number.isFinite(value)||value<min||value>max){input.setAttribute("aria-invalid","true");throw Error(i18n.getLocale()==="fa"?fa:en);}
      input.removeAttribute("aria-invalid"); hydraulic[key]=value;
    }
    if(Object.keys(hydraulic).length)data.hydraulic_stomatal_inputs=hydraulic;
    const params={};
    for(const [key,input] of Object.entries(advancedFields)){
      if(!input.value.trim())continue;
      const value=key==="parameter_reference"?input.value.trim():vectorKeys.has(key)?JSON.parse(input.value):parseAssayInput(input.value);
      if(key!=="parameter_reference" && (vectorKeys.has(key)?(!Array.isArray(value)||value.length!==3||!value.every(Number.isFinite)):!Number.isFinite(value)))throw Error(key);
      params[key]=value;
    }
    if(Object.keys(params).length){if((params.parameter_reference||"").length<8)throw Error("parameter_reference (min 8 characters)");data.coupled_dynamic_parameters=params;}
    if(historyInput.value.trim()){const rows=JSON.parse(historyInput.value);if(!Array.isArray(rows)||rows.length>288)throw Error("Dynamic history: array, max 288");data.coupled_dynamic_history=rows;}
    return {...data,...physiologyForm.collect()};
  }
  const renderReading = createReadingView({ q, t, i18n, formatNumber, element, cropLabel });
  const renderSimpleReport = mountClimateReports({
    q, t, i18n, formatNumber, session, calculate, element,
    getDayReport: () => dayReport, getSavedReport: () => savedDashboardReport,
    getJournalRevision: () => journalRevision,
  });
  const refreshOverview = () => {
    const draft = {zone_id:q("climateZone").value.trim(),station_id:q("climateStation").value.trim(),timestamp:q("climateTimestamp").value,lightModes:Object.values(settings?.controls||{}).map(control=>control.value)};
    for (const [key,{input}] of inputs) {
      if (settings?.excluded(key)) continue;
      const value = parseAssayInput(input.value);
      if (Number.isFinite(value)) draft[key] = value;
    }
    const editing = Number.isFinite(draft.air_temp_c) || Number.isFinite(draft.rh_percent);
    const scope=scopeKey(activeOverviewScope());
    loadOverviewHistory();
    const fallback=[overviewLatest,savedDashboardReport].find(item=>readingScope(item?.reading)===scope);
    const daily=dayReport?.entries?.some(entry=>readingScope(entry.reading)===scope)?dayReport:null;
    const activeReport=readingScope(session.report?.reading)===scope?session.report:null;
    renderClimateOverview(activeReport || (!editing ? fallback : null), daily, i18n, selectedClimateReference(referenceBank), draft, overviewDay?.entries?.length ? overviewDay : daily??overviewDay??null);
    if(overviewDay)q("cvCharts").removeAttribute("title");

    renderSimpleReport();
  };

  function formatNumber(value, digits = 3) {
    return Number.isFinite(value)
      ? numberFormatter(i18n.getLocale(), { maximumFractionDigits: digits }).format(value)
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
    savedDashboardRevision++;
    if(savedDashboardReport&&!session.report)cloud?.invalidate();
    savedDashboardReport = null;
    session.invalidate();
    refreshOverview();
    if (!q("climateEmptyReport")) {
      renderEmptyReport();
      clearOverview();
    }
    q("climateStatus").textContent = "";
    q("climateExport").disabled = q("climateCopy").disabled = q("climatePrint").disabled = q("climatePdf").disabled = true;
  }

  function clearHistory() {
    solar?.clear();
    journalRevision++;
    savedDashboardRevision++;
    if(savedDashboardReport&&!session.report)cloud?.invalidate();
    savedDashboardReport = null;
    dayReport = null;
    cloud?.resetInsights();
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

    // Retain the stable field identifier used by existing navigation and validation.
    input.setAttribute("aria-label", key);
    title.id = "climate-label-" + key;
    input.setAttribute("aria-labelledby", title.id);
    if (index < 2) input.required = true;
    input.addEventListener("input", () => { input.removeAttribute("aria-invalid"); clearReport(); });
    label.append(title, input);
    q(index < 3 ? "climateFields" : key.startsWith("leaf_vpd_target_") ? "climateTargetFields" : "climateExtraFields").append(label);
    inputs.set(key, { title, input, unit });
  });

  function onManualEdit() {
    clearReport();
    scheduleManualCalculation();
  }

  function refreshSpectra() {
    for (const [key, {select,title}] of spectra) {
      const current = select.value;
      title.textContent = t(key);
      select.replaceChildren(new window.Option(t("none"), ""), ...Object.keys(referenceBank?.lux_per_ppfd || {}).map(s => new window.Option(t("lightSpectrum_"+s),s)));
      select.value = current;
    }
  }
  for (const [, , , key] of lightPairs) {
    const label=element("label"), title=element("span",t(key)), select=element("select");
    select.id="climate-"+key;
    select.setAttribute("aria-label",key);
    title.id="climate-label-"+key;
    select.setAttribute("aria-labelledby",title.id);
    label.append(title,select);
    q("climateExtraFields").append(label);
    spectra.set(key,{select,title});
    select.addEventListener("change",onManualEdit);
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
  substrate.addEventListener("change",onManualEdit);
  refreshSubstrate();
  for (const key of ["air_temp_c","rh_percent","rootzone_temp_c","rootzone_vwc_percent","co2_ppm","dli"]) {
    const group=element("section"), heading=element("h3",t(key)), grid=element("div");
    grid.className="climate-grid";
    const controls={};
    const titles={};
    for (const [name,textKey] of [["min","climateRangeMin"],["max","climateRangeMax"],["reference","targetSource"]]) {
      const label=element("label"), title=element("span",t(textKey)), input=element("input");
      input.id="climate-range-"+key+"-"+name;
      input.placeholder="—";
      if(name!=="reference")input.inputMode="decimal";else input.maxLength=500;
      label.append(title,input);grid.append(label);
      controls[name]=input;titles[name]=[title,textKey];
      input.addEventListener("input",onManualEdit);
    }
    group.className="cs-target-range";controls.reference.closest("label").hidden=true;
    group.append(heading,grid);
    q("climateTargetsPanel").append(group);
    rangeInputs.set(key,{controls,titles,heading});
  }

  function reset(initial = false) {

    window.clearTimeout(autoTimer);
    for(const input of [...Object.values(morphologyFields),...Object.values(advancedFields),...Object.values(hydraulicFields),...Object.values(physiologyForm.controls),historyInput]) input.value="";
    equipmentControls?.reset();
    solar?.reset();
    for (const { input } of inputs.values()) { input.value = ""; if(!initial)input.placeholder=""; }
    for (const {select} of spectra.values()) select.value="";
    substrate.value="";
    for (const {controls} of rangeInputs.values()) for (const field of Object.values(controls)) field.value="";
    q("climateTargetReference").value = "";
    q("climateTargetScope").value = "";
    q("climateTimestampMode").value="auto";
    q("climateTimestamp").value = localTime(new Date());
    q("climateHistoryDate").value = q("climateTimestamp").value.slice(0, 10);
    clearReport();
    clearHistory();
    if (!initial) { q("climateExpertCrop").value=""; q("climateExpertPeriod").value="day"; settings?.restoreModes(); targetPicker?.reset(); readingDraft?.save(); }
  }
  function compactRange(input,step) {
    const wrap=element("div");wrap.className="cs-stepper cs-target-stepper";
    const button=sign=>{const b=element("button",sign<0?"−":"+");b.type="button";b.setAttribute("aria-label",sign<0?"−":"+");b.onclick=()=>{const v=parseAssayInput(input.value);input.value=String(Math.round(((Number.isFinite(v)?v:0)+sign*step)*100)/100);input.dispatchEvent(new Event("input",{bubbles:true}));};return b;};
    input.before(wrap);wrap.append(button(-1),input,button(1));
  }
  for(const [metric,{controls}] of rangeInputs)for(const f of [controls.min,controls.max])compactRange(f,metric==="co2_ppm"?25:1);
  for(const key of ["leaf_vpd_target_min_kpa","leaf_vpd_target_max_kpa"])compactRange(inputs.get(key).input,.1);
  reset(true);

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
        formatRecordedTime(reading.timestamp,i18n.getLocale()), `${formatNumber(reading.air_temp_c)} °C`,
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

  let pendingHistory;
  function loadHistory(){
    const scope=JSON.stringify(["climateHistoryDate","climateZone","climateStation"].map(id=>q(id).value.trim()));
    if(pendingHistory?.scope===scope&&pendingHistory.revision===journalRevision)return pendingHistory.promise;
    const promise=readHistory();
    pendingHistory={scope,revision:journalRevision,promise};
    const release=()=>{if(pendingHistory?.promise===promise)pendingHistory=null;};
    promise.then(release,release);
    return promise;
  }
  async function readHistory() {
    clearHistory();
    const revision = journalRevision;
    const day = q("climateHistoryDate").value;
    const zone = q("climateZone").value.trim();
    const station = q("climateStation").value.trim();
    if (!day || !zone) return;
    try {
      const data = await readClimateDayV1(api, {day, zone, station}, t("journalError"));
      if (revision !== journalRevision) return;
      dayReport = data;
      cloud?.resetInsights();
      renderHistory(data);
      if(data.entries.length>1){
        const { observations } = journalClimateObservations(data.entries);
        observations.forEach((row, i) => {
          const ppfd = data.entries[i].light_snapshot?.inside?.ppfd_umol_m2_s;
          if (Number.isFinite(ppfd)) row.ppfd_umol_m2_s = ppfd;
        });
        void api.postJson("/climate/analyze",{data:{observations}},t("invalid")).then(result=>{
          if(revision!==journalRevision||dayReport!==data)return;
          data.learning=result.streams?.[0]?.vpd_learning;
          const daily=result.streams?.[0]?.daily?.find(row=>row.local_date===day);
          data.dli_mol_m2_day=daily?.dli_mol_m2_day??null;
          data.estimatedLight=data.entries.some(entry=>entry.light_snapshot?.inside?.method==="spectral_estimate");
          data.light_time_coverage_fraction=daily?.light_time_coverage_fraction??null;
          refreshOverview();
          cloud?.resetInsights();
        }).catch(error=>{
          if(revision===journalRevision&&dayReport===data)
            q("climateHistoryStatus").textContent=t("journalError")+" · "+error.message;
        });
      }
      if (data.entries?.length && !session.report) {
        const token = ++savedDashboardRevision;
        const latest = data.entries.at(-1);
        void api.postJson("/climate/manual-reading", latest.reading, t("invalid")).then(report => {
          if (token !== savedDashboardRevision || revision !== journalRevision || session.report) return;
          savedDashboardReport = {...report, stored: true};
          publishClimateSummary(publicInfo,savedDashboardReport,data.entries);
          if(q("climateDetailPanel").dataset.navigationKey==="online"&&!cloud?.getReport())cloud?.showLocal();
          else cloud?.resetInsights();
          refreshOverview();
        }).catch(error=>{
          if(token===savedDashboardRevision&&revision===journalRevision&&!session.report)
            q("climateHistoryStatus").textContent=t("journalError")+" · "+error.message;
        });
      }
      refreshOverview();
      q("climateJournalAnalyze").disabled = q("climateHistoryExport").disabled = q("climateHistoryPrint").disabled = q("climateHistoryPdf").disabled = !data.entries.length;
    } catch (error) {
      if (revision === journalRevision) q("climateHistoryStatus").textContent = `${t("journalError")} · ${error.message}`;
    }
  }

  async function calculate(save, automatic = false) {
    window.clearTimeout(autoTimer);
    if (busy) {if(!save)return false;while(busy)await new Promise(resolve=>setTimeout(resolve,35));}
    if (!automatic && !validateReading()) return false;
    const revision = session.revision;
    const origin = q("climateDetailPanel").dataset.navigationKey;
    busy = true;
    consult.disabled = record.disabled = q("climateCalculate").disabled = q("climateSave").disabled = q("climateApplyReading").disabled = save;
    try {
      // Each deliberate save is a new observation, unless the grower has
      // selected a historical/manual timestamp. Capture the real clock only.
      if(save&&q("climateTimestampMode").value==="auto"){
        const now=new Date();
        q("climateTimestamp").value=localTime(now)+":"+String(now.getSeconds()).padStart(2,"0");
      }
      const issues=[];
      const submitted = payload({preview:automatic&&!save,issues});
      if (!save && session.matches(submitted)) {
        q("climateStatus").textContent=issues.join(" · ");
        if (!automatic) openOverviewDetail("report");
        return true;
      }
      const endpoint = save ? "/climate/journal" : "/climate/manual-reading";
      const data = await api.postJson(endpoint, submitted, t("invalid"));
      if(save&&data?.stored)publishClimateSummary(publicInfo,data);
      if (!session.accept(revision, submitted, data)) return false;
      if(save && data.reading){
        const day=data.reading.timestamp.slice(0,10);
        const key=readingScope(data.reading);
        const entries=(overviewDay?.day===day&&overviewScope===key?overviewDay.entries:[])||[];
        overviewScope=key;
        ++overviewRequest;
        overviewLatest=data;
        overviewDay={...overviewDay,day,entries:[...entries.filter(e=>Date.parse(e.reading.timestamp)!==Date.parse(data.reading.timestamp)||readingScope(e.reading)!==key),data].sort((a,b)=>Date.parse(a.reading.timestamp)-Date.parse(b.reading.timestamp))};
      }
      refreshOverview();
      renderReading(data);
      saveLatestClimateReading(data);
      q("climateExport").disabled = q("climateCopy").disabled = q("climatePrint").disabled = q("climatePdf").disabled = false;
      q("climateStatus").textContent = issues.length ? issues.join(" · ") : save ? t(data.inserted ? "readingSaved" : "alreadySaved") : "";
      if (!automatic && !q("climateDetailPanel").hidden && q("climateDetailPanel").dataset.navigationKey === origin) openOverviewDetail("report");
      if (save) {
        loadOverviewHistory(true);
        q("climateHistoryDate").value = data.reading.timestamp.slice(0, 10);
        readingDraft?.save();
        pendingHistory=null;
        void loadHistory();
      }
      return true;
    } catch (error) {
      if (revision === session.revision) q("climateStatus").textContent = error.status === 409
        ? t("readingConflict") : error.message;
      return false;
    } finally {
      busy = false;
      consult.disabled = record.disabled = q("climateCalculate").disabled = q("climateSave").disabled = q("climateApplyReading").disabled = false;
    }
  }

  function cropLabel(key) {
    const field=referenceBank?.field_profiles?.[key];
    if(field)return i18n.t("climate.ai.field")+" · "+(field[i18n.getLocale()]??field.en);
    const guide=referenceBank?.crop_consultation?.[key];
    if(guide && ["fa","en"].includes(i18n.getLocale()))return guide[i18n.getLocale()];
    if(guide && ["banana","papaya","pineapple"].includes(key))return i18n.t("climate.ask."+key);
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
    settings?.syncModes();
    cloud?.resetInsights();
    lightPicker?.setBank(bank);
    if (!q("climateV4References").hidden) renderReferences(referenceBank,i18n);
    for (const key of bank.crop_catalog || Object.keys(bank.greenhouse_climate_profiles)) {
      const option = element("option", cropLabel(key));
      option.value = key;
      q("climateExpertCrop").append(option);
    }
    readingDraft?.restore("climateExpertCrop");
    cloud?.resetInsights();
    targetPicker?.refresh();
    if (!q("climateDetailPanel").hidden && q("climateDetailPanel").dataset.navigationKey === "crop") selectClimateDetail("crop",i18n,onBack);
    refreshOverview();
    scheduleManualCalculation();
  }).catch(error => { q("climateStatus").textContent = error.message; });
  q("climateExpertCrop").addEventListener("change", clearReport);
  q("climateExpertPeriod").addEventListener("change", clearReport);
  q("climateCopy").addEventListener("click", async () => {
    if (!session.report) return;
    const revision=session.revision;
    try {
      await copyText(farmerReportText(q("climateResult")), i18n.t("errors.copyFailed"));
    } catch (error) { if(revision===session.revision)q("climateStatus").textContent = error.message; }
  });
  const getReading = () => session.report?.reading;
  lightPicker = mountLightPlanner({ api, i18n, exportReport, getReading, getSnapshot: () => session.report?.light_snapshot });
  engineeringTools = mountClimateEngineering({ api, i18n, exportReport, getReading });
  cloud = mountClimateCloud({api,i18n,getContext:crop=>solar?.context(crop)??{},getDay:()=>dayReport,getBank:()=>referenceBank,
    getLocalReport:()=>[session.report,overviewLatest,savedDashboardReport].find(item=>readingScope(item?.reading)===scopeKey(activeOverviewScope())),
    onBack,openReadings:()=>openOverviewDetail("readings")});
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
  setMode(false);
  const consult=element("button",i18n.t("climate.ask.consult"));
  consult.type="button";
  consult.dataset.i18n="climate.ask.consult";
  const record=element("button",t("saveReading"));
  record.type="button";
  record.dataset.i18n="science.saveReading";
  record.addEventListener("click",async()=>{
    if(!busy&&validateReading())await calculate(true,true);
  });
  q("climateTargetsPanel").append(record);
  q("climateSettingsActions").prepend(consult);
  consult.onclick=async()=>{
    const panel=q("climateDetailPanel"),origin=panel.dataset.navigationKey;
    if(busy||!validateReading())return;
    window.clearTimeout(autoTimer);
    if(!await calculate(false,true)||panel.hidden||panel.dataset.navigationKey!==origin||!session.report)return;
    q("climateHistoryDate").value=session.report.reading.timestamp.slice(0,10);
    readingDraft?.save();
    openOverviewDetail("online");
    void loadHistory();
  };
  q("climateApplyReading").addEventListener("click", async () => {
    const panel = q("climateDetailPanel");
    const action = panel.dataset.navigationKey;
    if (["readings", "calculate"].includes(action)) {
      if (!readingDraft?.save()) return;
      if (!validateReading()) return;
      if (!await calculate(true, true)) return;
      refreshOverview();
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
    restoreSettingsOrder();
    const key=action || "overview";
    setMode(false);
    selectClimateDetail(key,i18n,onBack);
    solar?.place(key);
    cloud?.place(key);
    record.hidden=consult.hidden=true;
    if (key === "overview") { refreshOverview(); loadOverviewHistory(true); scheduleManualCalculation(); return; }
    if (["readings","calculate"].includes(key)) { applySettingsOrder(); settings?.localize(); settings?.syncModes(); refreshOverview(); }
    if (key === "reports") {renderSimpleReport();cloud.showLocal();
      const host=q("climateSimpleReport");
      if(!q("climateExpertQuestion")){
        const button=element("button",i18n.t("climate.ai.chat"));button.id="climateExpertQuestion";
        button.type="button";button.dataset.i18n="climate.ai.chat";
        button.onclick=()=>openOverviewDetail("online");host.append(button);
      }
    }
    if (key === "online") cloud.showLocal();
    if (key === "history") void loadHistory();
    if (key === "reference") renderReferences(referenceBank,i18n);
    targetPicker?.refresh();
    revealClimateControl(key);
  }
  function openCard(action) {
    if (action === "reports") { renderSimpleReport(); q("climateSimpleDownload").click(); return; }
    const field = inputs.get(action==="ppfd_umol_m2_s"&&settings?.controls["climate-unit-inside"]?.value==="lux"?"illuminance_lux":action);
    if (field) return edit(field.input, field.title.textContent);
    const id = {zone:"climateZone", crop:"climateExpertCrop", period:"climateExpertPeriod"}[action];
    if (id) return edit(q(id), climateText(i18n.getLocale(), action === "zone" ? "zone_id" : action));
    openOverviewDetail(action);
  }
  bindClimateOverview({openDetail:openCard, refresh:refreshOverview, setOffline:()=>openOverviewDetail("readings")});
  function onView() {
    refreshOverview();
    scheduleManualCalculation();
    loadOverviewHistory(true);
    void loadHistory();
  }
  q("climateDetailPanel").addEventListener("keydown",event=>{
    if(event.key==="Escape"&&!event.defaultPrevented){
      event.preventDefault();
      if(!event.repeat)onBack();
    }
  });
  function scheduleManualCalculation() {
    window.clearTimeout(autoTimer);
    autoTimer = window.setTimeout(() => {
      if (busy) { scheduleManualCalculation(); return; }
      const air = parseAssayInput(inputs.get("air_temp_c").input.value);
      const rh = parseAssayInput(inputs.get("rh_percent").input.value);
      if (!Number.isFinite(air) || !Number.isFinite(rh) || !q("climateZone").value.trim()) return;
      void calculate(false, true);
    }, 450);
  }
  targetPicker = mountTargetPicker({i18n,edit,getBank:()=>referenceBank,rangeInputs,inputs,onChange:()=>{readingDraft?.save();refreshOverview();scheduleManualCalculation();}});
  equipmentControls = mountEquipment(onManualEdit);
  settings=mountApprovedSettings({inputs,spectra,substrate,i18n,getBank:()=>referenceBank});
  solar=mountPhotoperiod({api,i18n,q,formatNumber,exportReport});
  const accordionSpecs=[
    [q("climateContextPanel"),"اطلاعات پایه و محصول","Basic information"],
    [q("climateMeasurementPanel"),"دما و رطوبت","Temperature & humidity"],
    [q("climateExtraFields").querySelector('[data-cs-group="leaf"]'),"دمای سطح برگ","Leaf surface temperature"],
    [q("climateExtraFields").querySelector('[data-cs-group="light"]'),"نور و تابش","Light & radiation"],
    [q("climateExtraFields").querySelector('[data-cs-group="root"]'),"برگ و محیط ریشه","Leaf & root zone"],
    [q("climateExtraFields").querySelector('[data-cs-group="gas"]'),"گازها و جریان هوا","Gas & airflow"],
    [morphologyPanel,"ساختار گیاه","Plant architecture"],[fruitPanel,"بار میوه","Fruit load"],
    [q("climateExtraFields").querySelector(".cs-solar-card"),"موقعیت، روز و شب","Location & photoperiod"],
    [q("climateEquipmentPanel"),"تجهیزات گلخانه","Equipment"],
    [q("climateTargetsPanel"),"محدوده‌های هدف علمی","Scientific targets"],
    [hydraulicPanel,"هیدرولیک و تبادل گاز برگ","Leaf hydraulics & gas exchange"],
    [advancedPanel,"فیزیولوژی پیشرفته و کالیبراسیون","Advanced physiology & calibration"]
  ];
  const extraRoot=q("climateExtraFields");
  // Move the existing cards only; restore canonical parents before another route.
  const grouped=key=>extraRoot.querySelector('[data-cs-group="'+key+'"]');
  const orderedCards=[q("climateContextPanel"),q("climateMeasurementPanel"),
    grouped("light"),grouped("leaf"),grouped("root"),fruitPanel,grouped("gas"),
    extraRoot.querySelector(".cs-solar-card"),q("climateEquipmentPanel"),
    q("climateTargetsPanel"),morphologyPanel,hydraulicPanel,
    advancedPanel,...physiologyForm.panels].filter(Boolean);
  const settingsCards=[...new Set(orderedCards)];
  const origins=new Map();
  function applySettingsOrder(){
    if(origins.size)return;
    const anchor=q("climateSettingsActions");
    for(const node of settingsCards){
      const marker=document.createComment("climate-settings-position");
      node.before(marker); origins.set(node,marker); anchor.before(node); node.hidden=false;
    }
    q("climateExtraPanel").hidden=!extraRoot.children.length;
  }
  function restoreSettingsOrder(){
    for(const [node,marker] of origins){marker.replaceWith(node);}
    origins.clear();
  }

  for(const [node] of accordionSpecs)if(node?.parentElement===extraRoot)extraRoot.append(node);
  for(const [node,fa,en] of accordionSpecs){
    if(!node)continue;
    node.classList.add("cl134-fold");
    const button=element("button");button.type="button";button.className="cl134-toggle";
    button.setAttribute("aria-expanded","false");
    const localize=()=>button.textContent=i18n.getLocale()==="fa"?fa:en;
    localize();i18n.onLocaleChange(localize);
    node.prepend(button);
    button.onclick=()=>{const open=node.classList.toggle("cl134-open");button.setAttribute("aria-expanded",String(open));};
  }
  readingDraft = bindFormDraft(draftKey, q("climateDetailPanel"), {
    ...Object.fromEntries(Object.entries(morphologyFields).map(([k,v])=>["morphology_"+k,v])),
    ...Object.fromEntries(Object.entries(advancedFields).map(([k,v])=>["advanced_"+k,v])),
    ...Object.fromEntries(Object.entries(hydraulicFields).map(([k,v])=>["hydraulic_"+k,v])),
    advanced_history:historyInput,
    ...Object.fromEntries(Object.entries(physiologyForm.controls).map(([k,v])=>["physiology_"+k,v])),
    ...settings.controls,
    ...solar.fields,
    ...draftFields(["climateZone", "climateStation", "climateTimestamp", "climateTimestampMode", "climateTargetReference", "climateTargetScope",
      "climateExpertCrop", "climateExpertPeriod", "climateHistoryDate"]),
    ...Object.fromEntries(Array.from(inputs, ([key, field]) => [key, field.input])),
    rootzone_substrate:substrate,
    ...Object.fromEntries(Array.from(spectra, ([key, field]) => [key, field.select])),
    ...Object.fromEntries(Array.from(rangeInputs, ([key, {controls}]) => Object.entries(controls).map(([name,input])=>[key+"_"+name,input])).flat()),
    ...Object.fromEntries(Array.from(q("climateEquipmentFields").querySelectorAll("select"), field => [field.id, field])),
  }, { skipRestore: legacyDemoDraft, onFailure: () => { q("climateStatus").textContent = i18n.t("errors.saveFailed"); } });
  const timestampMode=q("climateTimestampMode"),timestampField=q("climateTimestamp");
  function localizeTimestampMode(){
    const fa=i18n.getLocale()==="fa";
    timestampMode.options[0].textContent=fa?"زمان ثبت خودکار":"Automatic recording time";
    timestampMode.options[1].textContent=fa?"زمان ثبت دستی":"Manual recording time";
    timestampMode.setAttribute("aria-label",fa?"روش تعیین زمان ثبت":"Recording time mode");
  }
  localizeTimestampMode();i18n.onLocaleChange(localizeTimestampMode);
  if(timestampMode.value==="auto")timestampField.value=localTime(new Date());
  timestampField.addEventListener("input",()=>{timestampMode.value="manual";readingDraft.save();});
  timestampMode.addEventListener("change",()=>{if(timestampMode.value==="auto")timestampField.value=localTime(new Date());clearReport();readingDraft.save();refreshOverview();scheduleManualCalculation();});
  settings.restoreModes(legacyDemoDraft ? null : savedDraft);equipmentControls.localize();
  for(const control of Object.values(settings.controls)) control.addEventListener("change",onManualEdit);
  for (const {input} of inputs.values()) input.addEventListener("input", scheduleManualCalculation);
  for (const id of ["climateZone", "climateStation", "climateTimestamp", "climateTargetReference", "climateExpertCrop", "climateExpertPeriod"]) {
    q(id).addEventListener("change", scheduleManualCalculation);
  }
  refreshOverview();
  scheduleManualCalculation();
  i18n.onLocaleChange(() => {
    localizeMorphology();
    if (!q("climateDetailPanel").hidden) { const key=q("climateDetailPanel").dataset.navigationKey; restoreSettingsOrder(); selectClimateDetail(key,i18n,onBack); if(["readings","calculate"].includes(key))applySettingsOrder(); }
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
  return {renderDetail, onView,cancel:cloud.cancel};
}

// Keep provisional form text separate from saved samples and scientific results.
function bindFormDraft(key, root, controls, { onFailure = () => {}, skipRestore = false } = {}) {
  const fields = () => Object.entries(typeof controls === "function" ? controls() : controls);
  const saved = skipRestore ? null : storageGet(key, null);
  let failed = false;

  function restore(name) {
    const field = fields().find(([key]) => key === name)?.[1];
    const value = saved?.[name];
    if (!field || typeof value !== "string") return;
    if (field.tagName === "SELECT" && !Array.from(field.options).some(option => option.value === value)) return;
    field.value = value;
  }

  function save() {
    const values = {...Object.fromEntries(fields().map(([name, input]) => [name, input.value])),__userEdited:true};
    const savedSuccessfully = storageSet(key, values);
    if (!savedSuccessfully && !failed) onFailure();
    failed = !savedSuccessfully;
    return savedSuccessfully;
  }

  for (const [name] of fields()) restore(name);
  function onEdit(event) {
    if (fields().some(([, input]) => input === event.target)) save();
  }
  root.addEventListener("input", onEdit);
  root.addEventListener("change", onEdit);
  return { restore, save };
}

function draftFields(ids) {
  return Object.fromEntries(ids.map(id => [id, document.getElementById(id)]));
}

