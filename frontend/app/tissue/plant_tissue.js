import { workspaceRoutes } from "./routes.js";
import "../../i18n/tissue/i18n_register.js";
import { batchLabel } from "./batch_credit_labels.js";
import { numericDocument } from "../../runtime/data_contract.js";
// OWNER LAW — MODULE REMOVABILITY (AGENTS.md): every function must preserve other domains when this domain or its UI is physically removed. Cross-domain runtime coupling is forbidden; violations block acceptance.
import { createLatestRequestGate } from "../../request_gate.js";
import { tissueProfiles, tissueDiagnoses } from "./archive.js";
import { byId as q } from "../element_lookup.js";
import { createTissueRequest } from "./tissue_request.js";
import { createTissueReport, bindTissueOutput } from "./tissue_report.js";
import { bindJsonTransfer, downloadBlob, downloadJson } from "../download.js";
import { storageGet, storageSet } from "../storage.js";
import { mountTissueMobile } from "./tissue_mobile.js";
import { tissueSampleSummary, tissueChartModel } from "./tissue_visuals.js";

import { parseAssayInput } from "../formatting.js";
import { filterTissueHistory, tissueHistoryComparison, validSamplingDate, renderTissueHistory, renderTissueMultiTrend } from "./tissue_history.js";

const macro = ["N", "P", "K", "Mg", "Ca", "S", "Si"];
const trace = ["Fe", "Mn", "Zn", "B", "Cu", "Mo", "Na", "Cl"];
const commercial = ["N_NO3", "N_NH4", "P", "K", "Mg", "Ca", "S", "Fe", "Mn", "Zn", "B", "Cu", "Si", "Mo", "Na", "Cl"];
const assayDraftKey = "horticalc.tissue.assayDraft.v1";

function mountPlantTissue({ api, i18n, onNavigate, onBack }) {
  const t = (key) => i18n.t("tissue." + key);
  const mode = q("tissueMode");
  const profile = q("tissueProfile");
  const name = q("tissueName");
  const table = q("tissueTable").querySelector("tbody");
  const inputs = new Map();
  const cells = new Map();
  let factory = [];
  let wueReferences = [];
  const wueSelect = q("tissueWueReference");
  let diagnosisRefs = [];
  const diagnosisSelect = q("tissueDiagnosisReference");
  let custom = [];
  let savedDiagnoses = [];
  let editingDiagnosis = null;
  let result = null;
  let comparisons = [];
  const analysisGate = createLatestRequestGate();
  const profileSaveGate = createLatestRequestGate();
  let opened = false;
  let opening = false;
  let resultInput = null;
  let mobileView;
  let assayDraft;
  const farmerReport = bindTissueOutput(q, i18n, errorMessage);
  q("tissueHistoryElement").replaceChildren(...[...macro, ...trace].map(key => option(key, key)));
  function refreshOverview() {
    const summary = tissueSampleSummary(savedDiagnoses, diagnosisRefs);
    q("tissueOverviewSamples").textContent = formatDiagnosticNumber(summary.samples);
    q("tissueOverviewCrops").textContent = formatDiagnosticNumber(summary.crops);
    q("tissueOverviewDate").textContent = summary.lastDate || "—";
    const model = tissueChartModel(result?.rows);
    q("tissueOverviewMeasured").textContent = model.measured ? formatDiagnosticNumber(model.classified) + "/" + formatDiagnosticNumber(model.measured) : "—";
    const selected = q("tissueSavedDiagnosis").value;
    q("tissueDiagnosisUpdate").disabled = !result?.rows || !editingDiagnosis || selected === "" || savedDiagnoses[Number(selected)] !== editingDiagnosis;
    q("tissueViewReport").disabled = !result;
    q("tissueDeficiencyOpen").disabled = !result?.rows;
    q("tissueEditSample").disabled = selected === "";
    refreshSampleDetails();
    const summaryRoot = q("tissueDiagnosticSummary");
    summaryRoot.replaceChildren();
    if (result?.rows) {
      const statusCard = document.createElement("div");
      reportLine(statusCard, t("deficiencySection"), "h4");
      reportLine(statusCard, t("sufficient") + ": " + formatDiagnosticNumber(model.counts.sufficient) + " / " + formatDiagnosticNumber(model.classified));
      for (const key of ["below", "above", "toxicity"]) reportLine(statusCard, t(key) + ": " + formatDiagnosticNumber(model.counts[key]));
      reportLine(statusCard, t("unclassifiedMeasured") + ": " + formatDiagnosticNumber(model.measured - model.classified));
      const adviceCard = document.createElement("div");
      reportLine(adviceCard, t("priorityTitle"), "h4");
      for (const row of result.rows.filter(row => result.priorities.includes(row.element) || row.action === "resample")) {
        reportLine(adviceCard, row.element + " · " + formatDiagnosticNumber(row.value) + " " + row.unit + " · " + t(row.action));
      }
      if (!adviceCard.querySelector("p")) reportLine(adviceCard, t("noPriority"));
      reportLine(adviceCard, t("noDoseInference"));
      summaryRoot.append(statusCard, adviceCard);
    }
    mobileView?.render();
  }
  function refreshSampleDetails() {
    const root = q("tissueSampleDetails");
    root.replaceChildren();
    const ref = mode.value === "diagnosis" ? diagnosisRefs.find(item => item.id === diagnosisSelect.value) : null;
    const entries = [
      [t("historySample"), ref ? q("tissueDiagnosisName").value.trim() : ""],
      [t("labSampleId"), ref ? q("tissueLabSampleId").value.trim() : ""],
      [t("cropLabel"), ref ? t(ref.crop) : ""],
      [t("stageLabel"), ref ? t(ref.stage) : ""],
      [t("organLabel"), ref ? t(ref.organ) : ""],
      [t("sampleDate"), ref ? q("tissueSampleDate").value : ""],
      [t("sampleGroup"), ref ? q("tissueSampleGroup").value.trim() : ""],
      [t("labStatus"), result?.rows ? t("analyzed") : t("notAnalyzed")],
      [t("measuredResults"), result?.rows ? result.rows.filter(row => Number.isFinite(row.value)).map(row => row.element).join(", ") : ""]
    ];
    for (const [label, value] of entries) {
      reportLine(root, label, "dt");
      reportLine(root, value || "—", "dd");
    }
  }
  function refreshHistory() {
    refreshOverview();
    const selected = q("tissueSavedDiagnosis").value;
    const anchor = selected === "" ? null : savedDiagnoses[Number(selected)];
    const key = q("tissueHistoryElement").value;
    const rows = filterTissueHistory(savedDiagnoses, q("tissueHistorySearch").value);
    q("tissueHistoryCount").textContent = formatDiagnosticNumber(rows.length) + " / " + formatDiagnosticNumber(savedDiagnoses.length);
    renderTissueHistory(q("tissueHistoryTable"), q("tissueHistoryTrend"), rows, tissueHistoryComparison(savedDiagnoses, anchor, key), key, macro.includes(key) ? "%" : "mg/kg", t, formatDiagnosticNumber, refId => {
      const ref = diagnosisRefs.find(item => item.id === refId);
      return ref ? referenceLabel(ref) : refId;
    });
    const reference = diagnosisRefs.find(ref => ref.id === anchor?.input?.reference_id);
    renderTissueMultiTrend(q("tissueHistoryMultiTrend"), savedDiagnoses, anchor, reference, t, formatDiagnosticNumber);
  }
  q("tissueHistorySearch").addEventListener("input", refreshHistory);
  q("tissueHistoryElement").addEventListener("change", refreshHistory);

  function status(message) { q("tissueStatus").textContent = message; }
  function invalidate() {
    sampleExport.disabled=true;
    q("tissueDiagnosisUpdate").disabled = q("tissueDiagnosisSave").disabled = true;
    analysisGate.invalidate();
    profileSaveGate.invalidate();
    farmerReport.clear();
    result = null;
    resultInput = null;
    refreshOverview();

    cells.forEach((cell) => { cell.textContent = ""; });
    for (const id of ["tissueCompare", "tissueExport"]) q(id).disabled = true;
    q("tissueDiagnosisReport").replaceChildren();
    status("");
  }
  function activeKeys() { return mode.value === "commercial" ? commercial : [...macro, ...trace]; }
  function drawRows() {
    table.replaceChildren();
    q("plantTissueDialog").dataset.tissueMode=mode.value;
    inputs.clear();
    cells.clear();
    for (const key of activeKeys()) {
      const row = table.insertRow();
      const label = row.insertCell();
      label.textContent = key + (mode.value !== "commercial" && !macro.includes(key) ? " (mg/kg)" : " (%)");
      const input = document.createElement("input");
      input.inputMode = "decimal";
      input.dataset.tissueElement = key;
      input.setAttribute("aria-label", label.textContent);
      input.addEventListener("input", invalidate);
      row.insertCell().append(input);
      inputs.set(key, input);
      cells.set(key, row.insertCell());
    }
    invalidate();
  }
  function option(label, value) {
    const item = document.createElement("option");
    item.textContent = label;
    item.value = value;
    return item;
  }
  function options(selected = "") {
    profile.replaceChildren(option(t("manual"), ""));
    factory.forEach((item, index) => profile.add(option(item.name, "f:" + index)));
    custom.forEach((item, index) => profile.add(option(item.name, "u:" + index)));
    profile.value = selected;
    const editable = profile.value.startsWith("u:");
    q("tissueUpdate").disabled = !editable;
    q("tissueDelete").disabled = !editable;
  }
  function wueOptions(selected = "") {
    const kind = profile.value.split(":")[0];
    const index = Number(profile.value.split(":")[1]);
    const factoryProfile = kind === "f" ? factory[index] : null;
    const available = factoryProfile ? wueReferences.filter(ref => factoryProfile.wue_reference_ids?.includes(ref.id)) : wueReferences;
    wueSelect.replaceChildren(option(t("manual"), ""));
    for (const ref of available) {
      const value = ref.value_g_dry_per_l ?? ref.range_g_dry_per_l?.join("–");
      wueSelect.add(option(t(ref.crop) + " | " + value + " g/L", ref.id));
    }
    wueSelect.value = available.some(ref => ref.id === selected) ? selected : "";
    const ref = available.find(item => item.id === wueSelect.value);
    q("tissueWueContext").textContent = ref ? t(ref.context_key) : "";
  }
  wueSelect.addEventListener("change", () => {
    const ref = wueReferences.find(item => item.id === wueSelect.value);
    q("tissueWue").value = ref?.value_g_dry_per_l == null ? "" : String(ref.value_g_dry_per_l);
    wueOptions(wueSelect.value);
    invalidate();
  });
  function choose() {
    const [kind, index] = profile.value.split(":");
    const selected = kind === "f" ? factory[Number(index)] : custom[Number(index)];
    inputs.forEach((input, key) => {
      const value = selected?.composition?.[key];
      input.value = value == null || (kind === "f" && value === 0) ? "" : String(value);
    });
    name.value = selected?.name || "";
    q("tissueWue").value = selected?.wue == null ? "" : String(selected.wue);
    options(profile.value);
    wueOptions(selected?.wue_reference_id || "");
    invalidate();
  }
  const { requestData } = createTissueRequest({ q, t, inputs, mode, diagnosisSelect, getReferences: () => diagnosisRefs });
  function errorMessage(error) {
    status(t("invalid") + (typeof error?.message === "string" && error.message !== t("invalid") ? ": " + error.message : ""));
  }
  const { formatDiagnosticNumber, reportLine, renderDiagnosis, renderCalculationReport } = createTissueReport({
    q, t, i18n, mode, wueSelect, farmerReport, referenceLabel, cells, contextNow: () => ({ diagnosisRefs, wueReferences, resultInput }),
  });
  async function calculate() {
    if (!opened) return null;
    sampleExport.disabled=true;
    q("tissueDiagnosisUpdate").disabled = q("tissueDiagnosisSave").disabled = true;
    const version = analysisGate.reserve();
    profileSaveGate.invalidate();
    farmerReport.clear();
    result = null;
    resultInput = null;
    refreshOverview();

    cells.forEach((cell) => { cell.textContent = ""; });
    for (const id of ["tissueCompare", "tissueExport"]) q(id).disabled = true;
    try {
      const tissue = mode.value === "tissue";
      const endpoint = mode.value === "diagnosis" ? "/plant-tissue/diagnose" : tissue ? "/plant-tissue/calculate" : "/plant-tissue/commercial";
      const input = requestData();
      const data = await api.postJson(endpoint, input, t("invalid"));
      if (!analysisGate.isCurrent(version)) return null;
      result = data;
      resultInput = input;
      if (data.rows) {
        renderDiagnosis(data);
        sampleExport.disabled=false;
        refreshOverview();

        q("tissueDiagnosisSave").disabled = false;
        q("tissueExport").disabled = false;
        status(t("done"));
        return data;
      }
      cells.forEach((cell, key) => {
        const value = data.targets_mg_per_l[tissue && key === "N" ? "N_total" : key];
        cell.textContent = formatDiagnosticNumber(value);
      });
      renderCalculationReport(data);
      refreshOverview();
      q("tissueCompare").disabled = false;
      q("tissueExport").disabled = false;
      status(t("done"));
      return data;
    } catch (error) {
      if (analysisGate.isCurrent(version)) { invalidate(); errorMessage(error); }
      return null;
    }
  }
  function persist(next) {
    if(JSON.stringify(tissueProfiles.read())!==JSON.stringify(custom))throw Error(i18n.t("errors.saveFailed"));
    tissueProfiles.write(next);
    custom = next;
  }
  async function save(update) {
    const version = profileSaveGate.reserve();
    const selected = profile.value;
    try {
      const label = name.value.trim();
      if (!label || label.length > 160) throw new Error(t("invalid"));
      const input = requestData();
      const index = update && profile.value.startsWith("u:") ? Number(profile.value.slice(2)) : -1;
      if (factory.some((item) => item.name === label) || custom.some((item, i) => i !== index && item.name === label)) {
        status(t("duplicate")); return;
      }
      const data = await api.postJson("/plant-tissue/calculate", input, t("invalid"));
      if (!profileSaveGate.isCurrent(version) || profile.value !== selected || name.value.trim() !== label || data.method !== "hydrobuddy-tissue-wue-dry-mass") return;
      const next = [...custom];
      const entry = { name: label, composition: input.composition, wue: input.wue_g_dry_per_l, wue_reference_id: wueSelect.value || null };
      if (index >= 0) next[index] = entry; else next.push(entry);
      persist(next);
      options("u:" + (index < 0 ? next.length - 1 : index));
      status(t("saved"));
    } catch (error) { if (profileSaveGate.isCurrent(version)) errorMessage(error); }
  }
  function reset() {
    editingDiagnosis = null;
    q("tissueDiagnosisName").value = "";
    q("tissueLabSampleId").value = "";
    q("tissueSampleDate").value = "";
    q("tissueSampleGroup").value = "";
    q("tissueCultivar").value = "";
    q("tissueSampleMatch").checked = false;
    q("tissueSprayed").checked = false;
    savedDiagnosisOptions();
    profile.value = "";
    name.value = "";
    for (const id of ["tissueWue", "tissueDose", "tissueDensity"]) q(id).value = "";
    q("tissueVolume").value = "1";
    q("tissueVolumeUnit").value = "1";
    q("tissueDoseUnit").value = "g";
    q("tissueBasis").value = "w/w";
    options();
    wueOptions();
    drawRows();
    assayDraft?.save();
  }
  function changeMode() {
    q("tissueScope").hidden = mode.value !== "tissue";
    q("tissueProfilePanel").hidden = mode.value !== "tissue";
    q("tissueCommercialPanel").hidden = mode.value !== "commercial";
    q("tissueDiagnosisPanel").hidden = mode.value !== "diagnosis";
    q("tissueResultHeading").textContent = mode.value === "diagnosis" ? t("diagnosis") : "mg/L";
    q("tissueSampleMatch").checked = false;
    q("tissueSprayed").checked = false;
    reset();
  }
  function comparisonRows() {
    const root = q("tissueComparisons");
    root.replaceChildren();
    if (!comparisons.length) return;
    const grid = document.createElement("table");
    const head = grid.createTHead().insertRow();
    head.insertCell().textContent = "mg/L";
    comparisons.forEach((item) => { head.insertCell().textContent = item.name; });
    const body = grid.createTBody();
    for (const key of [...new Set(comparisons.flatMap((item) => Object.keys(item.targets)))]) {
      const row = body.insertRow();
      row.insertCell().textContent = key;
      comparisons.forEach((item) => { row.insertCell().textContent = formatDiagnosticNumber(item.targets[key]); });
    }
    root.append(grid);
  }
  function exportCsv() {
    if (!result) return;
    const rows = result.rows
      ? [["element", "value", "unit", "status", "deviation", "deviation_percent", "priority", "action", "DRIS", "CND", "source", "toxicity_screen_threshold", "toxicity_screen_basis", "toxicity_screen_exceeded", "toxicity_exceedance_percent"],
        ...result.rows.map((row) => [row.element, row.value, row.unit, row.status, row.deviation, row.deviation_percent, row.priority, row.action, result.dris.indices?.[row.element], result.cnd.indices?.[row.element], result.source, row.toxicity_screen_threshold, row.toxicity_screen_basis, row.toxicity_screen_exceeded, row.toxicity_exceedance_percent])]
      : [["element", "mg/L"], ...Object.entries(result.targets_mg_per_l)];
    const csvCell = (value) => {
      const raw = String(value ?? "");
      return /[",\r\n]/.test(raw) ? '"' + raw.replaceAll('"', '""') + '"' : raw;
    };
    const file = new Blob([rows.map((row) => row.map(csvCell).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" });
    downloadBlob(file, "agrinest-nutrilab-plant-tissue.csv");
  }
  function savedDiagnosisOptions(selected = "") {
    const select = q("tissueSavedDiagnosis");
    select.replaceChildren(option(t("manual"), ""));
    savedDiagnoses.forEach((entry, index) => select.add(option(entry.name, String(index))));
    select.value = selected;
    const valid = select.value !== "";
    q("tissueDiagnosisLoad").disabled = !valid;
    q("tissueDiagnosisDelete").disabled = !valid;
    q("tissueDiagnosisDuplicate").disabled = !valid;
    refreshHistory();
  }
  function writeDiagnoses(next) {
    if(JSON.stringify(tissueDiagnoses.read())!==JSON.stringify(savedDiagnoses))throw Error(i18n.t("errors.saveFailed"));
    tissueDiagnoses.write(next);
    savedDiagnoses = next;
  }
  function saveDiagnosis(update = false) {
    try {
      if (mode.value !== "diagnosis" || !result?.rows || !resultInput) return;
      const label = q("tissueDiagnosisName").value.trim();
      if (!label || label.length > 160) throw new Error(t("invalid"));
      const index = update ? savedDiagnoses.indexOf(editingDiagnosis) : -1;
      if (update && (index < 0 || q("tissueSavedDiagnosis").value !== String(index))) return;
      if (savedDiagnoses.some((entry, i) => i !== index && entry.name === label)) { status(t("duplicate")); return; }
      const labSampleId = q("tissueLabSampleId").value.trim();
      if (labSampleId.length > 160) throw new Error(t("invalid"));
      const samplingDate = q("tissueSampleDate").value;
      const samplingGroup = q("tissueSampleGroup").value.trim();
      if ((samplingDate && !validSamplingDate(samplingDate)) || samplingGroup.length > 160) throw new Error(t("invalid"));
      const next = [...savedDiagnoses];
      const entry = { name: label, input: resultInput, samplingDate, samplingGroup, labSampleId };
      if (index >= 0) next[index] = entry; else next.push(entry);
      writeDiagnoses(next);
      editingDiagnosis = entry;
      savedDiagnosisOptions(String(index >= 0 ? index : next.length - 1));
      status(t("saved"));
    } catch (error) { errorMessage(error); }
  }
  const sampleExport=bindJsonTransfer(q("tissueDiagnosisLoad"),{
    i18n,filename:"tissue-sample.json",
    importKey:"science.labImportFile",exportKey:"science.labExportFile",
    version:()=>JSON.stringify([analysisGate.current(), q("tissueSavedDiagnosis").value, q("tissueDiagnosisName").value, q("tissueLabSampleId").value, q("tissueSampleDate").value, q("tissueSampleGroup").value]),
    read:()=>result?.rows&&{schema:"agrinest.tissue.sample.v1",sample:{name:q("tissueDiagnosisName").value,
      labSampleId:q("tissueLabSampleId").value,samplingDate:q("tissueSampleDate").value,
      samplingGroup:q("tissueSampleGroup").value,input:resultInput}},
    failed:()=>status(t("invalid")),
    async receive(doc,current){
      const row=doc?.sample;
      if(!opened||doc?.schema!=="agrinest.tissue.sample.v1"||!row?.input?.composition||
          !diagnosisRefs.some(ref=>ref.id===row.input.reference_id)||
          [row.name,row.labSampleId,row.samplingDate,row.samplingGroup].some(s=>typeof s!=="string"||s.length>160)||
          (row.samplingDate&&!validSamplingDate(row.samplingDate)))throw Error();
      await api.postJson("/plant-tissue/diagnose",row.input,t("invalid"));
      if(current())await restoreDiagnosis(false,row);
    }
  });
  sampleExport.disabled=true;
  async function restoreDiagnosis(duplicate = false, imported = null) {
    try {
      const selected = imported?"":q("tissueSavedDiagnosis").value;
      if (!imported && selected === "") return;
      const entry = imported??savedDiagnoses[Number(selected)];
      if(!entry?.input?.composition||typeof entry.input.composition!=="object"||
        !diagnosisRefs.some(ref=>ref.id===entry.input.reference_id))throw Error(t("invalid"));
      if (mode.value !== "diagnosis") { mode.value = "diagnosis"; changeMode(); savedDiagnosisOptions(selected); }
      const input = entry?.input;
      if (!input || !diagnosisRefs.some(ref => ref.id === input.reference_id)) throw new Error(t("invalid"));
      diagnosisSelect.value = input.reference_id;
      showReference();
      editingDiagnosis = duplicate || imported ? null : entry;
      if(imported)savedDiagnosisOptions("");
      q("tissueDiagnosisName").value = duplicate ? "" : entry.name;
      q("tissueLabSampleId").value = duplicate ? "" : entry.labSampleId || "";
      q("tissueSampleDate").value = validSamplingDate(entry.samplingDate) ? entry.samplingDate : "";
      q("tissueSampleGroup").value = entry.samplingGroup || "";
      q("tissueCultivar").value = input.cultivar || "";
      q("tissueSampleMatch").checked = input.sample_matches_reference === true;
      q("tissueSprayed").checked = input.possible_spray_contamination === true;
      inputs.forEach((field, key) => { field.value = input.composition[key] == null ? "" : String(input.composition[key]); });
      assayDraft?.save();
      await calculate();
    } catch (error) { invalidate(); errorMessage(error); }
  }
  for (const id of ["tissueDiagnosisName", "tissueLabSampleId", "tissueSampleDate", "tissueSampleGroup"]) q(id).addEventListener("input", () => {
    refreshSampleDetails();
    if (result?.rows) renderDiagnosis(result);
    mobileView?.render();
  });
  q("tissueSavedDiagnosis").addEventListener("change", () => savedDiagnosisOptions(q("tissueSavedDiagnosis").value));
  q("tissueDiagnosisSave").addEventListener("click", () => saveDiagnosis());
  q("tissueDiagnosisUpdate").addEventListener("click", () => saveDiagnosis(true));
  q("tissueDiagnosisLoad").addEventListener("click", () => { if (mobileView?.mobile()) mobileView.route("analysis"); return restoreDiagnosis(); });
  q("tissueEditSample").addEventListener("click", async () => {
    if (mobileView?.mobile()) mobileView.route("analysis");
    await restoreDiagnosis();
    q("tissueDiagnosisName").focus();
  });
  q("tissueAddResult").addEventListener("click", () => {
    if (mode.value !== "diagnosis") { mode.value = "diagnosis"; changeMode(); }
    const input = inputs.get("N");
    input?.scrollIntoView({ block: "center" });
    input?.focus();
  });
  q("tissueReferenceOpen").addEventListener("click", () => mobileView?.openBanks());
  q("tissueDiagnosisDuplicate").addEventListener("click", () => { if (mobileView?.mobile()) mobileView.route("analysis"); return restoreDiagnosis(true); });
  q("tissueNewSample").addEventListener("click", () => { mode.value = "diagnosis"; changeMode(); if(!mobileView?.mobile())q("tissueDiagnosisName").focus(); });
  function openHistory() {
    if (mobileView?.mobile()) { mobileView.route("history"); return; }
    if (mode.value !== "diagnosis") { mode.value = "diagnosis"; changeMode(); }
    q("tissueHistorySearch").scrollIntoView({ block: "center" });
    q("tissueHistorySearch").focus();
  }
  q("tissueHistoryOpen").addEventListener("click", openHistory);
  q("tissueHistoryNav").addEventListener("click", openHistory);
  q("tissueAnalysisOpen").addEventListener("click", () => {
    if (mobileView?.mobile()) mobileView.route("analysis");
    if (mode.value !== "diagnosis") { mode.value = "diagnosis"; changeMode(); }
    q("tissueDiagnosisReference").scrollIntoView({ block: "center" });
    q("tissueDiagnosisReference").focus();
  });
  q("tissueCompareHistory").addEventListener("click", () => {
    openHistory();
    q("tissueSavedDiagnosis").scrollIntoView({ block: "center" });
    q("tissueSavedDiagnosis").focus();
  });
  q("tissueDiagnosisDelete").addEventListener("click", () => {
    const selected = q("tissueSavedDiagnosis").value;
    if (selected === "" || !window.confirm(t("deleteConfirm"))) return;
    try {
      if (savedDiagnoses[Number(selected)] === editingDiagnosis) editingDiagnosis = null;
      writeDiagnoses(savedDiagnoses.filter((_, index) => index !== Number(selected)));
      savedDiagnosisOptions();
    } catch (error) { errorMessage(error); }
  });
  async function activate() {
    if (opened || opening) return;
    opening = true;
    try {
      const [bank, diagnoses] = await Promise.all([api.getJson("/plant-tissue/profiles", t("invalid")), api.getJson("/plant-tissue/diagnosis-references", t("invalid"))]);
      factory = bank.profiles;
      wueReferences = bank.wue_references || [];
      wueOptions();
      diagnosisRefs = diagnoses.references;
      diagnosisOptions();
      try {
        const profiles = tissueProfiles.read();
        savedDiagnoses = tissueDiagnoses.read();
        custom = profiles;
      } catch { throw new Error(i18n.t("errors.archiveUnreadable")); }
      savedDiagnosisOptions();
      options();
      const draft = storageGet(assayDraftKey, null);
      if (draft && Array.from(mode.options).some(option => option.value === draft.tissueMode)) {
        mode.value = draft.tissueMode;
        changeMode();
      } else if (mobileView?.mobile()) { mode.value = "diagnosis"; changeMode(); }
      else drawRows();
      assayDraft = bindFormDraft(assayDraftKey, q("plantTissueDialog"), () => ({
        ...draftFields(["tissueMode", "tissueDiagnosisReference", "tissueDiagnosisName", "tissueLabSampleId",
          "tissueSampleDate", "tissueSampleGroup", "tissueCultivar", "tissueSprayed", "tissueName", "tissueWue",
          "tissueDose", "tissueVolume", "tissueVolumeUnit", "tissueDoseUnit", "tissueBasis", "tissueDensity"]),
        ...Object.fromEntries(Array.from(inputs, ([key, input]) => ["assay:" + key, input])),
      }), { onFailure: () => status(i18n.t("errors.saveFailed")) });
      showReference(false);
      opened = true;
      q("tissueCalculate").disabled = false;
      refreshOverview();
    } catch (error) { errorMessage(error); }
    finally { opening = false; }
  }
  function referenceLabel(ref) {
    const locale = i18n.getLocale();
    if (locale === "fa" && ref.label_fa) return ref.label_fa;
    if (locale === "en" && ref.label_en) return ref.label_en;
    return t(ref.label_key);
  }
  function renderReferenceTable(ref) {
    const root = q("tissueReferenceTable");
    root.replaceChildren();
    if (!ref) return;
    const table = document.createElement("table");
    const head = table.createTHead().insertRow();
    for (const label of [t("element"), t("unitLabel"), t("deficient") + " <", t("sufficient"), t("excess") + " >", t("toxicity") + " >"]) {
      const th = document.createElement("th"); th.scope = "col"; th.textContent = label; head.append(th);
    }
    const body = table.createTBody();
    for (const key of [...macro, ...trace]) {
      const rule = ref.rules[key];
      const row = body.insertRow();
      row.dataset.element = key;
      const values = [key, macro.includes(key) ? "%" : "mg/kg", formatDiagnosticNumber(rule?.[0]), rule ? formatDiagnosticNumber(rule[1]) + "–" + formatDiagnosticNumber(rule[2]) : "—", formatDiagnosticNumber(rule?.[3]), formatDiagnosticNumber(rule?.[4])];
      for (const value of values) row.insertCell().textContent = value;
    }
    root.append(table);
  }
  function showReference(clear = true) {
    const selected = diagnosisRefs.find((ref) => ref.id === diagnosisSelect.value);
    q("tissueReferenceScope").textContent = selected ? t(selected.scope_key) + " — " + selected.source : "";
    renderReferenceTable(selected);
    q("tissueContextDetails").textContent = selected ? (selected.label_en ? referenceLabel(selected) : [t(selected.crop), t(selected.stage), t(selected.organ)].join(" | ")) + " | " + (selected.cultivar || t("pooledCultivar")) : "";
    if (clear) { q("tissueSampleMatch").checked = false; invalidate(); }
    else refreshSampleDetails();
  }
  function diagnosisOptions(clear = true) {
    const selected = diagnosisSelect.value;
    diagnosisSelect.replaceChildren(...diagnosisRefs.map((ref) => option(referenceLabel(ref), ref.id)));
    if (diagnosisRefs.some((ref) => ref.id === selected)) diagnosisSelect.value = selected;
    showReference(clear);
  }
  diagnosisSelect.addEventListener("change", () => showReference());
  q("tissueCultivar").addEventListener("input", invalidate);
  for (const id of ["tissueSampleMatch", "tissueSprayed"]) q(id).addEventListener("change", invalidate);
  profile.addEventListener("change", choose);
  mode.addEventListener("change", changeMode);
  q("tissueWue").addEventListener("input", () => {
    const ref = wueReferences.find(item => item.id === wueSelect.value);
    if (ref?.value_g_dry_per_l != null && parseAssayInput(q("tissueWue").value) !== ref.value_g_dry_per_l) wueOptions();
    invalidate();
  });
  for (const id of ["tissueDose", "tissueVolume", "tissueVolumeUnit", "tissueDoseUnit", "tissueBasis", "tissueDensity"]) q(id).addEventListener("input", invalidate);
  q("tissueCalculate").addEventListener("click", async () => {
    const data=await calculate();
    if(data&&mobileView?.mobile())mobileView.route("diagnosis");
  });
  q("tissueSave").addEventListener("click", () => save(false));
  q("tissueUpdate").addEventListener("click", () => save(true));
  q("tissueDelete").addEventListener("click", () => {
    if (!profile.value.startsWith("u:") || !window.confirm(t("deleteConfirm"))) return;
    try {
      const index = Number(profile.value.slice(2));
      persist(custom.filter((_, i) => i !== index));
      reset();
    } catch (error) { errorMessage(error); }
  });
  q("tissueReset").addEventListener("click", reset);
  q("tissueCompare").addEventListener("click", () => {
    if (!result?.targets_mg_per_l) return;
    if (comparisons.length >= 12) { status(t("limit")); return; }
    comparisons.push({ name: mode.value === "tissue" ? name.value || t("manual") : t("commercialName"), targets: { ...result.targets_mg_per_l } });
    comparisonRows();
  });
  q("tissueClearCompare").addEventListener("click", () => { comparisons = []; comparisonRows(); });
  q("tissueExport").addEventListener("click", exportCsv);
  const assayButton = document.createElement("button");
  assayButton.type = "button";
  assayButton.textContent = "JSON";
  assayButton.className = q("tissueExport").className;
  q("tissueExport").after(assayButton);
  assayButton.addEventListener("click", () => {
    if (!result?.dry_matter_mg_per_kg || result.possible_spray_contamination || q("tissueExport").disabled) {
      status(t("invalid")); return;
    }
    const element = (window.prompt(batchLabel(i18n.getLocale(), "element")) ?? "").trim();
    const mass = parseAssayInput(window.prompt(batchLabel(i18n.getLocale(), "mass")) ?? "");
    if (!result.rows?.some(row => row.element === element && row.status === "sufficient") || !(mass > 0) || result.possible_spray_contamination !== false) { status(t("invalid")); return; }
    if (!window.confirm(batchLabel(i18n.getLocale(), "confirm"))) return;
    try { downloadJson(numericDocument({[element]: mass}, "element-batch-credit-v1", "grams"), "tissue-batch-credit.json"); }
    catch { status(t("invalid")); }
  });
  i18n.onLocaleChange(() => { savedDiagnosisOptions(q("tissueSavedDiagnosis").value); options(profile.value); wueOptions(wueSelect.value); diagnosisOptions(false); q("tissueResultHeading").textContent = mode.value === "diagnosis" ? t("diagnosis") : "mg/L"; if (result?.rows) renderDiagnosis(result); else if (result) { cells.forEach((cell, key) => { cell.textContent = formatDiagnosticNumber(result.targets_mg_per_l[mode.value === "tissue" && key === "N" ? "N_total" : key]); }); renderCalculationReport(result); } comparisonRows(); });
  mobileView = mountTissueMobile({ i18n, onNavigate, onBack, onRetry: activate,
    getState: () => ({ ready: opened, result, references: diagnosisRefs, profiles: [...factory, ...custom], factoryCount: factory.length, wue: wueReferences }),
    onChoose(kind, record, index) {
      const nextMode = kind === "diagnostic" ? "diagnosis" : "tissue";
      if (mode.value !== nextMode) { mode.value = nextMode; changeMode(); }
      if (kind === "diagnostic") { diagnosisSelect.value = record.id; showReference(); assayDraft?.save(); }
      else if (kind === "profiles") { profile.value = index < factory.length ? "f:" + index : "u:" + (index-factory.length); choose(); }
      else { if (![...wueSelect.options].some(o=>o.value===record.id)) { profile.value=""; choose(); } wueSelect.value=record.id; wueSelect.dispatchEvent(new Event("change",{bubbles:true})); }
    },
  });
  return { activate, renderTab: mobileView.show };
}

export function register({ api, shell, i18n }) {
  const page = mountPlantTissue({ api, i18n,
    onNavigate: detail => shell.show("tissue", { detail, scroll: false }), onBack: () => shell.back("tissue"),
  });
  return {
    layout(mode) { document.getElementById("plantTissueDialog")?.classList.toggle("is-hidden", mode !== "tissue"); },
    routes: workspaceRoutes,
    view(view) { if (view === "tissue") page.activate(); },
    detail(view, key) { if (view === "tissue") page.renderTab(key); },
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
    if (field?.type === "checkbox") { field.checked = value === true; return; }
    if (!field || typeof value !== "string") return;
    if (field.tagName === "SELECT" && !Array.from(field.options).some(option => option.value === value)) return;
    field.value = value;
  }

  function save() {
    const values = Object.fromEntries(fields().map(([name, input]) => [name, input.type==="checkbox"?input.checked:input.value]));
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

function draftFields(ids) {
  return Object.fromEntries(ids.map(id => [id, document.getElementById(id)]));
}
