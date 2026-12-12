import { bindFormDraft, draftFields } from "./form_draft.js";
import { bindCropSuggestions } from "./crop_suggestions.js";
import { mountSoilMobile } from "./soil_mobile.js";
import { renderSoilVisuals, orderedSoilRows, renderSoilAssessment } from "./soil_lab_visuals.js";
import { createFarmerReportActions, farmerReportText } from "./farmer_report.js";
import { makeWaterReportPdf } from "./water_lab_pdf.js";
import { soilSampleStats, searchSoilSamples, compareSoilSamples, atlasFieldKey, readSoilSamples, SOIL_SAMPLE_STORAGE_KEY, SOIL_SAMPLE_CHANGE } from "./soil_lab_samples.js";
import { listReports } from "./land_store.js";
import { soilNutritionContext } from "./science_context_view.js";
import { parseAssayInput } from "./formatting.js";
import { soilAdvice } from "../i18n/soil_advice.js";

import { mountClimateWorkspace } from "./climate_workspace.js";

export function mountScienceModules({ api, i18n, onNutritionContext = () => {}, onClimateReading, onClimateProfiles, onSoilReport = () => {}, onSoilNavigate, onSoilBack, onClimateNavigate, onClimateBack }) {
  const q = (id) => document.getElementById(id);
  const t = (key) => i18n.t("science." + key);
  const soilRows = new Map();
  let soilSchema;
  let soilReport;
  let soilRevision = 0;
  let opening = false;
  let soilInput = null;
  const sampleStorageKey = SOIL_SAMPLE_STORAGE_KEY;
  let savedSamples = [];
  let atlasRecords = [];
  const metadataFields = { lab_number: "soilLabNumber", field_id: "soilField", sample_date: "soilSamplingDate", analysis_date: "soilAnalysisDate", target_yield_t_ha: "soilYield", root_depth_cm: "soilRootDepth", atlas_record_id: "soilAtlasField" };
  const farmerReport = createFarmerReportActions({ prefix: "soil", root: q("soilResult"), i18n });
  const linkEnabled = q("soilNutritionEnabled");
  let soilMobile;
  const refreshMobile = () => soilMobile?.update();
  function syncNutrition() { onNutritionContext(soilNutritionContext(linkEnabled.checked, soilInput, soilReport)); }
  linkEnabled.checked = false;
  linkEnabled.addEventListener("change", syncNutrition);

  function node(tag, value) {
    const el = document.createElement(tag);
    el.textContent = value;
    return el;
  }
  function option(label, value) {
    const el = node("option", label);
    el.value = value;
    return el;
  }
  function methodLabel(method) {
    if (method === "unknown") return t("none");
    if (["water_1_2_5", "loss_on_ignition", "lab_reported_organic_matter"].includes(method)) return t("method_" + method);
    if (method === "lab_reported_atomic_absorption") return t("labAtomic");
    if (method === "lab_reported_flame_photometry") return t("labFlame");
    return t("method_" + method);
  }
  function displayNumber(value) {
    return Number.isFinite(value) ? new Intl.NumberFormat(i18n.getLocale(), { maximumFractionDigits: 8, useGrouping: false }).format(value) : "—";
  }
  function number(input) {
    const value = parseAssayInput(input.value);
    if (value !== null && !Number.isFinite(value)) throw new Error(t("invalid"));
    return value;
  }
  function invalidate() {
    soilRevision++;
    q("soilSampleSave").disabled = true;
    soilReport = null;
    soilInput = null;
    farmerReport.clear();
    syncNutrition();
    q("soilResult").replaceChildren();
    q("soilStatus").textContent = "";
    q("soilExport").disabled = true;
    q("soilReportPdf").disabled = true;
    refreshMobile();
  }
  function makeInput() {
    const input = document.createElement("input");
    input.inputMode = "decimal";
    input.addEventListener("input", invalidate);
    return input;
  }
  function formatSoilMeasurementLabel(label,spec,key) {
    const fa=i18n.getLocale()==="fa";
    const unit=spec.unit==="mg/kg_dry_soil"?(fa?"mg/kg · خاک خشک":"mg/kg · dry soil"):spec.unit==="mg/L_as_CaCO3"?"mg/L · CaCO₃":spec.unit==="cmolc/kg"?"cmol₍c₎/kg":spec.unit==="g/cm3"?"g/cm³":spec.unit;
    const fullName = fa ? spec.name_fa : spec.name_en;
    const short = {EC:"EC",pH:"pH",OC:"OC",OM:"OM",N_total:"N total",P:"P",K:"K",Fe:"Fe",Zn:"Zn",Cu:"Cu",Mn:"Mn",TNV:"TNV",Ca:"Ca",Mg:"Mg",S:"S",N:"N",B:"B",Mo:"Mo",Na:"Na",Cl:"Cl",CEC:"CEC",SAR:"SAR",ESP:"ESP"}[key];
    const name=node("span",short || fullName);
    if (short) { name.title = fullName; name.setAttribute("aria-label", fullName); }
    const units=node("small",unit);units.className="sl-measure-unit";units.dir="auto";
    label.replaceChildren(name,units);
  }
  function drawSoil() {
    const table = q("soilMeasurements").querySelector("tbody");
    table.replaceChildren();
    soilRows.clear();
    const standard = "EC pH OC N_total P K Zn Fe Cu Mn TNV sand silt clay".split(" ");
    const keys = [...new Set([...standard, ...Object.keys(soilSchema.measurements)])];
    for (const key of keys) {
      const spec = soilSchema.measurements[key];
      if (!spec) continue;
      const row = table.insertRow();
      const label = row.insertCell();
      formatSoilMeasurementLabel(label,spec,key);
      const input = makeInput();
      input.setAttribute("aria-label", key);
      input.setAttribute("autocomplete","off");
      const valueCell=row.insertCell();valueCell.dataset.slValueLabel=t("value");valueCell.append(input);
      const method = document.createElement("select");
      method.setAttribute("aria-label", key + " " + t("method"));
      method.append(...spec.methods.map((item) => option(methodLabel(item), item)));
      method.addEventListener("change", () => invalidate());
      const methodCell=row.insertCell();methodCell.dataset.slMethodLabel=t("method");methodCell.append(method);
      soilRows.set(key, { input, method, spec, label });
    }
  }
  function soilPayload() {
    const measurements = {};
    for (const [key, { input, method, spec }] of soilRows) {
      const value = number(input);
      if (value !== null) measurements[key] = { value, method: method.value, unit: spec.unit };
    }
    const data = { measurements };
    for (const [key, id] of [["profile", "soilReference"], ["crop", "soilCrop"], ["stage", "soilStage"]]) {
      if (q(id).value.trim()) data[key] = q(id).value.trim();
    }
    if (data.profile === "iran_lab_general") data.lab_reference_profile = "royan_report_examples";
    const depth = [number(q("soilDepthStart")), number(q("soilDepthEnd"))];
    if (depth.some((value) => value !== null)) {
      if (depth.some((value) => value === null)) throw new Error(t("invalid"));
      data.sample_depth_cm = depth;
    }
    const metadata = {};
    for (const [key, id] of Object.entries(metadataFields)) {
      const value = q(id).value.trim();
      if (value) metadata[key] = ["target_yield_t_ha", "root_depth_cm"].includes(key) ? String(number(q(id))) : value;
    }
    if (Object.keys(metadata).length) data.sample_metadata = metadata;
    return { data };
  }
  function renderSoilMetadata(root, report) {
    for (const [key, id] of Object.entries(metadataFields)) {
      const value = soilInput.sample_metadata?.[key];
      if (value) root.append(node("p", q(id).parentElement.querySelector("span").textContent + ": " + (key === "atlas_record_id" ? q(id).selectedOptions[0]?.textContent || value : value)));
    }
    const metrics = report.derived_metrics;
    if (Number.isFinite(metrics.base_saturation_calculated_percent)) root.append(node("p", t("soilBS") + ": " + displayNumber(metrics.base_saturation_calculated_percent) + "% — " + t("soilBS_" + metrics.base_saturation_status)));
  }
  function soilReportIdentity(fa) {
    const cropLabel = fa ? soilSchema.crops?.[soilInput.crop] || soilInput.crop : soilInput.crop;
    const stageLabels = new Map([["vegetative", "رشد رویشی"], ["flowering", "گل‌دهی"], ["fruiting", "میوه‌دهی"]]);
    const stageLabel = fa ? stageLabels.get(soilInput.stage) || soilInput.stage : soilInput.stage;
    return [cropLabel && t("crop") + ": " + cropLabel, stageLabel && t("stage") + ": " + stageLabel, soilInput.sample_depth_cm && t("depth") + ": " + soilInput.sample_depth_cm.map(displayNumber).join("–")].filter(Boolean).join(" | ");
  }
  function renderSoilRows(root, lab, fa) {
    const table = document.createElement("table");
    table.className = "soil-lab-report-table";
    const head = table.createTHead().insertRow();
    for (const key of ["parameter","value","method","labRange","labStatus"]) head.append(node("th", t(key)));
    const body = table.createTBody();
    for (const row of orderedSoilRows(lab.rows)) {
      const tr = body.insertRow();
      const bounds = row.bands.map((b, index) => {
        const previous = row.bands[index - 1];
        const lower = previous ? (previous.inclusive ? "> " : "≥ ") + displayNumber(previous.upper) : "";
        const upper = b.upper === null ? "" : (b.inclusive ? "≤ " : "< ") + displayNumber(b.upper);
        return [lower, upper].filter(Boolean).join(" / ") + ": " + (fa ? b.label_fa : t("rating_" + b.status));
      }).join(" | ");
      const values = [fa ? row.name_fa : soilRows.get(row.key)?.spec.name_en || row.key, displayNumber(row.value) + " " + (row.unit === "mg/kg_dry_soil" ? "mg/kg" : row.unit), (row.method_assumed || (lab.texture_assumed && ["sand","silt","clay"].includes(row.key))) ? "—" : methodLabel(row.method), bounds || "—", fa ? row.status_fa : t("rating_" + row.status)];
      for (const value of values) tr.insertCell().textContent = value;
      tr.dataset.rating = row.status;
    }
    const scroll=node("div","");scroll.className="sl-table-scroll";scroll.append(table);
    root.append(scroll, node("h3", t("findings")));
    for (const row of lab.rows) {
      const label = fa ? row.name_fa : soilRows.get(row.key)?.spec.name_en || row.key;
      const rating = fa ? row.status_fa : t("rating_" + row.status);
      root.append(node("p", label + " (" + displayNumber(row.value) + " " + (row.unit === "mg/kg_dry_soil" ? "mg/kg" : row.unit) + ") — " + rating + ". " + soilAdvice(row, i18n.getLocale())));
      if (row.toxicity_risk) root.append(node("p", label + ": " + t("rating_possible_toxicity") + " > " + row.risk_limits.map(displayNumber).join(", ") + " " + row.unit));
    }
  }
  function renderSoil(report) {
    const root = q("soilResult");
    const fa = i18n.getLocale() === "fa";
    const lab = report.laboratory_report;
    root.replaceChildren(node("h3", i18n.t("tissue.reportTitle")));
    const title=node("p",i18n.t("tissue.diagnosisName")+": "+(q("soilSampleName").value.trim()||"—"));
    title.id="soilReportSampleName";title.className="sl-report-identity";root.append(title);
    const identity = soilReportIdentity(fa);
    if (identity) root.append(node("p", identity));
    if (lab.reference_convention === "royan_report_examples") root.append(node("p", t("royanScope")));
    if (lab.rows.some(row => row.method_assumed) || lab.texture_assumed) root.append(node("p", t("royanAssumption")));
    renderSoilMetadata(root, report);
    renderSoilAssessment(root, report, t, displayNumber, key => i18n.getLocale() === "fa" ? soilRows.get(key)?.spec.name_fa || key : soilRows.get(key)?.spec.name_en || key);
    renderSoilVisuals(root, report, { t, fa, displayNumber, name: key => soilRows.get(key)?.spec.name_en || key });
    renderSoilRows(root, lab, fa);
    root.append(node("h3", t("labSummary")));
    if (fa) root.append(node("p", lab.summary_fa || "—"));
    else {
      const statuses = [...new Set(lab.rows.map(row => row.status))];
      for (const status of statuses) root.append(node("p", t("rating_" + status) + ": " + lab.rows.filter(row => row.status === status).map(row => soilRows.get(row.key)?.spec.name_en || row.key).join(", ")));
      if (lab.texture_code) root.append(node("p", t("texture") + ": " + t(lab.texture_code)));
    }
    root.append(node("h3", t("recommendations")));
    if (fa) for (const item of lab.recommendations_fa) root.append(node("p", item));
    else {
      const metrics = report.derived_metrics;
      const limit = metrics.crop_ece_threshold_ds_m;
      const ec = lab.rows.find(row => row.key === "EC");
      if (Number.isFinite(limit) && ec && ec.value > limit) root.append(node("p", t("cropSalinity") + " " + displayNumber(limit) + " dS/m"));
      const recommendations = new Set(lab.rows.filter(row => !["adequate", "measured", "unknown", "non_saline", "slightly_alkaline", "lime_low"].includes(row.status)).map(row => soilAdvice(row, i18n.getLocale())));
      for (const item of recommendations) root.append(node("p", item));
      if (["sand", "loamy_sand", "sandy_loam"].includes(lab.texture_code)) root.append(node("p", t("coarseAdvice")));
    }
    farmerReport.ready();
    q("soilReportPdf").disabled = false;
    refreshMobile();
  }
  function resetSoil() {
    q("soilSampleName").value = "";
    sampleOptions();
    linkEnabled.checked = false;
    for (const id of ["soilCrop", "soilStage", "soilDepthStart", "soilDepthEnd", ...Object.values(metadataFields)]) q(id).value = "";
    q("soilReference").value = "iran_lab_general";
    for (const { input, method } of soilRows.values()) { input.value = ""; method.value = "unknown"; }
    q("soilAdvancedEntry").checked = false;
    q("soilAdvancedEntry").dispatchEvent(new Event("change"));
    invalidate();
    soilDraft?.save();
  }
  function sampleOptions(selected = "") {
    const select = q("soilSavedSample");
    select.replaceChildren(option(t("none"), ""));
    searchSoilSamples(savedSamples, q("soilSearch").value).forEach(({ sample, index }) => select.add(option(sample.name, String(index))));
    select.value = selected;
    q("soilSampleLoad").disabled = !soilSchema || select.value === "";
    q("soilSampleDelete").disabled = !soilSchema || select.value === "";
    const other = q("soilCompareWith");
    const previous = other.value;
    other.replaceChildren(option(t("none"), ""));
    savedSamples.forEach((sample, index) => { if (String(index) !== select.value) other.add(option(sample.name, String(index))); });
    other.value = previous;
    q("soilCompare").disabled = select.value === "" || other.value === "";
    q("soilComparison").replaceChildren();
    const stats = soilSampleStats(savedSamples, atlasRecords);
    refreshMobile();
    q("soilOverview").replaceChildren(node("p", t("soilSampleCount") + ": " + displayNumber(stats.samples)), node("p", t("soilFieldCount") + ": " + displayNumber(stats.fields)), ...(stats.ph.length ? stats.ph.map(group => node("p", t("soilAveragePh") + " (" + methodLabel(group.method) + ", n=" + displayNumber(group.count) + "): " + displayNumber(group.mean))) : [node("p", t("soilAveragePh") + ": —")]));
  }
  function persistSamples(next) {
    localStorage.setItem(sampleStorageKey, JSON.stringify(next));
    savedSamples = next;
    window.dispatchEvent(new Event(SOIL_SAMPLE_CHANGE));
  }
  q("soilSampleName").addEventListener("input",()=>{
    const title=q("soilReportSampleName");
    if(title)title.textContent=i18n.t("tissue.diagnosisName")+": "+(q("soilSampleName").value.trim()||"—");
    refreshMobile();
  });
  q("soilSavedSample").addEventListener("change", () => sampleOptions(q("soilSavedSample").value));
  q("soilSearch").addEventListener("input", () => sampleOptions(q("soilSavedSample").value));
  q("soilCompareWith").addEventListener("change", () => {
    q("soilComparison").replaceChildren();
    q("soilCompare").disabled = q("soilSavedSample").value === "" || q("soilCompareWith").value === "";
  });
  q("soilCompare").addEventListener("click", () => {
    const first = savedSamples[Number(q("soilSavedSample").value)];
    const second = savedSamples[Number(q("soilCompareWith").value)];
    if (!first || !second || first === second) return;
    const table = document.createElement("table");
    const head = table.createTHead().insertRow();
    [t("parameter"), first.name, second.name, t("soilDelta")].forEach(value => head.append(node("th", value)));
    const body = table.createTBody();
    for (const row of compareSoilSamples(first, second)) {
      const cell = item => item ? displayNumber(item.value) + " " + item.unit + " (" + methodLabel(item.method) + ")" : "—";
      const tr = body.insertRow();
      for (const value of [row.key, cell(row.first), cell(row.second), displayNumber(row.delta)]) tr.insertCell().textContent = value;
    }
    const scroll=node("div","");scroll.className="sl-table-scroll";scroll.append(table);
    q("soilComparison").replaceChildren(node("p", t("soilCompareLimit")), scroll);
  });
  q("soilSampleSave").addEventListener("click", () => {
    if (!soilReport || !soilInput) return;
    try {
      const name = q("soilSampleName").value.trim();
      if (!name || name.length > 160) throw new Error(t("invalid"));
      if (savedSamples.some(sample => sample.name === name)) throw new Error(i18n.t("tissue.duplicate"));
      persistSamples([...savedSamples, { name, input: soilInput }]);
      sampleOptions(String(savedSamples.length - 1));
      q("soilStatus").textContent = i18n.t("tissue.saved");
    } catch (error) { q("soilStatus").textContent = error.message; }
  });
  q("soilSampleLoad").addEventListener("click", () => {
    try {
      const selected = q("soilSavedSample").value;
      if (selected === "") return;
      const sample = savedSamples[Number(selected)];
      if (!sample?.input || !soilSchema.profiles.includes(sample.input.profile)) throw new Error(t("invalid"));
      const data = sample.input;
      if (!data.measurements || Object.entries(data.measurements).some(([key, measurement]) =>
        !soilRows.has(key) || !soilRows.get(key).spec.methods.includes(measurement.method) ||
        soilRows.get(key).spec.unit !== measurement.unit || !Number.isFinite(measurement.value))) throw new Error(t("invalid"));
      resetSoil();
      sampleOptions(selected);
      q("soilSampleName").value = sample.name;
      q("soilReference").value = data.profile;
      q("soilCrop").value = data.crop || "";
      q("soilStage").value = data.stage || "";
      for (const [key, id] of Object.entries(metadataFields)) q(id).value = data.sample_metadata?.[key] || "";
      preserveAtlasSelection(data.sample_metadata?.atlas_record_id);
      q("soilDepthStart").value = data.sample_depth_cm?.[0] ?? "";
      q("soilDepthEnd").value = data.sample_depth_cm?.[1] ?? "";
      for (const [key, measurement] of Object.entries(data.measurements)) {
        const row = soilRows.get(key);
        row.input.value = String(measurement.value);
        row.method.value = measurement.method;
      }
      soilDraft?.save();
      if (document.documentElement.dataset.uiLayout === "mobile" || q("soilTestDialog").dataset.slRouted === "true") onSoilNavigate?.("analysis");
      q("soilCalculate").click();
    } catch (error) { q("soilStatus").textContent = error.message; }
  });
  q("soilSampleDelete").addEventListener("click", () => {
    const selected = q("soilSavedSample").value;
    if (selected === "" || !window.confirm(i18n.t("tissue.deleteConfirm"))) return;
    try {
      persistSamples(savedSamples.filter((_, index) => index !== Number(selected)));
      sampleOptions();
    } catch (error) { q("soilStatus").textContent = error.message; }
  });
  let atlasFieldRequest = 0;
  async function refreshAtlasFields(requestedId) {
    const select = q("soilAtlasField");
    const version = ++atlasFieldRequest;
    const previous = select.value;
    try {
      const records = await listReports();
      if (version !== atlasFieldRequest) return;
      const selection = select.value === previous && records.some(record => record.id === requestedId)
        ? requestedId : select.value;
      atlasRecords = records;
      const groups = new Map();
      for (const record of records) {
        const key = atlasFieldKey(record);
        if (!groups.has(key) || record.id === selection) groups.set(key, record);
      }
      select.replaceChildren(option(t("none"), ""), ...[...groups.values()].map(record => option(record.field.name, record.id)));
      preserveAtlasSelection(selection);
      if (selection !== previous && selection === requestedId) invalidate();
      q("soilAtlasStatus").textContent = "";
      if (soilSchema) sampleOptions(q("soilSavedSample").value);
    } catch {
      if (version === atlasFieldRequest) q("soilAtlasStatus").textContent = i18n.t("land.storageFailed");
    }
  }
  function preserveAtlasSelection(id) {
    const select = q("soilAtlasField");
    if (id && ![...select.options].some(item => item.value === id)) select.add(option(id + " — " + t("soilAtlasArchived"), id));
    select.value = id || "";
  }
  q("soilAtlasRefresh").addEventListener("click", () => { void refreshAtlasFields(); });
  let soilDraft;
  const refreshSoilCrops = bindCropSuggestions(q("soilCrop"), i18n, () => Object.keys(soilSchema?.crops || {}));
  async function activateSoil() {
    void refreshAtlasFields();
    if (soilSchema || opening) return;
    opening = true;
    try {
      soilSchema = await api.getJson("/soil-test/schema", t("invalid"));
      const reference = q("soilReference");
      const selected = reference.value;
      const labels = new Map(Array.from(reference.options, item => [item.value, item]));
      reference.replaceChildren(...soilSchema.profiles.map(key => labels.get(key) || option(key, key)));
      if (soilSchema.profiles.includes(selected)) reference.value = selected;
      drawSoil();
      refreshSoilCrops();
      soilDraft = bindFormDraft("horticalc.soil.sampleDraft.v1", q("soilTestDialog"), {
        ...draftFields(["soilCrop", "soilStage", "soilReference", "soilSampleName", "soilDepthStart", "soilDepthEnd", ...Object.values(metadataFields)]),
        ...Object.fromEntries(Array.from(soilRows, ([key, { input }]) => ["measure:" + key, input])),
        ...Object.fromEntries(Array.from(soilRows, ([key, { method }]) => ["method:" + key, method])),
      }, { onFailure: () => { q("soilStatus").textContent = i18n.t("errors.saveFailed"); } });
      try {
        savedSamples = readSoilSamples();
      } catch (error) { q("soilStatus").textContent = t("invalid") + ": " + error.message; }
      sampleOptions();
      q("soilCalculate").disabled = false;
    } catch (error) { soilSchema = null; q("soilStatus").textContent = t("invalid") + ": " + error.message; }
    finally { opening = false; }
  }
  for (const id of ["soilReference", "soilCrop", "soilStage", "soilDepthStart", "soilDepthEnd", ...Object.values(metadataFields)]) q(id).addEventListener("input", () => invalidate());
  q("soilCalculate").addEventListener("click", async () => {
    if (!soilSchema) return;
    invalidate();
    const revision = soilRevision;
    try {
      const input = soilPayload();
      const data = await api.postJson("/soil-test/diagnose", input, t("invalid"));
      if (revision !== soilRevision) return;
      soilReport = data;
      soilInput = input.data;
      onSoilReport({ ...soilInput, name: q("soilSampleName").value.trim() });
      renderSoil(data);
      syncNutrition();
      q("soilExport").disabled = false;
      q("soilSampleSave").disabled = false;
      q("soilStatus").textContent = t("done");
    } catch (error) { if (revision === soilRevision) { invalidate(); q("soilStatus").textContent = t("invalid") + ": " + error.message; } }
  });
  q("soilReset").addEventListener("click", resetSoil);

  function exportReport(report, filename) {
    if (!report) return;
    const url = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], { type: "application/json" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  q("soilExport").addEventListener("click", () => exportReport(soilReport, "agrinest-nutrilab-soil-report.json"));
  q("soilReportPdf").addEventListener("click", async () => {
    if (!soilReport) return;
    const revision = soilRevision;
    q("soilReportPdf").disabled = true;
    try {
      const pdf = await makeWaterReportPdf(farmerReportText(q("soilResult")), i18n.getLocale() === "fa");
      if (revision !== soilRevision) return;
      const url = URL.createObjectURL(pdf);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "agrinest-nutrilab-soil-report.pdf";
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) { if(revision===soilRevision)q("soilStatus").textContent = error.message; }
    finally { if (revision === soilRevision && soilReport) q("soilReportPdf").disabled = false; }
  });
  const climate = mountClimateWorkspace({ api, i18n, exportReport, onReading: onClimateReading, onProfiles: onClimateProfiles, onNavigate: onClimateNavigate, onBack: onClimateBack });
  i18n.onLocaleChange(() => {
    sampleOptions(q("soilSavedSample").value);
    void refreshAtlasFields();
    for (const [key, { spec, label, method }] of soilRows) {
      formatSoilMeasurementLabel(label,spec,key);
      label.parentElement.cells[1].dataset.slValueLabel=t("value");
      label.parentElement.cells[2].dataset.slMethodLabel=t("method");
      for (const item of method.options) item.textContent = methodLabel(item.value);
      method.setAttribute("aria-label", key + " " + t("method"));
    }
    if (soilReport) renderSoil(soilReport);
    refreshMobile();
  });
  soilMobile = mountSoilMobile({i18n,format:displayNumber,onNavigate:onSoilNavigate,onBack:onSoilBack,getState:()=>({report:soilReport,input:soilInput,schema:soilSchema,stats:soilSampleStats(savedSamples,atlasRecords)})});
  syncNutrition();
  return { activateSoil, renderClimateTab: climate.renderDetail, renderSoilTab: soilMobile.show, selectAtlasField: refreshAtlasFields };
}
