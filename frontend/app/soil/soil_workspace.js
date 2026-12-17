// OWNER LAW — MODULE REMOVABILITY (AGENTS.md): every function must preserve other domains when this domain or its UI is physically removed. Cross-domain runtime coupling is forbidden; violations block acceptance.
import { createLatestRequestGate } from "../../request_gate.js";
import { numberFormatter } from "../formatting.js";
import { dateFormatter } from "../civil_day.js";
import { byId as q } from "../element_lookup.js";
import { createSoilMeasurements } from "./soil_measurements.js";
import { downloadBlob, downloadText, downloadJson } from "../download.js";
import { bindFormDraft, draftFields } from "../form_draft.js";
import { bindCropSuggestions } from "../crop_suggestions.js";
import { mountSoilMobile } from "./soil_mobile.js";
import { tableReportPdf } from "../report_export.js";
import { renderSoilDocument } from "./soil_report_document.js";
import { farmerReportText, printFarmerReport } from "../farmer_report.js";
import { soilSampleStats, searchSoilSamples, compareSoilSamples, atlasFieldKey, readSoilSamples, writeSoilSamples, SOIL_SAMPLE_CHANGE } from "./soil_lab_samples.js";


export function mountSoilWorkspace({ listAtlasFieldsV1, api, i18n, onSoilReport = () => {}, onSoilNavigate, onSoilBack }) {
  const t = (key) => i18n.t("science." + key);
  let soilSchema;
  let soilReport;
  const soilGate = createLatestRequestGate();
  let opening = false;
  let soilInput = null;
  let savedSamples = [];
  let atlasRecords = [];
  const saveText = q("soilReportDownload");
  const printDocument = q("soilReportPrint");
  saveText.addEventListener("click", () => {
    if (!saveText.disabled) downloadText(farmerReportText(q("soilResult")), "agrinest-nutrilab-soil-report.txt");
  });
  printDocument.addEventListener("click", () => {
    if (!printDocument.disabled) printFarmerReport(q("soilResult"), i18n, true);
  });
  let reportDate;
  let soilMobile;
  const refreshMobile = () => soilMobile?.update();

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
  const { soilRows, metadataFields, methodLabel, formatSoilMeasurementLabel, drawSoil, soilPayload } = createSoilMeasurements({ q, t, i18n, node, option, invalidate });
  function displayNumber(value) {
    return Number.isFinite(value) ? numberFormatter(i18n.getLocale(), { maximumFractionDigits: 8, useGrouping: false }).format(value) : "—";
  }
  function invalidate() {
    soilGate.invalidate();
    q("soilSampleSave").disabled = true;
    soilReport = null;
    soilInput = null;
    q("soilResult").replaceChildren();
    saveText.disabled = printDocument.disabled = true;
    q("soilResult").replaceChildren();
    q("soilStatus").textContent = "";
    q("soilExport").disabled = true;
    q("soilReportPdf").disabled = true;
    refreshMobile();
  }
  function renderSoil(report) {
    const fa = i18n.getLocale() === "fa";
    const meta = soilInput.sample_metadata || {};
    const fields = [
      [i18n.t("science.labDiagnosisName"), q("soilSampleName").value.trim()],
      [t("soilApplicant"), meta.applicant_name],
      [t("soilLabNumber"), meta.lab_number],
      [t("soilField"), meta.field_id || (meta.atlas_record_id && q("soilAtlasField").selectedOptions[0]?.textContent)],
      [t("soilSamplingDate"), meta.sample_date],
      [t("soilAnalysisDate"), meta.analysis_date],
      [t("depth"), soilInput.sample_depth_cm?.map(displayNumber).join("–")],
      ...(meta.root_depth_cm != null && meta.root_depth_cm !== "" && Number.isFinite(Number(meta.root_depth_cm))
        ? [[t("soilRootDepth"), displayNumber(Number(meta.root_depth_cm)) + " cm"]] : []),
      [t("soilIssueDate"), dateFormatter(i18n.getLocale()).format(reportDate)],
      [t("crop"), fa ? soilSchema.crops?.[soilInput.crop] || soilInput.crop : soilInput.crop],
    ];
    renderSoilDocument(q("soilResult"), report, { fields, i18n, t, fa, displayNumber,
      name: key => soilRows.get(key)?.spec.name_en || key });
    saveText.disabled = printDocument.disabled = false;
    q("soilReportPdf").disabled = false;
    refreshMobile();
  }
  function resetSoil() {
    q("soilSampleName").value = "";
    sampleOptions();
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
    writeSoilSamples(next);
    savedSamples = next;
    window.dispatchEvent(new Event(SOIL_SAMPLE_CHANGE));
  }
  q("soilSampleName").addEventListener("input",()=>{
    const title=q("soilReportSampleName");
    if(title)title.textContent=i18n.t("science.labDiagnosisName")+": "+(q("soilSampleName").value.trim()||"—");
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
      if (savedSamples.some(sample => sample.name === name)) throw new Error(i18n.t("science.labDuplicate"));
      persistSamples([...savedSamples, { name, input: soilInput }]);
      sampleOptions(String(savedSamples.length - 1));
      q("soilStatus").textContent = i18n.t("science.labSaved");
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
    if (selected === "" || !window.confirm(i18n.t("science.labDeleteConfirm"))) return;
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
      const records = await listAtlasFieldsV1();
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
      drawSoil(soilSchema);
      refreshSoilCrops();
      soilDraft = bindFormDraft("horticalc.soil.sampleDraft.v1", q("soilTestDialog"), {
        ...draftFields(["soilCrop", "soilStage", "soilReference", "soilSampleName", "soilDepthStart", "soilDepthEnd", ...Object.values(metadataFields)]),
        ...Object.fromEntries(Array.from(soilRows, ([key, { input }]) => ["measure:" + key, input])),
        ...Object.fromEntries(Array.from(soilRows, ([key, { method }]) => ["method:" + key, method])),
      }, { onFailure: () => { q("soilStatus").textContent = i18n.t("errors.saveFailed"); } });
      try {
        savedSamples = readSoilSamples();
      } catch { q("soilStatus").textContent = i18n.t("errors.archiveUnreadable"); }
      sampleOptions();
      q("soilCalculate").disabled = false;
    } catch (error) { soilSchema = null; q("soilStatus").textContent = t("invalid") + ": " + error.message; }
    finally { opening = false; }
  }
  for (const id of ["soilReference", "soilCrop", "soilStage", "soilDepthStart", "soilDepthEnd", ...Object.values(metadataFields)]) q(id).addEventListener("input", () => invalidate());
  q("soilCalculate").addEventListener("click", async () => {
    if (!soilSchema) return;
    invalidate();
    const revision = soilGate.current();
    try {
      const input = soilPayload();
      const data = await api.postJson("/soil-test/diagnose", input, t("invalid"));
      if (!soilGate.isCurrent(revision)) return;
      soilReport = data;
      soilInput = input.data;
      reportDate = new Date();
      onSoilReport({ ...soilInput, name: q("soilSampleName").value.trim() });
      renderSoil(data);
      q("soilExport").disabled = false;
      q("soilSampleSave").disabled = false;
      q("soilStatus").textContent = t("done");
    } catch (error) { if (soilGate.isCurrent(revision)) { invalidate(); q("soilStatus").textContent = t("invalid") + ": " + error.message; } }
  });
  q("soilReset").addEventListener("click", resetSoil);
  q("soilSampleName").addEventListener("input", () => { if (soilReport) { soilGate.invalidate(); renderSoil(soilReport); } });

  q("soilExport").addEventListener("click", () => soilReport && downloadJson(soilReport, "agrinest-nutrilab-soil-report.json"));
  q("soilReportPdf").addEventListener("click", async () => {
    if (!soilReport) return;
    const revision = soilGate.current();
    q("soilReportPdf").disabled = true;
    try {
      const pdf = await tableReportPdf(q("soilResult"), i18n.getLocale());
      if (!soilGate.isCurrent(revision)) return;
      downloadBlob(pdf, "agrinest-nutrilab-soil-report.pdf");
    } catch (error) { if(soilGate.isCurrent(revision))q("soilStatus").textContent = error.message; }
    finally { if (soilGate.isCurrent(revision) && soilReport) q("soilReportPdf").disabled = false; }
  });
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
  soilMobile = mountSoilMobile({i18n,format:displayNumber,onNavigate:onSoilNavigate,onBack:onSoilBack,getState:()=>({report:soilReport,input:soilInput,schema:soilSchema,samples:savedSamples,stats:soilSampleStats(savedSamples,atlasRecords)})});
  return { activateSoil, renderSoilTab: soilMobile.show, selectAtlasField: refreshAtlasFields };
}
