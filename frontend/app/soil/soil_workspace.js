import { bindCopyButton } from "../notifications.js";
import { workspaceRoutes } from "./routes.js";
import "../../i18n/soil/i18n_register.js";
import { batchLabel } from "./batch_credit_labels.js";
import { numericDocument } from "../../runtime/data_contract.js";
import { parseAssayInput } from "../formatting.js";
import { storageGet, storageSet } from "../storage.js";
// OWNER LAW — MODULE REMOVABILITY (AGENTS.md): every function must preserve other domains when this domain or its UI is physically removed. Cross-domain runtime coupling is forbidden; violations block acceptance.
import { createLatestRequestGate } from "../../request_gate.js";
import { numberFormatter } from "../formatting.js";
import { byId as q } from "../element_lookup.js";
import { soilBatchCreditContext } from "./context.js";
import { createSoilMeasurements } from "./soil_measurements.js";
import { bindJsonTransfer, downloadBlob, downloadText, downloadJson } from "../download.js";
import { mountSoilMobile } from "./soil_mobile.js";
import { soilReportPdf } from "./soil_report_pdf.js";
import { renderSoilDocument, soilText, printSoil } from "./soil_report_document.js";
import { soilSampleStats, searchSoilSamples, compareSoilSamples, readSoilSamples, writeSoilSamples } from "./soil_lab_samples.js";


function bindCropSuggestions(input, i18n, bank) {
  const list = document.createElement("datalist");
  list.id = input.id + "-crop-options";
  input.setAttribute("list", list.id);
  input.after(list);
  function refresh() {
    const locale = i18n.getLocale();
    const labels = [...new Set(bank())].map(value => {
      const key = "cropFilter.value." + value;
      const title = i18n.t(key);
      return [value, title === key ? value : title];
    });
    labels.sort((a, b) => a[1].localeCompare(b[1], locale));
    list.replaceChildren(...labels.map(([value, label]) => new window.Option(label, value)));
  }
  refresh();
  i18n.onLocaleChange(refresh);
  return refresh;
}

function mountSoilWorkspace({ api, i18n, onSoilNavigate, onSoilBack }) {
  const t = (key) => i18n.t("science." + key);
  let soilSchema;
  let soilReport;
  const soilGate = createLatestRequestGate();
  let opening = false;
  let soilInput = null;
  let savedSamples = [], editingSample = null;
  const updateSample=document.createElement("button");
  updateSample.type="button";
  updateSample.dataset.i18n="science.labUpdate";
  updateSample.textContent=i18n.t("science.labUpdate");
  updateSample.disabled=true;
  q("soilSampleSave").after(updateSample);
  function refreshUpdate(){
    const selection=q("soilSavedSample").value;
    updateSample.disabled=!soilReport||!editingSample||!selection||savedSamples[Number(selection)]!==editingSample;
  }
  updateSample.onclick=()=>{
    if(updateSample.disabled||!soilReport||!soilInput)return;
    const index=savedSamples.indexOf(editingSample), name=q("soilSampleName").value.trim();
    try{
      if(index<0||String(index)!==q("soilSavedSample").value||!name||name.length>160)throw Error(t("invalid"));
      if(savedSamples.some((row,i)=>i!==index&&row.name===name))throw Error(i18n.t("science.labDuplicate"));
      const updated={...editingSample,name,input:soilInput};
      persistSamples(savedSamples.map((row,i)=>i===index?updated:row));
      editingSample=updated;
      sampleOptions(String(index));
      q("soilStatus").textContent=i18n.t("science.labSaved");
    }catch(error){q("soilStatus").textContent=error.message;}
  };
  // Export only this layer and identifiers. Keep the full lab report private.
  const layerButton = document.createElement("button");
  layerButton.type = "button";
  layerButton.textContent = "NO₃–N / NH₄–N · g · JSON";
  layerButton.disabled = true;
  q("soilExport").after(layerButton);
  const saveText = q("soilReportDownload");
  const printDocument = q("soilReportPrint");
  const copyButton=bindCopyButton(saveText,i18n,()=>soilText(q("soilResult")),()=>soilGate.current(),q("soilStatus"));
  saveText.addEventListener("click", () => {
    if (!saveText.disabled) downloadText(soilText(q("soilResult")), "agrinest-nutrilab-soil-report.txt");
  });
  printDocument.addEventListener("click", () => {
    if (!printDocument.disabled) printSoil(q("soilResult"), i18n);
  });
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
    updateSample.disabled = q("soilSampleSave").disabled = true;
    soilReport = null;
    soilInput = null;
    sampleExport.disabled = copyButton.disabled = saveText.disabled = printDocument.disabled = true;
    q("soilResult").replaceChildren();
    q("soilStatus").textContent = "";
    q("soilExport").disabled = true;
    layerButton.disabled = true;
    q("soilReportPdf").disabled = true;
    refreshMobile();
  }
  function renderSoil(report) {
    const fa = i18n.getLocale() === "fa";
    const meta = soilInput.sample_metadata || {};
    const fields = [
      [t("soilSampleTitle"), q("soilSampleName").value.trim()],
      [t("soilLabNumber"), meta.lab_number],
      [t("soilLabName"), meta.lab_name],
      [t("soilApplicant"), meta.applicant_name],
      [t("soilSamplingDate"), meta.sample_date],
      [t("soilAnalysisDate"), meta.analysis_date],
      [t("soilField"), meta.field_id],
      [t("soilRootDepth"), meta.root_depth_cm ? displayNumber(Number(meta.root_depth_cm)) + " cm" : null],
      // Depth is scientific sample context, not an administrative blank field.
      [t("depth"), soilInput.sample_depth_cm?.map(displayNumber).join("–")],
    ];
    renderSoilDocument(q("soilResult"), report, { fields, i18n, t, fa, displayNumber,
      name: key => soilRows.get(key)?.spec.name_en || key });
    sampleExport.disabled = copyButton.disabled = saveText.disabled = printDocument.disabled = false;
    q("soilReportPdf").disabled = false;
    refreshMobile();
  }
  function resetSoil() {
    editingSample=null;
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
    refreshUpdate();
    q("soilSampleLoad").disabled = !soilSchema || select.value === "";
    q("soilSampleDelete").disabled = !soilSchema || select.value === "";
    const other = q("soilCompareWith");
    const previous = other.value;
    other.replaceChildren(option(t("none"), ""));
    savedSamples.forEach((sample, index) => { if (String(index) !== select.value) other.add(option(sample.name, String(index))); });
    other.value = previous;
    q("soilCompare").disabled = select.value === "" || other.value === "";
    q("soilComparison").replaceChildren();
    const stats = soilSampleStats(savedSamples);
    refreshMobile();
    q("soilOverview").replaceChildren(node("p", t("soilSampleCount") + ": " + displayNumber(stats.samples)), node("p", t("soilFieldCount") + ": " + displayNumber(stats.fields)), ...(stats.ph.length ? stats.ph.map(group => node("p", t("soilAveragePh") + " (" + methodLabel(group.method) + ", n=" + displayNumber(group.count) + "): " + displayNumber(group.mean))) : [node("p", t("soilAveragePh") + ": —")]));
  }
  function persistSamples(next) {
    if(JSON.stringify(readSoilSamples())!==JSON.stringify(savedSamples))throw Error(i18n.t("errors.saveFailed"));
    writeSoilSamples(next);
    savedSamples = next;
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
      editingSample=savedSamples.at(-1);
      sampleOptions(String(savedSamples.length - 1));
      q("soilStatus").textContent = i18n.t("science.labSaved");
    } catch (error) { q("soilStatus").textContent = error.message; }
  });
  const sampleExport=bindJsonTransfer(q("soilSampleLoad"),{
    i18n,filename:"soil-sample.json",
    importKey:"science.labImportFile",exportKey:"science.labExportFile",
    version:()=>JSON.stringify([soilGate.current(), q("soilSavedSample").value, q("soilSampleName").value]),
    read:()=>soilInput&&{schema:"agrinest.soil.sample.v1",sample:{name:q("soilSampleName").value,input:soilInput}},
    failed:()=>{q("soilStatus").textContent=t("invalid");},
    async receive(doc,current){
      const sample=doc?.sample;
      if(!soilSchema||doc?.schema!=="agrinest.soil.sample.v1"||!sample?.input?.measurements||
          typeof sample.name!=="string"||sample.name.length>160)throw Error();
      await api.postJson("/soil-test/diagnose",{data:sample.input},t("invalid"));
      if(current())loadSample(sample,"");
    }
  });
  sampleExport.disabled=true;
  q("soilSampleLoad").addEventListener("click", () => {
    const selected=q("soilSavedSample").value;
    if(selected!=="")loadSample(savedSamples[Number(selected)],selected);
  });
  function loadSample(sample,selected){
    try {
      if (!sample?.input || !soilSchema.profiles.includes(sample.input.profile)) throw new Error(t("invalid"));
      const data = sample.input;
      if (!data.measurements || Object.entries(data.measurements).some(([key, measurement]) =>
        !soilRows.has(key) || !soilRows.get(key).spec.methods.includes(measurement.method) ||
        soilRows.get(key).spec.unit !== measurement.unit || !Number.isFinite(measurement.value))) throw new Error(t("invalid"));
      resetSoil();
      editingSample=selected===""?null:sample;
      sampleOptions(selected);
      q("soilSampleName").value = sample.name;
      q("soilReference").value = data.profile;
      q("soilCrop").value = data.crop || "";
      q("soilStage").value = data.stage || "";
      for (const [key, id] of Object.entries(metadataFields)) q(id).value = data.sample_metadata?.[key] || "";
      if (!q("soilField").value && data.sample_metadata?.atlas_record_id) q("soilField").value = data.sample_metadata.atlas_record_id;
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
  }
  q("soilSampleDelete").addEventListener("click", () => {
    const selected = q("soilSavedSample").value;
    if (selected === "" || !window.confirm(i18n.t("science.labDeleteConfirm"))) return;
    try {
      persistSamples(savedSamples.filter((_, index) => index !== Number(selected)));
      sampleOptions();
    } catch (error) { q("soilStatus").textContent = error.message; }
  });
  let soilDraft;
  const refreshSoilCrops = bindCropSuggestions(q("soilCrop"), i18n, () => Object.keys(soilSchema?.crops || {}));
  async function activateSoil() {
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
      const draftKey = "horticalc.soil.sampleDraft.v1";
      const previousDraft = storageGet(draftKey, null);
      soilDraft = bindFormDraft(draftKey, q("soilTestDialog"), {
        ...draftFields(["soilCrop", "soilStage", "soilReference", "soilSampleName", "soilDepthStart", "soilDepthEnd", ...Object.values(metadataFields)]),
        ...Object.fromEntries(Array.from(soilRows, ([key, { input }]) => ["measure:" + key, input])),
        ...Object.fromEntries(Array.from(soilRows, ([key, { method }]) => ["method:" + key, method])),
      }, { onFailure: () => { q("soilStatus").textContent = i18n.t("errors.saveFailed"); } });
      if (!q("soilField").value && typeof previousDraft?.soilAtlasField === "string" && previousDraft.soilAtlasField) {
        q("soilField").value = previousDraft.soilAtlasField;
        soilDraft.save();
      }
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
      renderSoil(data);
      q("soilExport").disabled = false;
      layerButton.disabled = data.mineral_inventory?.status !== "measured_layer"
        || !data.sample_metadata?.lab_number || !data.sample_metadata?.field_id;
      q("soilSampleSave").disabled = false;
      refreshUpdate();
      q("soilStatus").textContent = t("done");
    } catch (error) { if (soilGate.isCurrent(revision)) { invalidate(); q("soilStatus").textContent = t("invalid") + ": " + error.message; } }
  });
  q("soilReset").addEventListener("click", resetSoil);
  q("soilSampleName").addEventListener("input", () => { if (soilReport) { soilGate.invalidate(); renderSoil(soilReport); } });

  layerButton.addEventListener("click", () => {
    const snapshot = soilBatchCreditContext(!layerButton.disabled, soilInput, soilReport);
    if (!snapshot) return;
    const { mineral_inventory } = snapshot.result;
    const area = parseAssayInput(window.prompt(batchLabel(i18n.getLocale(), "area")) ?? "");
    const fraction = parseAssayInput(window.prompt(batchLabel(i18n.getLocale(), "fraction")) ?? "") / 100;
    if (!(area > 0 && fraction > 0 && fraction <= 1)) return;
    if (!window.confirm(batchLabel(i18n.getLocale(), "confirm"))) return;
    try {
      const grams = {};
      for (const source of ["NO3_N", "NH4_N"]) {
        const mass = mineral_inventory.kg_n_per_ha?.[source];
        if (typeof mass === "number" && mass > 0) grams[source] = mass * area * fraction * 1000;
      }
      // The Soil owner exports its reviewed nitrogen inventory. Nutrition
      // interprets legacy nitrogen labels only when the user imports the file.
      if (Object.values(grams).some(mass => !(mass > 0) || !Number.isFinite(mass))) throw new Error(t("invalid"));
      downloadJson(numericDocument(grams, "element-batch-credit-v1", "grams"), "soil-batch-credit.json");
    } catch { q("soilStatus").textContent = t("invalid"); }
  });
  q("soilExport").addEventListener("click", () => soilReport && downloadJson(soilReport, "agrinest-nutrilab-soil-report.json"));
  q("soilReportPdf").addEventListener("click", async () => {
    if (!soilReport) return;
    const revision = soilGate.current();
    q("soilReportPdf").disabled = true;
    try {
      const pdf = await soilReportPdf(q("soilResult"), i18n.getLocale());
      if (!soilGate.isCurrent(revision)) return;
      downloadBlob(pdf, "agrinest-nutrilab-soil-report.pdf");
    } catch (error) { if(soilGate.isCurrent(revision))q("soilStatus").textContent = error.message; }
    finally { if (soilGate.isCurrent(revision) && soilReport) q("soilReportPdf").disabled = false; }
  });
  i18n.onLocaleChange(() => {
    sampleOptions(q("soilSavedSample").value);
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
  soilMobile = mountSoilMobile({i18n,format:displayNumber,onNavigate:onSoilNavigate,onBack:onSoilBack,getState:()=>({report:soilReport,input:soilInput,schema:soilSchema,samples:savedSamples,stats:soilSampleStats(savedSamples)})});
  return { activateSoil, renderSoilTab: soilMobile.show };
}

export function register({ api, shell, i18n }) {
  const page = mountSoilWorkspace({ api, i18n,
    onSoilNavigate: (detail, options) => shell.show("soil", { detail, ...options }), onSoilBack: () => shell.back("soil"),
  });
  return {
    layout(mode) { document.getElementById("soilTestDialog")?.classList.toggle("is-hidden", mode !== "soil"); },
    routes: workspaceRoutes,
    view(view) { if (view === "soil") page.activateSoil(); },
    detail(view, key) { if (view === "soil") page.renderSoilTab(key); },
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

function draftFields(ids) {
  return Object.fromEntries(ids.map(id => [id, document.getElementById(id)]));
}

