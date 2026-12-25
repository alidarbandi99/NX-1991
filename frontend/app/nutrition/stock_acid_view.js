import { stockCitricFormLabel, stockAcidTemperatureLabel, stockAcidIncompleteText } from "../../i18n/nutrition/preparation_labels_v1.js";
import { buildStockPlanPayload } from "./preparation_request_v1.js";
import { labelsFor } from "../../i18n/runtime.js";
import { diagnosticLabel, preparationError, preparationText } from "./stock_display.js";
import { parseAssayInput, numericDraft } from "../formatting.js";
import { installCompactAcidFields } from "./acid_compact_editor.js";
import { defaultAcidBank, acidBankChoices, confirmedAcidRows, readManualWaterInputs, readPreparationAcidInputs, iranAcidPreset, readManualAcidInputs, waterFields, endpointKeys, preparationFields } from "./stock_acid_model.js";

// Preserve the established public imports while consumers move to their owning modules.
export { defaultAcidBank, acidBankChoices, replaceAcidAdjusters, confirmedAcidRows, manualAcidSolveSettings, readManualWaterInputs, readPreparationAcidInputs, iranAcidPreset, readManualAcidInputs } from "./stock_acid_model.js";
export { acidAccountingQuantities, irrigationAcidLines } from "./stock_acid_report.js";

function populateAcidBank(select, bank, scope, locale, t) {
  const { acidNames } = labelsFor(locale);
  select.add(new window.Option("—", ""));
  for (const value of acidBankChoices(bank, scope)) {
    const name = value === "urea_sulfuric" ? t("stock.ureaSulfuric") : acidNames[value] + " · " + value;
    select.add(new window.Option(name, value));
  }
  select.dataset.acidBank = scope;
  select.dataset.acidBankSource = Array.isArray(bank?.[scope]) && bank !== defaultAcidBank ? "engine" : "bundled";
}


function clearProductAssay(fields) {
  for (const key of ["concentration_wt_percent", "density_g_ml"]) {
    fields[key].value = "";
    fields[key].placeholder = "";
  }
}

function addSourceEvidence(section, settings, update, t, textElement) {
  const fields = {};
  for (const [key, { translation }] of Object.entries(waterFields)) {
    const label = textElement("label", t("stock.carrierTemperature") + " · " +
      t(translation));
    const input = document.createElement("input");
    input.type = "text";
    input.inputMode = "decimal";
    input.className = "input-field";
    input.dataset.acidWaterField = key;
    input.value = settings.carrier_temperature?.chemistry_evidence?.[key] ?? "";
    input.addEventListener("input", () => update());
    fields[key] = input;
    label.append(input);
    section.append(label);
  }
  return fields;
}

const acidDrafts = new WeakMap();

// An explicitly selected but incomplete tank treatment must not silently become no acid.
export function preparationAcidDraftValid(settings, directLiters) {
  const state=acidDrafts.get(settings);
  if(state?.irrigation?.chemical&&!settings.irrigation_acid)return false;
  const drafts=state?.preparation || {};
  const scopes=settings.mode==="direct" ? ["direct"] : Object.keys(settings.tanks || {});
  return scopes.every(id=>{
    const draft=drafts[id] || settings.water_acid_advice?.[id];
    if(!draft?.chemical)return true;
    const parsed=readPreparationAcidInputs(draft.chemical,draft).advice;
    const limit=id==="direct"?directLiters:settings.tanks?.[id]?.liters;
    return Boolean(parsed && (!Number.isFinite(limit)||parsed.water_liters<=limit));

  });
}

function renderAlkalinityBasis({canonical,w,drafts,textElement,updateIrrigationAcid,compact=false}) {
    const basisLabel = textElement("label", w[3]);
    const basis = document.createElement("select");
    basis.dataset.acidAlkalinityBasis = "";
    for (const [value, title] of [["auto",w[4]],["mg",w[5]],["meq",w[6]]]) basis.add(new window.Option(title,value));
    basis.value = drafts.alkalinityBasis || (canonical.value.trim() ? "mg" : "auto");
    basisLabel.append(basis);
    canonical.parentElement.before(basisLabel);
    const meqLabel = textElement("label", w[7] + " \u2066(meq/L)\u2069");
    const meq = document.createElement("input");
    meq.type = "text"; meq.inputMode = "decimal"; meq.className = "input-field";
    meq.dataset.acidAlkalinityMeq = "";
    if (basis.value === "meq") meq.value = drafts.alkalinityMeq ?? (canonical.value.trim() ? String(Number(canonical.value)/50.04) : "");
    meqLabel.append(meq);
    canonical.parentElement.after(meqLabel);
    const autoNote=textElement("p",w[13],"hint acid-auto-note");
    meqLabel.after(autoNote);
    function syncBasis() {
      canonical.parentElement.hidden = basis.value !== "mg";
      meqLabel.hidden = basis.value !== "meq";
      canonical.disabled = basis.value !== "mg";
      meq.disabled = basis.value !== "meq";
      autoNote.hidden=compact && basis.value!=="auto";
    }
    function updateBasis() {
      if (basis.value === "auto") canonical.value = "";
      else if (basis.value === "meq") {
        const value = parseAssayInput(meq.value);
        canonical.value = value === null ? "" : Number.isFinite(value) ? String(value * 50.04) : meq.value;
      }
      drafts.alkalinityBasis = basis.value;
      drafts.alkalinityMeq = meq.value;
      syncBasis();
    }
    basis.addEventListener("change", () => {
      if (basis.value === "meq") {
        const value = parseAssayInput(canonical.value);
        meq.value = Number.isFinite(value) ? String(value / 50.04) : "";
      }
      updateIrrigationAcid();
    });
    meq.addEventListener("input", updateIrrigationAcid);
    syncBasis();
    return {basis, meq, updateBasis};
}

export function renderStockAcidControls({ direct, settings, container: temperatureControls, preparationContainer = temperatureControls, changed, t, textElement, bank = defaultAcidBank, locale = "en", sharedWaterTemperature = false, farmerPreparation = false, farmerIrrigation = false, directLiters }) {
  const drafts=acidDrafts.get(settings)||{preparation:{}};
  acidDrafts.set(settings,drafts);
  function renderIrrigationAcidInput() {
    const w = labelsFor(locale).irrigationFormWords;
    const section = document.createElement("fieldset");
    section.className = "irrigation-acid-inline";
    if(!farmerIrrigation) section.append(textElement("legend", t("stock.irrigationAcid")),textElement("p", w[8], "hint"));
    const sourceFields = addSourceEvidence(section, settings, updateIrrigationAcid, t, textElement);
    const ph = sourceFields.measured_ph;
    const canonical = sourceFields.alkalinity_mg_l_as_caco3;
    ph.parentElement.firstChild.textContent = w[1];
    ph.setAttribute("aria-label", w[1]);
    canonical.parentElement.firstChild.textContent = w[7] + " \u2066(mg/L as CaCO₃)\u2069";
    canonical.setAttribute("aria-label", w[7] + " (mg/L as CaCO₃)");
    const {basis,meq,updateBasis}=renderAlkalinityBasis({canonical,w,drafts,textElement,updateIrrigationAcid,compact:farmerIrrigation});
    const select = document.createElement("select");
    const saved = { ...settings.irrigation_acid, ...drafts.irrigation };
    if (sharedWaterTemperature) {
      const temperature = settings.carrier_temperature?.temperature_c;
      saved.water_temperature_c = Number.isFinite(temperature) ? temperature : "";
      saved.water_temperature_source = "measured";
    }
    populateAcidBank(select, bank, "irrigation", locale, t);
    select.value = saved.chemical || "";
    select.setAttribute("aria-label", t("stock.irrigationAcid"));
    select.dataset.acidChemical = "irrigation";
    const acidLabel=textElement("label",w[0]);acidLabel.append(select);
    if(farmerIrrigation) select.options[0].textContent=labelsFor(locale).optionalWords[1];
    section.prepend(acidLabel);
    const fields = {};
    const form = document.createElement("select");
    for (const value of ["anhydrous", "monohydrate", "solution"]) form.add(new window.Option(stockCitricFormLabel(t, value), value));
    form.value = saved.citric_form || "anhydrous";
    form.dataset.acidEditorKey="citric_form";
    const formLabel = textElement("label", t("stock.citricForm"));
    formLabel.append(form);
    const endpointSection = document.createElement("fieldset");
    endpointSection.append(textElement("legend", t("stock.ureaEndpoint")));
    const endpointWarning = textElement("p", "", "hint");
    endpointWarning.setAttribute("aria-live", "polite");
    const endpointFields = {};
    const provenance = document.createElement("select");
    for (const value of ["approximate", "measured"]) provenance.add(new window.Option(stockAcidTemperatureLabel(t, value), value));
    provenance.value = saved.water_temperature_source || "approximate";
    provenance.dataset.acidEditorKey="water_temperature_source";
    provenance.setAttribute("aria-label", t("stock.acidTemperatureSource"));
    const feedback = textElement("p", "", "hint");
    feedback.hidden=true;
    feedback.setAttribute("aria-live", "polite");
    const presetButton = textElement("button", t("stock.iranAcidPreset"), "btn btn--outline");
    presetButton.type = "button";
    const presetNote = textElement("p", t("stock.iranAcidPresetNote"), "hint");
    function refreshPreset() {
      const available = Object.keys(iranAcidPreset(select.value, form.value)).length > 0;
      presetButton.hidden = !available;
      presetNote.hidden = !available;
    }
    function updateIrrigationAcid() {
      updateBasis();
      const water = Object.fromEntries(Object.entries(sourceFields).map(([key, field]) => [key, field.value]));
      const evidence = readManualWaterInputs(water);
      const existing = settings.carrier_temperature || {};
      settings.carrier_temperature = {
        ...existing,
        chemistry_evidence: { ...existing.chemistry_evidence, ...evidence.values },
      };
      for (const [key, field] of Object.entries(sourceFields)) field.setAttribute("aria-invalid", String(evidence.invalid.includes(key)));
      drafts.irrigation={chemical:select.value,citric_form:form.value,water_temperature_source:provenance.value,
        ...Object.fromEntries(Object.entries(fields).map(([key,field])=>[key,field.value])),
        urea_sulfuric_endpoint:Object.fromEntries(Object.entries(endpointFields).map(([key,field])=>[key.replace(/^endpoint_/,""),field.value]))};
      const parsed = readManualAcidInputs(select.value, { ...Object.fromEntries(Object.entries({ ...fields, ...endpointFields }).map(([key, field]) => [key, field.value])), water_temperature_source: provenance.value, citric_form: form.value }, water);
      formLabel.hidden = select.value !== "C6H8O7";
      refreshPreset();
      endpointSection.hidden = select.value !== 'urea_sulfuric';
      endpointWarning.textContent = parsed.endpointIncomplete ? t("stock.ureaEndpointIncomplete") : "";
      fields.concentration_wt_percent.disabled = select.value === "urea_sulfuric";
      fields.density_g_ml.disabled = select.value === "C6H8O7" && form.value !== "solution";
      provenance.disabled = fields.water_temperature_c.value.trim() === "";
      const missingManual = basis.value !== "auto" && !canonical.value.trim();
      if (parsed.advice && !missingManual) settings.irrigation_acid = parsed.advice;
      else delete settings.irrigation_acid;
      meq.setAttribute("aria-invalid", String(evidence.invalid.includes("alkalinity_mg_l_as_caco3")));
      for (const [key, field] of Object.entries(fields)) field.setAttribute("aria-invalid", String(parsed.invalid.includes(key)||parsed.missing.includes(key)));
      if(missingManual) (basis.value==="meq"?meq:canonical).setAttribute("aria-invalid","true");
      feedback.textContent = stockAcidIncompleteText(t, missingManual || evidence.invalid.length || parsed.invalid.length || parsed.missing.length);
      feedback.hidden=!feedback.textContent;
      changed();
    }
    function addAcidFields(){
    for (const [key, title] of Object.entries({ target_ph: w[2], concentration_wt_percent: w[9], density_g_ml: w[10], water_temperature_c: w[11] })) {
      const field = document.createElement("input");
      field.type = "text";
      field.inputMode = "decimal";
      field.className = "input-field";
      field.dataset.acidField = key;
      field.value = saved[key] ?? "";
      if(farmerIrrigation&&["water_temperature_c","density_g_ml"].includes(key))field.placeholder=labelsFor(locale).compactAcidWords[18];
      if (key === "concentration_wt_percent" && select.value === "C6H8O7" && form.value !== "solution") field.placeholder = "99.5";
      if (key === "density_g_ml" && select.value === "urea_sulfuric") field.placeholder = "1.5";
      const label = textElement("label", title);
      label.append(field);
      fields[key] = field;
      section.append(label);
      field.addEventListener("input", updateIrrigationAcid);
    }
    }
    addAcidFields();
    for (const key of endpointKeys) {
      const label = textElement("label", t("stock.ureaEndpoint." + key));
      const field = document.createElement("input");
      field.type = "text"; field.inputMode = "decimal"; field.className = "input-field";
      field.value = saved.urea_sulfuric_endpoint?.[key] ?? "";
      field.dataset.acidEditorKey="endpoint_"+key;
      if (key === "nitrogen_wt_percent") field.placeholder = "15";
      if (key === "sulfur_wt_percent") field.placeholder = "18";
      endpointFields["endpoint_" + key] = field;
      field.addEventListener("input", updateIrrigationAcid);
      label.append(field); endpointSection.append(label);
    }
    endpointSection.append(endpointWarning);
    section.append(formLabel, endpointSection, presetButton, presetNote);
    presetButton.addEventListener("click", () => {
      for (const [key, value] of Object.entries(iranAcidPreset(select.value, form.value))) {
        const input = fields[key] || endpointFields[key];
        input.value = value;
      }
      updateIrrigationAcid();
    });
    refreshPreset();
    formLabel.hidden = select.value !== "C6H8O7";
    endpointSection.hidden = select.value !== 'urea_sulfuric';
    fields.concentration_wt_percent.disabled = select.value === "urea_sulfuric";
    fields.density_g_ml.disabled = select.value === "C6H8O7" && form.value !== "solution";
    form.addEventListener("change", () => {
      clearProductAssay(fields);
      updateIrrigationAcid();
    });
    select.addEventListener("change", () => {
      clearProductAssay(fields);
      if (select.value === "C6H8O7" && form.value !== "solution") fields.concentration_wt_percent.placeholder = "99.5";
      if (select.value === "urea_sulfuric") {
        endpointFields.endpoint_nitrogen_wt_percent.placeholder = "15";
        endpointFields.endpoint_sulfur_wt_percent.placeholder = "18";
        fields.density_g_ml.placeholder = "1.5";
      }
      updateIrrigationAcid();
    });
    provenance.disabled = fields.water_temperature_c.value.trim() === "";
    provenance.addEventListener("change", updateIrrigationAcid);
    const sourceLabel = textElement("label", w[12]);
    sourceLabel.append(provenance);
    section.append(sourceLabel,feedback,textElement("p",farmerIrrigation?w[8]:t("stock.acidEvidence"),"hint"));
    for (const pair of [[ph.parentElement, fields.target_ph.parentElement],[fields.concentration_wt_percent.parentElement, fields.density_g_ml.parentElement],[fields.water_temperature_c.parentElement,sourceLabel]]) {
      const group = document.createElement("div");
      group.className = "acid-inline-pair";
      pair[0].before(group);
      group.append(...pair);
    }
    if (sharedWaterTemperature) {
      const pair=sourceLabel.parentElement;
      pair.hidden=true;
      pair.after(textElement("p",labelsFor(locale).sharedWaterTemperatureLabels,"hint"));
    }
    if(farmerIrrigation){
      // Preserve the fixed application layout, isolate each label and numeric field.
      for(const label of section.querySelectorAll("label"))label.dir="auto";
      for(const input of section.querySelectorAll("input"))input.dir="ltr";
      if(locale==="fa")for(const control of section.querySelectorAll("select"))control.dir="rtl";
    }
    temperatureControls.prepend(section);
  }

  function renderAcidAdviceInputs(direct) {
    const words=labelsFor(locale).optionalWords;
    if(farmerPreparation){preparationContainer.classList.add("farmer-preparation-acid");preparationContainer.append(textElement("p",words[0],"hint"));}
    else preparationContainer.classList.remove("farmer-preparation-acid");
    for (const id of direct ? ["direct"] : Object.keys(settings.tanks)) {
      const section = document.createElement("fieldset");
      section.dataset.preparationAcidScope = id;
      const [directLabel, tankLabel] = labelsFor(locale).scopeLabels;
      const limit=direct?directLiters:settings.tanks?.[id]?.liters;
      section.append(textElement("legend", (direct ? directLabel : tankLabel + " " + id)+(Number.isFinite(limit)?" · "+limit+" L":"")));

      const chemical = document.createElement("select");
      populateAcidBank(chemical, bank, "preparation", locale, t);
      if(farmerPreparation) chemical.options[0].textContent=words[1];
      let syncCompact=()=>{};
      const inputs=document.createElement("div");
      const saved = {...settings.water_acid_advice?.[id],...drafts.preparation[id]};
      chemical.value = saved?.chemical || "";
      chemical.setAttribute("aria-label", id + " · " + t("stock.waterAcidAdvice"));
      if(farmerPreparation){
        const state=direct?(settings.final_temperature??={}):settings.tanks[id];
        const measured=textElement("label",labelsFor(locale).irrigationFormWords[1]);
        const ph=document.createElement("input");ph.type="text";ph.inputMode="decimal";ph.className="input-field";
        ph.value=state.chemistry_evidence?.measured_ph??"";
        ph.dataset.preparationMeasuredPh=id;
        ph.addEventListener("input",()=>{
          const parsed=readManualWaterInputs({measured_ph:ph.value});
          ph.setAttribute("aria-invalid",String(parsed.invalid.length>0));
          state.chemistry_evidence={...state.chemistry_evidence,measured_ph:parsed.invalid.length?String(ph.value):numericDraft(ph.value)};
          changed();
        });
        measured.append(ph);section.append(measured);
      }
      if(farmerPreparation){const label=textElement("label",labelsFor(locale).irrigationFormWords[0]);label.append(chemical);section.prepend(label);section.append(inputs);chemical.dataset.preparationAcidChemical=id;}
      else section.append(chemical,inputs);
      const fields = {};
      const feedback = textElement("p", "", "hint");
      feedback.hidden=true;
      feedback.setAttribute("aria-live", "polite");
      function updateAdvice() {
        settings.water_acid_advice ||= {};
        const raw = Object.fromEntries(Object.entries(fields).map(([key, field]) => [key, field.value]));
        drafts.preparation[id]={chemical:chemical.value,...raw};
        const parsed = readPreparationAcidInputs(chemical.value, raw);
        const exceeds=Boolean(parsed.advice&&Number.isFinite(limit)&&parsed.advice.water_liters>limit);
        if (parsed.advice&&!exceeds) settings.water_acid_advice[id] = parsed.advice;
        else delete settings.water_acid_advice[id];
        for (const [key, field] of Object.entries(fields)) field.setAttribute("aria-invalid", String(parsed.invalid.includes(key)||parsed.missing.includes(key)||(key==="water_liters"&&exceeds)));
        feedback.textContent = exceeds ? t("stock.acidReason.preparation_water_exceeds_volume")+" ("+raw.water_liters+" > "+limit+" L)" : stockAcidIncompleteText(t, parsed.invalid.length || parsed.missing.length);
        feedback.hidden=!feedback.textContent;
        if(farmerPreparation) inputs.hidden=!chemical.value;
        syncCompact();
        changed();
      }
      chemical.addEventListener("change", () => {
        clearProductAssay(fields);
        updateAdvice();
      });
      for (const [key, title] of Object.entries({
        water_liters: "stock.acidPreparationWater", alkalinity_meq_l: "stock.acidPreparationAlkalinity",
        residual_meq_l: "stock.acidResidualAlkalinity", concentration_wt_percent: "stock.acidConcentration", density_g_ml: "stock.acidPreparationDensity",
      })) {
        const label = textElement("label", t(title));
        const field = document.createElement("input");
        field.type = "text";
        field.inputMode = "decimal";
        field.className = "input-field";
        field.dataset.preparationAcidField = key;
        field.value = saved?.[key] ?? "";
        fields[key] = field;
        field.addEventListener("input", updateAdvice);
        label.append(field);
        inputs.append(label);
      }
      inputs.append(feedback);
      if(chemical.value&&Number.isFinite(limit)&&Number(saved.water_liters)>limit){
        fields.water_liters.setAttribute("aria-invalid","true");
        feedback.textContent=t("stock.acidReason.preparation_water_exceeds_volume")+" ("+saved.water_liters+" > "+limit+" L)";feedback.hidden=false;
      }
      if(farmerPreparation) inputs.hidden=!chemical.value;
      if(farmerPreparation){
        inputs.className="farmer-preparation-acid-fields";
        for(const label of section.querySelectorAll("label"))label.dir="auto";
        for(const input of section.querySelectorAll("input"))input.dir="ltr";
        if(locale==="fa")chemical.dir="rtl";
        // Chemical and assay fields are directly editable without a nested dialog.
      }else syncCompact=installCompactAcidFields(section,{locale,rules:preparationFields,preparation:true});
      preparationContainer.append(section);
    }
  }

  renderIrrigationAcidInput();
  renderAcidAdviceInputs(direct);
}


// C16.1 presentation only: the existing stock API verifies the receipt.
export function createAcidReceiptView({ api, t, textElement, getRecipe, getPlan, isCurrent, requests, getChemistryEnabled }) {
  let confirmedAcidReceipt = null;
  function render(preparation, parent) {
    const receipt = preparation.delivery?.acid_receipt;
    if (confirmedAcidReceipt !== receipt?.fingerprint) confirmedAcidReceipt = null;
    if (!receipt || !isCurrent()) return;
    const fieldset = document.createElement("fieldset");
    fieldset.id = "stockAcidReceipt";
    fieldset.append(textElement("legend", "C16.1 · " + t("stock.irrigationAcid")));
    const show = (label, value, key) => {
      const row = textElement("label", label + " ");
      const field = document.createElement("input");
      field.type = "text";
      field.readOnly = true;
      if (key) field.dataset.acidReceiptField = key;
      field.className = "input-field";
      field.value = value == null ? "—" : String(value);
      row.append(field);
      fieldset.append(row);
    };
    show("pH", receipt.target_ph);
    show(receipt.product?.chemical || t("stock.irrigationAcid"), receipt.product_name);
    show(t("stock.acidConcentration"), receipt.product?.concentration_wt_percent);
    show(t("stock.acidDensityOptional"), receipt.product?.density_g_ml);
    show(t("stock.carrierVolume") + " (L)", receipt.carrier_liters);
    show(t("stock.finalVolume") + " (L)", receipt.final_liters);
    show(preparationText(t, "Upstream dose (L)"), receipt.upstream_dose_liters, "upstream_dose_liters");
    show(preparationText(t, "Independent dose (L)"), receipt.independent_dose_liters, "independent_dose_liters");
    show(preparationText(t, "Water basis"), receipt.alkalinity_basis);
    show(t("stock.waterAlkalinity"), receipt.water_evidence?.alkalinity_mg_l_as_caco3);
    show(preparationText(t, "Source HCO3 (mg/L)"), receipt.source_water?.mg_per_l?.HCO3);
    show(preparationText(t, "Source CO3 (mg/L)"), receipt.source_water?.mg_per_l?.CO3);
    show(preparationText(t, "RO HCO3 (mg/L)"), receipt.source_water?.ro_mg_per_l?.HCO3);
    show(preparationText(t, "RO CO3 (mg/L)"), receipt.source_water?.ro_mg_per_l?.CO3);
    show(preparationText(t, "Route"), receipt.route, "route");
    show(preparationText(t, "Fingerprint of preparation"), receipt.preparation_fingerprint);
    show(preparationText(t, "Product fingerprint"), receipt.product_fingerprint);
    for (const [scope, treatment] of Object.entries(receipt.stock_treatments)) {
      show(scope + " · " + treatment.chemical + " " + preparationText(t, "stock preparation (mL)"), treatment.estimated_product_ml);
      show(scope + " · " + treatment.chemical + " " + preparationText(t, "delivered (mL)"), treatment.delivered_product_ml);
    }
    show(preparationText(t, "Fingerprint"), receipt.fingerprint, "fingerprint");
    const reasonLabel = reason => reason === "preparation_not_ready"
      ? t("nutrition.preparation.warning.preparation_not_ready") : preparationText(t, reason, {}, { optional: true });
    const state = textElement("p", diagnosticLabel(t, "status", receipt.status)
      + (receipt.reasons.length ? " · " + receipt.reasons.map(reasonLabel).join(", ") : ""));
    state.setAttribute("role", "status");
    const confirm = textElement("button", preparationText(t, "Confirm prepared acid receipt"), "btn btn--outline");
    confirm.type = "button";
    confirm.id = "stockConfirmAcidReceipt";
    confirm.disabled = receipt.status !== "received" || confirmedAcidReceipt === receipt.fingerprint;
    confirm.addEventListener("click", async () => {
      if (!isCurrent() || getPlan() !== preparation || confirm.disabled) return;
      const version = requests.reserve();
      confirm.disabled = true;
      try {
        const response = await api.planStocks(buildStockPlanPayload(getRecipe(), preparation.settings, getChemistryEnabled(), {
          acid_receipt_fingerprint: receipt.fingerprint,
        }), t("stock.failed"));
        if (!requests.isCurrent(version) || !isCurrent() || getPlan() !== preparation) return;
        if (response.delivery?.confirmed_acid_receipt_fingerprint !== receipt.fingerprint) throw new Error(t("stock.failed"));
        confirmedAcidReceipt = receipt.fingerprint;
        state.textContent = preparationText(t, "Confirmed · {fingerprint}", { fingerprint: receipt.fingerprint });
      } catch (error) {
        if (requests.isCurrent(version) && isCurrent() && getPlan() === preparation) {
          confirmedAcidReceipt = null;
          state.textContent = preparationError(t, error);
          confirm.disabled = false;
        }
      }
    });
    if (confirmedAcidReceipt === receipt.fingerprint) state.textContent = preparationText(t, "Confirmed · {fingerprint}", { fingerprint: receipt.fingerprint });
    fieldset.append(state, confirm, textElement("p", t("stock.acidSafety"), "hint"));
    parent.append(fieldset);
  }
  return { render, confirmed: () => confirmedAcidReceipt, clear: () => { confirmedAcidReceipt = null; } };
}


export function appendAcidTransfer({ preparation, parent, api, t, textElement, notifications, onApplyAcidDoses, isCurrent }) {
  const treatments = Object.values(preparation.delivery?.manual_ph || {}).map((reading) => reading.water_treatment);
  treatments.push(preparation.delivery?.irrigation_acid);
  const amount = row => row.delivered_recipe_amount ?? row.delivered_product_ml;
  const rows = confirmedAcidRows(treatments);
  if (rows === null || !preparation.exportable) return;
  const button = textElement("button", t("stock.confirmAcidDoses"), "btn btn--outline");
  button.type = "button";
  button.id = "stockConfirmManualAcidDoses";
  button.addEventListener("click", async () => {
    if (!isCurrent() || button.disabled) return;
    button.disabled = true;
    try {
      const result = rows.length
        ? await api.registerAcidProducts({ products: rows.map((row) => row.product_declaration) }, t("errors.saveFailed"))
        : { names: [] };
      if (!isCurrent()) return;
      if (!Array.isArray(result.names) || result.names.length !== rows.length) throw new Error(t("stock.failed"));
      const doses = {};
      result.names.forEach((name, index) => { doses[name] = (doses[name] || 0) + amount(rows[index]); });
      await onApplyAcidDoses(doses, isCurrent, preparation.settings);
    } catch (error) {
      notifications.reportError(error, t("errors.saveFailed"));
    } finally {
      button.disabled = false;
    }
  });
  parent.append(button);
}
