import { materialQualityLabel, createNutritionDiagnosticTranslator } from "../nutrition/material_v1.js"; import { stockChemistryAllocationLabel, stockSeverityLabel, stockModeLabel, stockPreparedProtectionText } from "../../i18n/industrial/industrial_labels_v1.js";
import { industrialError } from "./industrial_display.js";
import { buildStockPlanPayload, preparationSourceV1 } from "./preparation_request_v1.js";
import { downloadFarmerText } from "../farmer_report.js";
import { renderTankPreparationVisual } from "./industrial_visuals.js";
import { appendAcidTransfer, createAcidReceiptView, renderStockAcidControls, preparationAcidDraftValid } from "./stock_acid_view.js";
import { qs, qsa, createTextElement } from "../dom.js";
import { renderLiquidControls } from "./stock_liquid_view.js";
import { renderManualAssignments, renderTankSettingsFields } from "./stock_manual_setup_view.js";
import { numericDraft, formatDisplayList, formatDisplayPrecision, roundDisplaySignificant } from "../formatting.js";
import { createLatestRequestGate } from "../../request_gate.js";
import { renderManualECObservations } from "./stock_inventory_view.js";
import { createIndustrialStockWorkspace } from "./industrial_stock_workspace.js";
import { instructionKeys, readingSources, findingText, stockAmount, stockVolumeValue, volume, batchDose, stockPreparationRows, separateItems, stockSolubilityDetails, preparationSummaryLines, buildStockClipboardText } from "./stock_report_model.js";
import { renderExplicitChemistryPoints } from "./stock_explicit_chemistry_view.js";
import { explicitChemistryPointsValid, stockNumericDraftValid, temperatureFields } from "./stock_chemistry_model.js";
import { stockChemistryLines } from "./stock_chemistry_report.js";

export { stockChemistryLines } from "./stock_chemistry_report.js";
export { stockSolubilityDetails, preparationSummaryLines, buildStockClipboardText } from "./stock_report_model.js";

const tankIds = "ABCDEFGHIJKL".split("");
function defaultStockSettings() {
  return { schema_version: 2, temperature_policy: "research_range", tanks: { A: { liters: 1, factor: 100 }, B: { liters: 1, factor: 100 } }, assignments: {}, material_fingerprints: {} };
}

const textElement = (tag, text, className = "") => createTextElement(tag, text, className);

function injectionInput(labelText, id, onInput, initial = null) {
  const label = textElement("label", labelText + " ");
  const input = document.createElement("input");
  input.type = "text";
  input.inputMode = "decimal";
  input.className = "input-field";
  input.id = id;
  input.value = initial ?? "";
  input.addEventListener("input", () => onInput(numericDraft(input.value)));
  label.append(input);
  return label;
}

export function createStocksController({ api, i18n, units, notifications, getRecipe, getWater, getTargets = () => null, onApplyAcidDoses, onReviewAcidReport, onDisplayResult, onSettingsChange, onClose, onNavigate }) {
  const t = createNutritionDiagnosticTranslator(i18n);
  let acidBank;
  const requests = createLatestRequestGate();
  const panel = qs("#stockSolutionPanel");
  const calculatorMode = qs("#calculatorMode");
  const status = qs("#stockStatus");
  const volumeInput = qs("#stockVolume");
  const factorInput = qs("#stockFactor");
  const independentInput = qs("#stockIndependent");
  const copyButton = qs("#copyStocks");
  const printButton = qs("#printStocks");
  const updateButton = qs("#updateStocks");
  const suggestButton = qs("#suggestStocks");
  const addCButton = qs("#addStockC");
  const modeControl = document.createElement("select");
  const countControl = document.createElement("select");
  modeControl.id = "stockDeliveryMode";
  countControl.id = "stockTankCount";
  const flowControl = document.createElement("input");
  const modeLabel = document.createElement("label");
  const countLabel = document.createElement("label");
  const flowLabel = document.createElement("label");
  const deliveryControls = document.createElement("div");
  const industrialFlowControls = document.createElement("div");
  const temperatureControls = document.createElement("div");
  const acidControls = document.createElement("div");
  const preparationAcidControls = document.createElement("div");
  const temperatureEvidenceControls = document.createElement("div");
  for (const controls of [deliveryControls, industrialFlowControls, temperatureControls, acidControls, preparationAcidControls, temperatureEvidenceControls]) controls.className = "stock-form-section";
  let settings = defaultStockSettings();
  let plan = null;
  let current = false;
  let reviewedSource = null;
  function sourceMatches(expected) {
    if (!expected) return false;
    try { return preparationSourceV1(getRecipe(), getTargets()) === expected; }
    catch { return false; }
  }
  function ensureCurrent() {
    if (current && !sourceMatches(reviewedSource)) invalidate();
    return current;
  }
  let hasSettings = false;
  let freshStockSetup = true;
  let manualPreparation = null;
  let farmerLiquidView = null;
  let opened = false;
  let active = false;
  let batchRefreshPending = false;
  let chemistryEnabled = true;
  const chemistryToggle = document.createElement("input");
  chemistryToggle.type = "checkbox";
  chemistryToggle.id = "stockChemistryEnabled";
  chemistryToggle.checked = true;
  const chemistryToggleLabel = document.createElement("label");
  const previewPanel = document.createElement("section");
  previewPanel.id = "stockSeparationPreview";
  const acidReceiptView = createAcidReceiptView({ api, t, textElement, getRecipe, getPlan: () => plan, isCurrent: ensureCurrent, requests, getChemistryEnabled: () => chemistryEnabled });
  const industrial = createIndustrialStockWorkspace({ api, t, i18n, notifications, panel, onNavigate, getPlan: () => plan, isCurrent: ensureCurrent, getRecipe, getSettings: () => settings, getChemistryEnabled: () => chemistryEnabled, getConfirmedAcidReceipt: acidReceiptView.confirmed, onReviewAcidReport, textElement, injectionInput });

  function displayResult() {
    onDisplayResult(opened && active && current && plan?.complete ? plan.final_solution : null);
  }

  function invalidate() {
    document.getElementById("stockPrintableSheet")?.remove();
    requests.invalidate();
    current = false;
    reviewedSource = null;
    industrial.invalidateDraft();
    previewPanel.replaceChildren();
    industrial.updatePlan(null);
    acidReceiptView.clear();
    printButton.disabled = copyButton.disabled = true;
    qs("#stockOutput").hidden = true;
    qsa("#stockIngredients tbody tr td:last-child").forEach((cell) => { cell.textContent = "—"; });
    if (opened) status.textContent = t("stock.stale");
    displayResult();
  }

  function validDraft() {
    return stockNumericDraftValid(settings) && explicitChemistryPointsValid(settings.chemistry_points) && preparationAcidDraftValid(settings);
  }

  function changed() {
    freshStockSetup = false;
    hasSettings = true;
    invalidate();
    onSettingsChange({ valid: validDraft() });
  }

  function allocationControl(labelText, evidence, update) {
    const label = textElement("label", `${labelText} · ${t("stock.chemistryAllocation")}`);
    const select = document.createElement("select");
    select.className = "input-field";
    for (const [value, key] of [["screen", "screen"], ["selected", "selected"], ["all_supported", "all"]]) {
      const option = textElement("option", stockChemistryAllocationLabel(t, key));
      option.value = value;
      select.append(option);
    }
    select.value = evidence?.allocate_solids ? evidence.phase_scope || "selected" : "screen";
    select.addEventListener("change", () => {
      update({ allocate_solids: select.value !== "screen", phase_scope: select.value === "all_supported" ? "all_supported" : "selected" });
      changed();
    });
    label.append(select);
    return label;
  }


  function changeAssignment(name, assignment) {
    if (settings.fractions) delete settings.fractions[name];
    settings.assignments[name] = assignment || null;
    changed();
    if (Object.values(settings.tanks).some(tank => tank.prepared)) renderSettings();
  }
  function renderSettings() {
    const first = Object.values(settings.tanks)[0] || { liters: 1, factor: 100 };
    const direct = settings.mode === "direct";
    qs("#stockDetails").hidden = direct;
    volumeInput.closest(".stock-controls").hidden = Boolean(manualPreparation) && direct;
    for (const section of [deliveryControls, industrialFlowControls]) {
      for (const caption of section.querySelectorAll("[data-stock-delivery-label]")) caption.textContent=t(caption.dataset.stockDeliveryLabel);
    }
    for (const option of modeControl.options) {
      option.textContent=stockModeLabel(t, option.value);
      option.hidden = Boolean(manualPreparation && option.value === "legacy" && settings.mode);
    }
    modeControl.value = settings.mode || "legacy";
    // Keep a restored two-tank multi layout intact, but do not offer it for new choices.
    const tankCount = Object.keys(settings.tanks).length;
    const legacyTwo = countControl.querySelector('option[value="2"]');
    legacyTwo.hidden = !(settings.mode === "multi" && tankCount === 2);
    legacyTwo.disabled = true;
    countControl.value = String(Math.max(2, tankCount));
    countLabel.hidden = settings.mode !== "multi";
    flowControl.value = settings.final_flow_l_per_h ?? "";
    flowLabel.hidden = false;
    const variableTemperature = settings.temperature_policy === "research_range";
    const liquidTemperatureFields = variableTemperature ? temperatureFields : temperatureFields.filter(([key]) => key === "temperature_c");
    renderLiquidControls({ variableTemperature, liquidTemperatureFields, farmerInline: farmerLiquidView === "water" || farmerLiquidView === "temperature", inletOnly: farmerLiquidView === "water", i18n, t, textElement, settings, changed, renderSettings, chemistryToggle, chemistryEnabled, chemistryToggleLabel, temperatureControls, temperatureEvidenceControls, allocationControl });
    suggestButton.disabled = direct;
    volumeInput.value = stockVolumeValue(first.liters, units);
    factorInput.value = first.factor;
    const hasPrepared = Object.values(settings.tanks).some(tank => Boolean(tank.prepared));
    if (hasPrepared) independentInput.checked = true;
    volumeInput.disabled = direct || independentInput.checked;
    factorInput.disabled = direct || independentInput.checked;
    independentInput.disabled = direct || hasPrepared;
    qsa(".stock-volume-unit").forEach((element) => { element.textContent = units.getVolumeUnitDefinition().symbol; });
    addCButton.textContent = t(settings.tanks.C ? "stock.removeC" : "stock.addC");
    addCButton.hidden = Boolean(settings.mode);
    addCButton.disabled = Boolean(settings.tanks.C) && Object.keys(settings.tanks).length === 1;
    const tankControls = qs("#stockTankSettings");
    tankControls.replaceChildren();
    tankControls.hidden = direct || (!manualPreparation && !variableTemperature && !independentInput.checked && !settings.mode);
    acidControls.replaceChildren();
    preparationAcidControls.replaceChildren();
    renderStockAcidControls({ direct, settings, container: acidControls, preparationContainer: preparationAcidControls, changed, t, textElement, bank: acidBank, locale: i18n.getLocale(), sharedWaterTemperature: farmerLiquidView === "acid", farmerPreparation: farmerLiquidView === "prepAcid" });
    renderExplicitChemistryPoints({ parent: temperatureEvidenceControls, settings, t, changed, rerender: renderSettings });
    renderTankSettingsFields({ settings, tankControls, liquidTemperatureFields, manualPreparation, i18n, textElement, independentInput, t, units, stockVolumeValue, changed, plan, injectionInput, renderSettings, allocationControl });
    renderManualAssignments({ manualPreparation, settings, i18n, textElement });
  }

  function renderIngredients() {
    const body = qs("#stockIngredients tbody");
    body.replaceChildren();
    // Assignment inputs belong to the current recipe, not to an in-flight plan.
    // Mode/assignment edits invalidate the plan request; keep the actual recipe
    // editable even when that request is discarded. Amounts remain unavailable
    // until a fresh plan succeeds.
    const ingredients = current ? plan?.ingredients || [] :
      [...new Map((getRecipe()?.fertilizers || []).filter(item => item.grams > 0)
        .map(item => [item.name, item])).values()];
    for (const item of ingredients) {
      const row = document.createElement("tr");
      const choice = document.createElement("select");
      choice.setAttribute("aria-label", `${t("stock.assignment")}: ${item.name}`);
      choice.dataset.material = item.name;
      choice.disabled = settings.mode === "direct";
      for (const [value, label] of [["", t("stock.choose")], ...Object.keys(settings.tanks).map((id) => [id, id]), ["separate", t("stock.separate")]]) {
        const option = textElement("option", label);
        option.value = value;
        choice.append(option);
      }
      const split = settings.fractions?.[item.name];
      if (split) {
        const option = textElement("option", Object.keys(split).join(" + "));
        option.value = "split";
        option.disabled = true;
        choice.append(option);
      }
      choice.value = settings.mode === "direct" ? "separate" : split ? "split" : settings.assignments[item.name] || "";
      choice.addEventListener("change", () => {
        changeAssignment(item.name, choice.value);
      });
      const cell = document.createElement("td");
      cell.append(choice);
      row.append(textElement("td", item.name), cell, textElement("td", !current ? "—" : item.parts ? item.parts.map(part => part.assignment + " " + stockAmount(part, part.stock_amount, units)).join(" + ") : item.stock_amount === null ? "—" : stockAmount(item, item.stock_amount, units)));
      body.append(row);
    }
  }

  function renderChemistrySummary() {
    const linked = plan.precipitation_chemistry?.recipe_linked;
    const summary = qs("#stockChemistrySummary");
    summary.replaceChildren();
    summary.hidden = !linked;
    if (linked) {
      summary.append(textElement("h3", t("stock.chemistryTitle")));
      for (const [label, report] of [[t("stock.carrierTemperature"), linked.carrier], [t("stock.finalTemperature"), linked.fully_mixed_final]]) {
        summary.append(textElement("h4", label));
        stockChemistryLines(report, t).forEach((line) => summary.append(textElement("p", line, "hint")));
      }
      summary.append(textElement("p", t("stock.chemistryLocal"), "hint"));
      for (const [name, report] of Object.entries(plan.precipitation_chemistry?.points || {})) {
        summary.append(textElement("h4", `${t("stock.explicitPoint")}: ${name}`));
        stockChemistryLines(report, t).forEach((line) => summary.append(textElement("p", line, "hint")));
      }
    }
  }

  function renderPlan({ preserveInjectionDraft = false } = {}) {
    if (!plan) return;
    qs("#stockContext").textContent = t("stock.context", { volume: volume(plan.liters, units, { compact: true }) });
    renderIngredients();
    const cards = qs("#stockTankCards");
    cards.replaceChildren();
    for (const tank of plan.tanks) {
      const card = textElement("section", "", "table-card stock-tank");
      card.append(textElement("h3", t("stock.tankTitle", { tank: tank.id, volume: volume(tank.liters, units, { compact: true }), factor: tank.factor })));
      if (tank.preparation_water_density_kg_per_l != null) {
        card.append(textElement("p", `${t("stock.preparationWaterDensity")}: ${roundDisplaySignificant(tank.preparation_water_density_kg_per_l, 6)} kg/L`));
      }
      const list = document.createElement("ul");
      tank.ingredients.forEach((item) => {
        const screen = item.solubility;
        const row = textElement("li", `${item.name}: ${stockAmount(item, item.stock_amount, units)}`);
        if (item.material_quality) row.append(textElement("p", materialQualityLabel(t, item.material_quality.status), "hint"));
        const details = stockSolubilityDetails(screen, t);
        if (details.length) {
          const report = document.createElement("ul");
          details.forEach(([label, value]) => report.append(textElement("li", `${label}: ${value}`)));
          row.append(report);
        }
        list.append(row);
      });
      if (tank.required_injection_flow_l_per_h != null) {
        card.append(textElement("p", `${t("stock.injectorFlow")}: ${formatDisplayPrecision(tank.required_injection_flow_l_per_h, 6)}`));
      }
      card.append(list, textElement("p", t("stock.dose", { dose: roundDisplaySignificant(tank.dose_ml_per_l, 6) })), textElement("p", t("stock.capacity", { volume: volume(tank.capacity_liters, units, { compact: true }) }), "hint"));
      stockPreparationRows(tank, t).forEach(([label, value]) => card.append(textElement("p", `${label}: ${value}`)));
      renderTankPreparationVisual(card, tank, t);
      const chemistry = plan.precipitation_chemistry?.recipe_linked?.tanks?.[tank.id];
      if (chemistry) {
        card.append(textElement("h4", t("stock.chemistryTitle")));
        stockChemistryLines(chemistry, t).forEach((line) => card.append(textElement("p", line, "hint")));
      }
      cards.append(card);
    }
    renderChemistrySummary();
    const timing = plan.delivery?.duration_h != null ? ` · ${t("stock.duration")}: ${formatDisplayPrecision(plan.delivery.duration_h, 6)} h` : "";
    qs("#stockBatchDose").textContent = plan.complete
      ? t("stock.batchDose", { dose: batchDose(plan, t), volume: volume(plan.liters, units, { compact: true }) }) + timing
      : t("stock.incomplete");
    qs("#stockPreparationSummary").replaceChildren(...preparationSummaryLines(plan, t).map((line) => textElement("p", line)));
    const preparationForTransfer = plan;
    renderManualECObservations({ plan, parent: qs("#stockPreparationSummary"), t, textElement, onApply: (measurements) => {
      if (!ensureCurrent() || plan !== preparationForTransfer) return;
      if (measurements) settings.manual_ec_measurements = measurements;
      else delete settings.manual_ec_measurements;
      changed();
      update();
    } });
    appendAcidTransfer({ preparation: plan, parent: qs("#stockPreparationSummary"), api, t, textElement, notifications,
      onApplyAcidDoses, isCurrent: () => ensureCurrent() && plan === preparationForTransfer });
    acidReceiptView.render(plan, qs("#stockPreparationSummary"));
    qs("#stockSeparate").replaceChildren(...separateItems(plan).map((item) =>
      textElement("li", `${t("stock.separate")}: ${item.name} — ${stockAmount(item, item.separate_delivery_ml ?? item.recipe_amount, units)}`)
    ));
    const instructions = plan.mode === "direct" ? [] : [...instructionKeys, "stock.mixedNotVerified"];
    if (plan.delivery?.temperature_policy === "fixed_25") instructions.unshift("stock.prepareAt25");
    qs("#stockInstructions").replaceChildren(...instructions.map((key) => textElement("li", t(key))));
    qs("#stockFindings").replaceChildren(...plan.findings.map((item) => {
      const element = textElement("li", `${stockSeverityLabel(t, item.severity)}: ${findingText(item, t)}`);
      element.dataset.severity = item.severity;
      if (item.code === "material_changed") {
        const reassess = textElement("button", t("stock.reassessed"), "btn btn--outline");
        reassess.type = "button";
        reassess.addEventListener("click", () => {
          settings.material_fingerprints[item.materials[0]] = item.fingerprint;
          changed();
          update();
        });
        element.append(" ", reassess);
      }
      return element;
    }));
    qs("#stockFindings").hidden = !plan.findings.length;
    qs("#stockChecksTitle").hidden = !plan.findings.length;
    qs("#stockOutput").hidden = !current;
    printButton.disabled = copyButton.disabled = !current || !plan.exportable;
    status.textContent = t(!current ? "stock.stale" : !plan.complete ? "stock.incomplete" : !plan.exportable ? "stock.exportBlocked" : plan.findings.length ? "stock.review" : "stock.calculated");
    previewPanel.replaceChildren();
    if (current && plan.complete) {
      for (const [code, kind, label, id] of [
        ["pair_risk", "separation", "stock.previewSeparation", "previewStockSeparation"],
        ["solubility_exceeds_screen", "dilution", "stock.previewDilution", "previewStockDilution"],
      ]) {
        if (!plan.findings.some((item) => item.code === code)) continue;
        const button = textElement("button", t(label), "btn btn--outline");
        button.type = "button";
        button.id = id;
        button.addEventListener("click", () => previewMitigation(kind, label));
        previewPanel.append(button);
      }
    }
    industrial.renderDraft(preserveInjectionDraft);
    industrial.updatePlan(current ? plan : null);
    displayResult();
  }

  async function previewMitigation(kind, label) {
    if (!ensureCurrent() || !plan) return;
    const original = plan;
    const version = requests.reserve();
    previewPanel.replaceChildren(textElement("p", t("status.loadingData")));
    try {
      const reviewed = await api.planStocks(buildStockPlanPayload(getRecipe(), settings, chemistryEnabled, {
        [`preview_${kind}`]: true,
      }), t("stock.failed"));
      if (!requests.isCurrent(version) || plan !== original || !ensureCurrent()) return;
      const preview = reviewed[`${kind}_preview`];
      const candidate = preview?.candidate;
      previewPanel.replaceChildren(textElement("h4", t(label)));
      if (preview?.status !== "ready") {
        previewPanel.append(textElement("p", t("stock.previewUnavailable")));
        if (preview?.reason) previewPanel.append(textElement("p", preview.reason));
      }
      if (candidate) {
        if (kind === "dilution") {
          previewPanel.append(textElement("p", t("stock.previewDilutionEvidence")));
          previewPanel.append(textElement("p", `${t("stock.previewSolubilityCount")}: ${preview.solubility_findings_before} → ${preview.solubility_findings_after}`));
        } else {
          previewPanel.append(textElement("p", `${t("stock.previewPairCount")}: ${preview.pair_findings_before} → ${preview.pair_findings_after}`));
        }
        for (const [label, value] of [[t("stock.previewBefore"), original], [t("stock.previewAfter"), candidate]]) {
          previewPanel.append(textElement("h4", label));
          for (const tank of value.tanks) {
            previewPanel.append(textElement("p", `${tank.id}: ${tank.liters} L · ${tank.factor}× · ${tank.dose_ml} mL · ${tank.required_injection_flow_l_per_h ?? "—"} L/h`));
            for (const item of tank.ingredients) {
              previewPanel.append(textElement("p", `${item.name}: ${stockAmount(item, item.stock_amount, units)} · ${item.stock_amount_per_l} ${item.unit}/L`));
            }
          }
          previewPanel.append(textElement("p", `${t("stock.previewCarrier")}: ${value.delivery.carrier_water_liters} L`));
          previewPanel.append(textElement("p", `${t("stock.previewNominal")}: ${Object.entries(value.final_solution?.elements_mg_per_l || {}).map(([name, amount]) => `${name} ${roundDisplaySignificant(amount, 6)}`).join(" · ")} mg/L`));
          for (const finding of value.findings) previewPanel.append(textElement("p", findingText(finding, t), "hint"));
        }
        const apply = textElement("button", t("stock.previewApply"), "btn btn--outline");
        apply.type = "button";
        apply.id = "applyStockSeparation";
        apply.disabled = preview.status !== "ready";
        apply.addEventListener("click", () => {
          if (!requests.isCurrent(version) || plan !== original || !ensureCurrent()) return;
          plan = candidate;
          settings = candidate.settings;
          hasSettings = true;
          renderSettings();
          renderPlan();
          onSettingsChange();
        });
        previewPanel.append(apply);
      }
      const reject = textElement("button", t("stock.previewReject"), "btn btn--outline");
      reject.type = "button";
      reject.id = "rejectStockSeparation";
      reject.addEventListener("click", () => { requests.invalidate(); renderPlan(); });
      previewPanel.append(reject);
    } catch (error) {
      if (requests.isCurrent(version)) {
        renderPlan();
        status.textContent = industrialError(t, error);
      }
    }
  }

  async function update(suggestAssignments = false, reviewOnly = false) {
    if (updateButton.disabled) return;
    const recipe = getRecipe();
    if (!recipe || (settings.mode !== "direct" && !recipe.fertilizers.some((item) => item.grams > 0))) {
      status.textContent = t("stock.recalculate");
      return;
    }
    if (settings.mode !== "direct" && Object.values(settings.tanks).some((tank) => !Number.isFinite(tank.liters) || tank.liters <= 0 || !Number.isFinite(tank.factor) || tank.factor <= 1)) {
      status.textContent = t("stock.invalidSettings");
      return;
    }
    if (!validDraft()) { status.textContent = t("chemistry.invalidInput"); return; }
    invalidate();
    const version = requests.reserve();
    status.textContent = t("status.loadingData");
    try {
      const targets = getTargets();
      const source = preparationSourceV1(recipe, targets);
      const requestedSettings = settings.irrigation_acid && targets ? { ...settings, acid_targets_mg_l: targets } : settings;
      const result = await api.planStocks(buildStockPlanPayload(
        recipe, suggestAssignments ? { ...requestedSettings, fractional_allocation: true } : requestedSettings,
        chemistryEnabled, { suggest_assignments: suggestAssignments },
      ), t("stock.failed"));
      if (!requests.isCurrent(version)) return;
      if (!sourceMatches(source)) { invalidate(); return; }
      reviewedSource = source;
      plan = result;
      if (!reviewOnly) {
        settings = result.settings;
        hasSettings = true;
      }
      current = true;
      renderSettings();
      renderPlan();
      if (!reviewOnly) onSettingsChange();
    } catch (error) {
      if (requests.isCurrent(version)) status.textContent = industrialError(t, error);
    }
  }

  function close() {
    panel.removeAttribute("data-lab-review");
    qs("#stockLabReview").hidden = true;
    qs("#stockLabReviewText").textContent = "";
    qs("#stockLabReviewDownload").disabled = true;
    industrial.close();
    opened = false;
    batchRefreshPending = false;
    panel.classList.add("is-hidden");
    calculatorMode.classList.remove("is-stock-view");
    displayResult();
  }

  function openLabReview(report) {
    close();
    active = false;
    panel.classList.remove("is-hidden");
    calculatorMode.classList.add("is-stock-view");
    panel.dataset.labReview = "true";
    qs("#stockLabReview").hidden = false;
    qs("#stockLabReviewText").textContent = report || t("solver.noResult");
    qs("#stockLabReviewDownload").disabled = !report;
  }

  function refreshBatch() {
    const recipe = getRecipe();
    if (opened && active && recipe && batchRefreshPending) {
      batchRefreshPending = false;
      update();
    }
  }

  function canResizeTanks(count) {
    const retained = new Set(tankIds.slice(0, count));
    const protectedTanks = Object.entries(settings.tanks)
      .filter(([id, tank]) => !retained.has(id) && tank.prepared)
      .map(([id]) => id);
    if (!protectedTanks.length) return true;
    renderSettings();
    status.textContent = stockPreparedProtectionText(t, formatDisplayList(protectedTanks, i18n.getLocale()));
    return false;
  }

  function resizeTanks(count) {
    const first = Object.values(settings.tanks)[0] || { liters: 1, factor: 100 };
    settings.tanks = Object.fromEntries(tankIds.slice(0, count).map((id) =>
      [id, settings.tanks[id] || { liters: first.liters, factor: first.factor }]));
    for (const [name, parts] of Object.entries(settings.fractions || {})) {
      if (Object.keys(parts).some(id => !settings.tanks[id])) delete settings.fractions[name];
    }
    for (const [name, assignment] of Object.entries(settings.assignments)) {
      if (assignment && assignment !== "separate" && !settings.tanks[assignment]) settings.assignments[name] = null;
    }
  }

  function mount() {
    void api.fetchAcidBank(t("stock.failed")).then(bank => {
      acidBank = bank;
      // Do not replace active inputs and lose a farmer\u2019s draft; the bank is used on the next render.
      if (!acidControls.contains(document.activeElement) && !preparationAcidControls.contains(document.activeElement)) renderSettings();
    }).catch(() => { /* validated offline baseline remains available */ });
    for (const [control, label, key] of [[modeControl, modeLabel, "stock.deliveryMode"], [countControl, countLabel, "stock.tankCount"], [flowControl, flowLabel, "stock.finalFlow"]]) {
      const caption=textElement("span",t(key));
      caption.dataset.stockDeliveryLabel=key;
      label.append(caption,control);
      (control === flowControl ? industrialFlowControls : deliveryControls).append(label);
    }
    for (const value of ["legacy", "direct", "ab", "multi"]) modeControl.add(new window.Option(stockModeLabel(t, value), value));
    for (let count = 2; count <= 12; count++) countControl.add(new window.Option(String(count), String(count)));
    flowControl.id = "stockFinalFlow";
    flowControl.type = "text";
    flowControl.inputMode = "decimal";
    const stockControls = addCButton.closest(".stock-controls");
    stockControls.before(deliveryControls, industrialFlowControls);
    stockControls.after(temperatureControls, temperatureEvidenceControls, acidControls, preparationAcidControls);
    qs("#stockFindings").after(previewPanel);
    const preparationSummary = document.createElement("section");
    preparationSummary.id = "stockPreparationSummary";
    qs("#stockBatchDose").after(preparationSummary);
    industrial.mount(qs("#stockOutput"));
    chemistryToggle.addEventListener("change", () => {
      const wasCurrent = current;
      chemistryEnabled = chemistryToggle.checked;
      settings.chemistry_screen_enabled = chemistryEnabled;
      changed();
      if (wasCurrent) update();
    });
    modeControl.addEventListener("change", () => {
      const nextMode = modeControl.value === "legacy" ? null : modeControl.value;
      const nextCount = nextMode === "ab" ? 2 : nextMode === "multi" ? Math.max(3, Number(countControl.value) || 3)
        : nextMode === null ? 3 : null;
      if (nextCount !== null && !canResizeTanks(nextCount)) return;
      settings.mode = nextMode;
      if (nextMode === "direct") delete settings.fractions;
      if (freshStockSetup && ["ab", "multi"].includes(settings.mode)) Object.values(settings.tanks).forEach((tank) => { tank.liters = 1000; });
      if (settings.mode === "ab") resizeTanks(2);
      if (!settings.mode && Object.keys(settings.tanks).length > 3) resizeTanks(3);
      if (settings.mode === "multi") resizeTanks(nextCount);
      changed();
      renderSettings();
      renderIngredients();
    });
    countControl.addEventListener("change", () => {
      const count = Number(countControl.value);
      if (settings.mode !== "multi" || !Number.isInteger(count) || count < 3 || count > 12) { renderSettings(); return; }
      if (!canResizeTanks(count)) return;
      resizeTanks(count);
      changed();
      renderSettings();
      renderIngredients();
    });
    flowControl.addEventListener("input", () => {
      settings.final_flow_l_per_h = numericDraft(flowControl.value);
      changed();
    });
    qs("#closeStocks").addEventListener("click", onClose);
    qs("#stockLabReviewBack").addEventListener("click", () => onNavigate("solver"));
    qs("#stockLabReviewDownload").addEventListener("click", () => {
      if (!qs("#stockLabReviewDownload").disabled) downloadFarmerText(qs("#stockLabReviewText").textContent, "nutrition");
    });
    updateButton.addEventListener("click", () => { freshStockSetup = false; update(); });
    suggestButton.addEventListener("click", () => { freshStockSetup = false; update(true); });
    const readingLink = qs("#stockReading");
    readingLink.href = readingSources[0].url;
    readingLink.addEventListener("click", (event) => {
      event.preventDefault();
      readingSources.forEach(({ url }) => window.open(url, "_blank", "noopener,noreferrer"));
    });
    document.addEventListener("copy", (event) => {
      const selection = window.getSelection();
      if (!opened || !active || !event.clipboardData || !selection?.rangeCount
        || document.activeElement?.matches("input, textarea") || !selection.getRangeAt(0).intersectsNode(panel)) return;
      const text = selection.toString();
      if (!text) return;
      event.clipboardData.setData("text/plain", text);
      event.preventDefault();
    });
    for (const [input, key] of [[volumeInput, "liters"], [factorInput, "factor"]]) {
      input.addEventListener("input", () => {
        if (input.disabled) return;
        const value = numericDraft(input.value, key === "liters" ? units.getVolumeUnitDefinition().liters_per_unit : 1);
        Object.values(settings.tanks).forEach((tank) => { tank[key] = value; });
        changed();
      });
    }
    independentInput.addEventListener("change", () => {
      if (independentInput.disabled) { renderSettings(); return; }
      if (!independentInput.checked) {
        const first = Object.values(settings.tanks)[0];
        Object.values(settings.tanks).forEach((tank) => { tank.liters = first.liters; tank.factor = first.factor; });
        changed();
      }
      renderSettings();
    });
    addCButton.addEventListener("click", () => {
      if (addCButton.disabled) return;
      if (settings.tanks.C) {
        if (settings.tanks.C.prepared) {
          status.textContent = stockPreparedProtectionText(t, "C");
          return;
        }
        delete settings.tanks.C;
        Object.keys(settings.assignments).forEach((name) => { if (settings.assignments[name] === "C") settings.assignments[name] = null; });
      } else {
        const { liters, factor } = Object.values(settings.tanks)[0];
        settings.tanks.C = { liters, factor };
      }
      changed();
      renderSettings();
      renderIngredients();
    });
    printButton.addEventListener("click", () => {
      if (!ensureCurrent() || !plan?.exportable) return;
      const sheet = textElement("pre", buildStockClipboardText(plan, t, units));
      sheet.id = "stockPrintableSheet";
      document.getElementById(sheet.id)?.remove();
      document.body.append(sheet);
      const cleanup = () => sheet.remove();
      window.addEventListener("afterprint", cleanup, { once: true });
      try {
        window.print();
      } catch (error) {
        cleanup();
        notifications.reportError(error, t("stock.failed"));
      }
    });
    copyButton.addEventListener("click", async () => {
      if (!ensureCurrent() || !plan?.exportable) return;
      try {
        await notifications.copyText(buildStockClipboardText(plan, t, units));
        status.textContent = t("status.copied");
      } catch (error) { notifications.reportError(error, t("errors.copyFailed")); }
    });
    renderSettings();
  }

  return {
    mount,
    close,
    openLabReview,
    get isLabReview() { return panel.dataset.labReview === "true"; },
    invalidate,
    refreshBatch,
    onBatchVolumeChange() { batchRefreshPending = opened; },
    setActive(value) { active = value; if (!value) industrial.stopMonitoring(); refreshBatch(); displayResult(); },
    refreshLocalized() { renderSettings(); renderPlan({ preserveInjectionDraft: true }); industrial.refreshLocalized(); },
    async open() {
      opened = true;
      industrial.refreshMonitoring();
      panel.classList.remove("is-hidden");
      calculatorMode.classList.add("is-stock-view");
      if (!ensureCurrent()) {
        renderIngredients();
        // A recipe load or a debounced calculator request may still be in flight.
        // Refresh from the current calculator result when that request completes.
        if (!getRecipe()) batchRefreshPending = true;
        await update();
      } else renderPlan({ preserveInjectionDraft: true });
    },
    load(value) {
      close();
      invalidate();
      settings = value ? JSON.parse(JSON.stringify(value)) : defaultStockSettings();
      chemistryEnabled = settings.chemistry_screen_enabled !== false;
      hasSettings = Boolean(value);
      freshStockSetup = !value;
      plan = null;
      independentInput.checked = new Set(Object.values(settings.tanks).map((tank) => JSON.stringify(tank))).size > 1;
      renderSettings();
      qs("#stockIngredients tbody").replaceChildren();
    },
    mountManualPreparation(host) {
      if (freshStockSetup && !settings.mode) settings.mode = "direct";
      manualPreparation = { host };
      renderSettings();
      return () => {
        manualPreparation = null;
        renderSettings();
      };
    },
    mountFarmerLiquidView(action) {
      if (freshStockSetup && !settings.mode) settings.mode = "direct";
      farmerLiquidView = action;
      renderSettings();
      return () => {
        farmerLiquidView = null;
        renderSettings();
      };
    },
    manualSetupNodes(action) {
      if (action === "acid") return [acidControls];
      if (action === "prepAcid") return [preparationAcidControls];
      if (action === "temperature") return [temperatureControls];
      if (action === "temperatureEvidence") return [temperatureEvidenceControls];
      return [deliveryControls, volumeInput.closest(".stock-controls"), qs("#stockDetails")];
    },
    get attachment() {
      if (!validDraft()) throw new Error(t("chemistry.invalidInput"));
      return hasSettings ? JSON.parse(JSON.stringify({ ...settings, source_water: getWater() })) : null;
    },
  };
}

