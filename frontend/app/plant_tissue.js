import { bindFormDraft, draftFields } from "./form_draft.js";
import { storageGet } from "./storage.js";
import { mountTissueMobile } from "./tissue_mobile.js";
import { referenceBars, reportVisuals } from "./report_visuals.js";
import { renderTissueVisuals, tissueSampleSummary, tissueChartModel } from "./tissue_visuals.js";
import { createFarmerReportActions } from "./farmer_report.js";
import { parseAssayInput } from "./formatting.js";
import { filterTissueHistory, tissueHistoryComparison, validSamplingDate, renderTissueHistory, renderTissueMultiTrend } from "./tissue_history.js";

const macro = ["N", "P", "K", "Mg", "Ca", "S", "Si"];
const trace = ["Fe", "Mn", "Zn", "B", "Cu", "Mo", "Na", "Cl"];
const commercial = ["N_NO3", "N_NH4", "P", "K", "Mg", "Ca", "S", "Fe", "Mn", "Zn", "B", "Cu", "Si", "Mo", "Na", "Cl"];
const storageKey = "horticalc.tissue.profiles.v1";
const diagnosisStorageKey = "horticalc.tissue.diagnoses.v1";
const assayDraftKey = "horticalc.tissue.assayDraft.v1";

// Session-only opt-in: diagnosis supplies optimizer priorities; WUE supplies temporary, unapproved targets.
export function tissueNutritionContext(enabled, mode, result, input, priority) {
  if (!enabled || !result || !input || !["tissue", "diagnosis"].includes(mode)) return null;
  if (mode === "tissue" && result.method !== "hydrobuddy-tissue-wue-dry-mass") return null;
  if (mode === "diagnosis" && (!Array.isArray(result.rows) || !result.reference_id)) return null;
  if (mode === "diagnosis" && priority !== undefined && ![1, 2, 3].includes(priority)) return null;
  return JSON.parse(JSON.stringify({ mode, input, result, ...(mode === "diagnosis" && priority !== undefined ? { priority } : {}) }));
}

export function mountPlantTissue({ api, i18n, onNutritionContext = () => {}, onDiagnosis = () => {}, onNavigate, onBack }) {
  const q = (id) => document.getElementById(id);
  const t = (key) => i18n.t("tissue." + key);
  const linkEnabled = q("tissueNutritionEnabled");
  const priorityControl = q("tissueNutritionPriority");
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
  let generation = 0;
  let opened = false;
  let opening = false;
  let resultInput = null;
  let mobileView;
  let assayDraft;
  const farmerReport = createFarmerReportActions({ prefix: "tissue", root: q("tissueDiagnosisReport"), i18n, pdfEnabled: true, onPdfError: errorMessage });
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
  function syncNutrition() {
    const diagnostic = mode.value === "diagnosis";
    q("tissuePriorityControl").hidden = !diagnostic;
    q("tissuePriorityHint").hidden = !diagnostic;
    priorityControl.disabled = !diagnostic || !linkEnabled.checked;
    onNutritionContext(tissueNutritionContext(linkEnabled.checked, mode.value, result, resultInput, Number(priorityControl.value)));
  }
  linkEnabled.checked = false;
  linkEnabled.addEventListener("change", syncNutrition);
  priorityControl.addEventListener("change", syncNutrition);

  function status(message) { q("tissueStatus").textContent = message; }
  function invalidate() {
    q("tissueDiagnosisSave").disabled = true;
    generation += 1;
    farmerReport.clear();
    result = null;
    resultInput = null;
    refreshOverview();
    onDiagnosis(null);
    syncNutrition();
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
  function readNumber(id, optional = false) {
    const value = parseAssayInput(q(id).value);
    if ((value === null && !optional) || Number.isNaN(value)) throw new Error(t("invalid"));
    return value;
  }
  function assays() {
    return Object.fromEntries([...inputs].map(([key, input]) => {
      const value = parseAssayInput(input.value);
      if (Number.isNaN(value)) throw new Error(t("invalid"));
      return [key, value];
    }));
  }
  function requestData() {
    if (mode.value === "diagnosis") {
      const ref = diagnosisRefs.find((item) => item.id === diagnosisSelect.value);
      if (!ref) throw new Error(t("invalid"));
      return { composition: assays(), reference_id: ref.id, cultivar: q("tissueCultivar").value.trim() || null,
        crop: ref.crop, stage: ref.stage, organ: ref.organ, sample_basis: ref.sample_basis,
        sample_matches_reference: q("tissueSampleMatch").checked, possible_spray_contamination: q("tissueSprayed").checked };
    }
    if (mode.value === "tissue") {
      return { composition: assays(), wue_g_dry_per_l: readNumber("tissueWue") };
    }
    return {
      assay_percent: assays(),
      dose: readNumber("tissueDose"),
      volume_l: readNumber("tissueVolume") * Number(q("tissueVolumeUnit").value),
      dose_unit: q("tissueDoseUnit").value,
      assay_basis: q("tissueBasis").value,
      density_g_ml: readNumber("tissueDensity", true),
    };
  }
  function errorMessage(error) {
    status(t("invalid") + (typeof error?.message === "string" && error.message !== t("invalid") ? ": " + error.message : ""));
  }
  function formatDiagnosticNumber(value) {
    return Number.isFinite(value) ? new Intl.NumberFormat(i18n.getLocale(), { maximumFractionDigits: 6, useGrouping: false }).format(value) : "—";
  }
  function reportLine(root, value, tag = "p") {
    const node = document.createElement(tag);
    node.textContent = value;
    root.append(node);
  }
  function showBalance(root, label, balance) {
    reportLine(root, label, "h3");
    if (!balance.available) {
      reportLine(root, t(balance.reason));
      return;
    }
    if (balance.preliminary) reportLine(root, t("preliminary"));
    reportLine(root, Object.entries(balance.indices).map(([key, value]) => key + ": " + formatDiagnosticNumber(value)).join(" | "));
    reportLine(root, (label === "DRIS" ? "NBI: " : "CND D²: ") + formatDiagnosticNumber(balance.nbi ?? balance.distance_squared));
    reportLine(root, t("relativeRanking") + ": " + balance.ranking.join(" → "));
    reportLine(root, balance.source);
  }
  function renderDiagnosis(data) {
    const root = q("tissueDiagnosisReport");
    root.replaceChildren();
    reportLine(root, t("reportTitle"), "h3");
    reportLine(root, t("sampleContext"), "h4");
    const context = data.context || {};
    const selected = diagnosisRefs.find((ref) => ref.id === data.reference_id);
    reportLine(root, [selected?.label_en ? referenceLabel(selected) : [context.crop && t(context.crop), context.stage && t(context.stage), context.organ && t(context.organ)].filter(Boolean).join(" | "), data.sample_cultivar || context.cultivar].filter(Boolean).join(" | "));
    const metadata = [q("tissueDiagnosisName").value.trim(), q("tissueLabSampleId").value.trim(), q("tissueSampleDate").value, q("tissueSampleGroup").value.trim()].filter(Boolean);
    if (metadata.length) reportLine(root, metadata.join(" | "));
    if (resultInput.possible_spray_contamination) reportLine(root, t("sprayed"));
    reportLine(root, t("measuredResults"), "h4");
    renderTissueVisuals(root, data.rows, t, formatDiagnosticNumber);
    const visualModel = tissueChartModel(data.rows);
    if (visualModel.classified) reportLine(root, t("sufficientShare") + ": " + formatDiagnosticNumber(visualModel.sufficientShare) + "% (" + visualModel.counts.sufficient + "/" + visualModel.classified + ") — " + t("notHealthScore"));
    reportVisuals(root, [referenceBars(t("sufficient"), data.rows.filter(row => !["contamination", "methodReview"].includes(row.status)).map(row => ({
      name: row.element, value: row.value, unit: row.unit, min: row.rule?.[1], max: row.rule?.[2],
    })), formatDiagnosticNumber)]);
    for (const row of data.rows) {
      const range = row.rule ? " (" + formatDiagnosticNumber(row.rule[1]) + "–" + formatDiagnosticNumber(row.rule[2]) + ")" : "";
      const delta = Number.isFinite(row.deviation_percent) ? " | Δ " + formatDiagnosticNumber(row.deviation_percent) + "%" : "";
      const risk = row.toxicity_screen_basis === "provisional"
        ? " | " + t("provisionalToxicity") + " > " + formatDiagnosticNumber(row.toxicity_screen_threshold)
        : "";
      const exceedance = row.toxicity_screen_exceeded && Number.isFinite(row.toxicity_exceedance_percent)
        ? " | " + t("toxicityExceedance") + " " + formatDiagnosticNumber(row.toxicity_exceedance_percent) + "%"
        : "";
      cells.get(row.element).textContent = t(row.status) + range + delta + risk + exceedance;
      const limits = row.rule ? [
        row.rule[0] == null ? "" : t("deficient") + " < " + formatDiagnosticNumber(row.rule[0]),
        t("sufficient") + " " + formatDiagnosticNumber(row.rule[1]) + "–" + formatDiagnosticNumber(row.rule[2]),
        row.rule[3] == null ? "" : t("excess") + " > " + formatDiagnosticNumber(row.rule[3]),
        row.rule[4] == null ? (risk ? risk.slice(3) : t("toxicity") + ": —") : t("toxicity") + " > " + formatDiagnosticNumber(row.rule[4]),
      ].filter(Boolean).join(" | ") : "";
      reportLine(root, row.element + ": " + formatDiagnosticNumber(row.value) + " " + row.unit + " — " + t(row.status) + delta + (limits ? " | " + limits : "") + exceedance);
    }
    reportLine(root, t("priorityTitle"), "h3");
    const rows = new Map(data.rows.map((row) => [row.element, row]));
    for (const key of data.priorities) {
      const row = rows.get(key);
      reportLine(root, formatDiagnosticNumber(row.priority) + ". " + key + " — " + t(row.status) + " | Δ " + formatDiagnosticNumber(row.deviation) + " " + row.unit + " (" + formatDiagnosticNumber(row.deviation_percent) + "%) — " + t(row.action));
    }
    for (const row of data.rows.filter((item) => item.action === "resample")) {
      reportLine(root, row.element + " — " + t(row.action));
    }
    reportLine(root, t("noDoseInference"));
    showBalance(root, "DRIS", data.dris);
    showBalance(root, "CND", data.cnd);
    reportLine(root, t("reportSources"), "h4");
    if (data.source) reportLine(root, data.source);
    if (data.reference_id) reportLine(root, data.reference_id);
    if (selected) reportLine(root, t(selected.scope_key));
    reportLine(root, t("fieldCaution"));
    farmerReport.ready();
  }
  function renderCalculationReport(data) {
    const root = q("tissueDiagnosisReport");
    root.replaceChildren();
    reportLine(root, t("reportTitle"), "h3");
    reportLine(root, mode.value === "tissue" ? t("scope") : t("commercial"));
    if (mode.value === "tissue") {
      reportLine(root, "WUE: " + formatDiagnosticNumber(resultInput.wue_g_dry_per_l) + " g/L");
      const ref = wueReferences.find(item => item.id === wueSelect.value);
      if (ref) reportLine(root, t(ref.context_key));
      reportLine(root, t("wueCaution"));
    }
    else reportLine(root, [formatDiagnosticNumber(resultInput.dose) + " " + resultInput.dose_unit, formatDiagnosticNumber(resultInput.volume_l) + " L", resultInput.assay_basis].join(" | "));
    reportLine(root, t("measuredResults") + " / mg/L", "h4");
    for (const [key, value] of Object.entries(data.targets_mg_per_l || {})) reportLine(root, key + ": " + formatDiagnosticNumber(value));
    reportLine(root, t("fieldCaution"));
    farmerReport.ready();
  }
  async function calculate() {
    if (!opened) return null;
    q("tissueDiagnosisSave").disabled = true;
    const version = ++generation;
    farmerReport.clear();
    result = null;
    resultInput = null;
    refreshOverview();
    onDiagnosis(null);
    syncNutrition();
    cells.forEach((cell) => { cell.textContent = ""; });
    for (const id of ["tissueCompare", "tissueExport"]) q(id).disabled = true;
    try {
      const tissue = mode.value === "tissue";
      const endpoint = mode.value === "diagnosis" ? "/plant-tissue/diagnose" : tissue ? "/plant-tissue/calculate" : "/plant-tissue/commercial";
      const input = requestData();
      const data = await api.postJson(endpoint, input, t("invalid"));
      if (version !== generation) return null;
      result = data;
      resultInput = input;
      if (data.rows) {
        renderDiagnosis(data);
        refreshOverview();
        onDiagnosis(data);
        q("tissueDiagnosisSave").disabled = false;
        syncNutrition();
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
      syncNutrition();
      q("tissueCompare").disabled = false;
      q("tissueExport").disabled = false;
      status(t("done"));
      return data;
    } catch (error) {
      if (version === generation) { invalidate(); errorMessage(error); }
      return null;
    }
  }
  function persist(next) {
    localStorage.setItem(storageKey, JSON.stringify(next));
    custom = next;
  }
  async function save(update) {
    try {
      const label = name.value.trim();
      if (!label || label.length > 160) throw new Error(t("invalid"));
      const input = requestData();
      const index = update && profile.value.startsWith("u:") ? Number(profile.value.slice(2)) : -1;
      if (factory.some((item) => item.name === label) || custom.some((item, i) => i !== index && item.name === label)) {
        status(t("duplicate")); return;
      }
      const version = generation;
      const data = await api.postJson("/plant-tissue/calculate", input, t("invalid"));
      if (version !== generation || data.method !== "hydrobuddy-tissue-wue-dry-mass") return;
      const next = [...custom];
      const entry = { name: label, composition: input.composition, wue: input.wue_g_dry_per_l, wue_reference_id: wueSelect.value || null };
      if (index >= 0) next[index] = entry; else next.push(entry);
      persist(next);
      options("u:" + (index < 0 ? next.length - 1 : index));
      status(t("saved"));
    } catch (error) { errorMessage(error); }
  }
  function reset() {
    editingDiagnosis = null;
    linkEnabled.checked = false;
    priorityControl.value = "1";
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
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url;
    link.download = "agrinest-nutrilab-plant-tissue.csv";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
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
    localStorage.setItem(diagnosisStorageKey, JSON.stringify(next));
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
  async function restoreDiagnosis(duplicate = false) {
    try {
      const selected = q("tissueSavedDiagnosis").value;
      if (selected === "") return;
      const entry = savedDiagnoses[Number(selected)];
      if (mode.value !== "diagnosis") { mode.value = "diagnosis"; changeMode(); savedDiagnosisOptions(selected); }
      const input = entry?.input;
      if (!input || !diagnosisRefs.some(ref => ref.id === input.reference_id)) throw new Error(t("invalid"));
      linkEnabled.checked = false;
      priorityControl.value = "1";
      diagnosisSelect.value = input.reference_id;
      showReference();
      editingDiagnosis = duplicate ? null : entry;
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
      const saved = JSON.parse(localStorage.getItem(storageKey) || "[]");
      if (!Array.isArray(saved)) throw new Error(t("invalid"));
      custom = saved;
      const history = JSON.parse(localStorage.getItem(diagnosisStorageKey) || "[]");
      if (!Array.isArray(history)) throw new Error(t("invalid"));
      savedDiagnoses = history;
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
          "tissueSampleDate", "tissueSampleGroup", "tissueCultivar", "tissueName", "tissueWue",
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
  syncNutrition();
  return { activate, renderTab: mobileView.show };
}
