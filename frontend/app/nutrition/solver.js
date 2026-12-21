import { createNutritionMessageTranslator } from "../../i18n/nutrition/nutrition.js";
import { createFertilizerPicker } from "./fertilizer_picker.js";
import { reportMaterial } from "./nutrition_report_content.js";
import { downloadNutritionText } from "./nutrition_report_actions.js";
import { renderNutritionVisuals } from "./nutrition_visuals.js";
import { buildNutritionPayload, nutritionApiRequest, nutritionDeliverySettings, resolvedNutritionRequest } from "./nutrition_request.js";
import { FALLBACK_SOLVER_CONFIG_DEFINITIONS, LAST_FERTILIZERS_ALLOWED_CONTEXT_KEY_PREFIX, NUTRIENT_FORMATTER, SOLVER_AUTO_APPLY_KEY, SUMMARY_COLUMN_ORDER } from "./constants.js";
import { qs } from "../dom.js";
import { fertilizerSelectionLabel } from "./fertilizer_identity.js";
import { formatNumber, normalizeDecimalInputElement, parseDecimalInput } from "../formatting.js";
import { formatScaleFactor } from "./nutrition_value_format.js";
import { createSolutionChemistryView, mountNutritionPreviews } from "./solution_chemistry_view.js";
import { createSolverEconomicsView } from "./solver_economics_view.js";
import { createInventoryControls } from "./inventory_controls.js";
import { applyScaledValues, bindScaleButtons, scaleAmountsByVolume } from "./scaling.js";
import {
  applySolverConfig,
  buildSolverConfigPayload,
  normalizeSolverConfigDefinitions,
} from "./solver_config.js";
import {
  activeFixedAmountCount,
  parseNutrientLimitInputs,
  solverResultDisplayKeys,
} from "./solver_payload.js";
import { renderNutrientLimitInputs, renderRecommendationStatus, renderSolverFixedAmountRows, renderSolverTables, renderSolverTargetEditor } from "./solver_rendering.js";
import { buildCurrentSolverPrintableText, deliveryReviewText, manualReportAllowed } from "./solver_printable.js";
import {
  HIERARCHICAL_MODEL,
  RELATIVE_MINIMAX_MODEL,
  NNLS_TUNING_MODEL,
  isPrioritizedModel,
  isSolverResultApplicable,
  normalizedPriority,
  solverModelLabel,
  serializeTargetPriorities,
  targetPrioritySummary,
} from "./solver_presentation.js";
import { storageGet, storageSet } from "../storage.js";
import { readCatalogueSelection, remapSolverCatalogueState, saveCatalogueSelection } from "./browser_catalogue_storage.js";
import { createLatestRequestGate } from "../../request_gate.js";

export function createSolverController({
  api, i18n, notifications, units, water, getSelectedFertilizers,
  onApplyResult, onFixedAmountsChange = () => {}, onSolved = () => {}, onAcidCatalogueChange = () => {}, isActive,
  getStockSettings = () => null,
}) {
const solverTargetsTableEl = qs("#solverTargetsTable");
const solverTargetsTable = qs("#solverTargetsTable tbody");
let nutrientLimitInputs = {};
const solverAllowedFertilizersSelect = qs("#solverAllowedFertilizers");
const solverAllowedSearchInput = qs("#solverAllowedSearch");
const solverAllowedCount = qs("#solverAllowedCount");
const solverAllowedClearButton = qs("#solverAllowedClear");
const solverAllowedFromRecipeButton = qs("#solverAllowedFromRecipe");
const solverAllowedAllButton = qs("#solverAllowedAll");
const solverAllowedHideInactiveInput = qs("#solverAllowedHideInactive");
const solverOverrideSummary = qs("#solverOverrideSummary");
const solverFixedTable = qs("#solverFixedTable tbody");
const solverFertilizersTable = qs("#solverFertilizersTable tbody");
const solverTargetsResultsTableEl = qs("#solverTargetsResultsTable");
const solverTargetsResultsTable = qs("#solverTargetsResultsTable tbody");
const solverTargetsResultsEmpty = qs("#solverTargetsResultsEmpty");
const solverModelUsed = qs("#solverModelUsed");
const solverMassModelHint = qs("#solverMassModelHint");
const solverTargetScaleDownButton = qs("#solverTargetScaleDown");
const solverTargetScaleUpButton = qs("#solverTargetScaleUp");
const solverTargetScaleValue = qs("#solverTargetScaleValue");
const solverPriorityLegend = qs("#solverPriorityLegend");
const solveButton = qs("#solveBtn");
const recommendButton = qs("#solverRecommend");
const autoRecommendInput = qs("#solverAutoRecommend");
const recommendationStatus = qs("#solverRecommendationStatus");
let recommendationTimer;
let lastRecommendation = null;
let recommendationRequest = null;
const AUTO_RECOMMEND_KEY = "horticalc.auto_recommend_fertilizers";
const copySolverResultsButton = qs("#copySolverResults");
const strictReportInput = qs("#solverStrictReport");
const makeSolverStocksButton = qs("#makeSolverStocks");
const downloadSolverReportButton = qs("#downloadSolverReport");
const solverAutoApplyInput = qs("#solverAutoApply");
const applySolverToCalculatorInlineButton = qs("#applySolverToCalculatorInline");
const saveSolverAsRecipeButton = qs("#saveSolverAsRecipe");
const applySolverToCalculatorButton = qs("#applySolverToCalculator");
const solverUreaToggle = qs("#solverUreaToggle");
const solverConfigResetDefaultsButton = qs("#solverConfigResetDefaults");
const solverConfigControls = {
  solver_model: qs("#solverConfigModel"),
  relative_weighting: qs("#solverConfigRelativeWeighting"),
  nitrogen_objective_mode: qs("#solverConfigNitrogenObjectiveMode"),
  overshoot_penalty: qs("#solverConfigOvershootPenalty"),
  irls_max_outer_iter: qs("#solverConfigIrlsMaxOuterIter"),
  scale_eps_mg_per_l: qs("#solverConfigScaleEpsMgPerL"),
  s_objective_enabled: qs("#solverConfigSObjectiveEnabled"),
  singleton_supplier_enabled: qs("#solverConfigSingletonSupplierEnabled"),
  singleton_share_threshold: qs("#solverConfigSingletonShareThreshold"),
  singleton_max_regress_pp: qs("#solverConfigSingletonMaxRegressPp"),
  singleton_underfill_enabled: qs("#solverConfigSingletonUnderfillEnabled"),
  singleton_underfill_share_threshold: qs("#solverConfigSingletonUnderfillShareThreshold"),
  singleton_underfill_max_iter: qs("#solverConfigSingletonUnderfillMaxIter"),
  n_total_governor_enabled: qs("#solverConfigNTotalGovernorEnabled"),
  n_total_governor_weight: qs("#solverConfigNTotalGovernorWeight"),
};
const solverTargetDefinitions = [
  "N_total", "N_NH4", "N_NO3", "N_UREA", "P", "K", "Ca", "Mg", "S",
  "Fe", "Mn", "Cu", "Zn", "B", "Mo", "Si", "Cl", "Na", "HCO3",
].map((key) => ({ key, label: key }));
const solverTargetValues = {};
const solverTargetBaseValues = { ...solverTargetValues };
const solverTargetPriorities = {};
const solverAllowedFertilizers = [];
const solverFixedGrams = {};
let compactFixedDoseEditor = false;
const invalidTargets = new Map();
const invalidFixedAmounts = new Map();
const solverAdjusters = new Set();
const solveRequests = createLatestRequestGate();
const t = createNutritionMessageTranslator(i18n);
const nutrientFormatter = NUTRIENT_FORMATTER;
const inventory = createInventoryControls({
  panel: qs("#solverInventory"),
  onChange: editNutrientValues,
  t,
  format: (value) => formatNumber(value, nutrientFormatter, i18n.getLocale()),
});
const economics = createSolverEconomicsView({
  t, getLocale: i18n.getLocale, onChange: editNutrientValues,
  format: (value) => formatNumber(value, nutrientFormatter, i18n.getLocale()),
});
const chemistry = createSolutionChemistryView({
  panel: qs("#solverSolutionChemistry"), t, onChange: editNutrientValues,
  format: (value) => formatNumber(value, nutrientFormatter, i18n.getLocale()),
});
const summaryColumnOrder = SUMMARY_COLUMN_ORDER;
let solverConfigDefinitions = [...FALLBACK_SOLVER_CONFIG_DEFINITIONS];
let fertilizerOptions = [];
let lastSolveResult = null;
let lastSolveRequest = null;
let lastReportContext = {};
function currentReportContext() {
  const selected = id => {const control = document.getElementById(id);return control?.value ? control.selectedOptions?.[0]?.textContent?.trim() || "" : "";};
  return {cropName:selected("cropFilter-crop"),solutionName:selected("profileSelect")};
}
let deliverySolvePending = false;
let solverTargetScaleFactor = 1;
let solverAllowedContext = "global";
let searchTimer;
let mounted = false;
let solverIgnoredElements = new Set();

const MASS_MODEL = "mass_nnls";
const REPORT_ONLY_TARGETS = new Set();

function setTargetPriorities(priorities = {}, ignoredElements = []) {
  solverIgnoredElements = new Set(Array.isArray(ignoredElements) ? ignoredElements : []);
  solverTargetDefinitions.forEach(({ key }) => {
    const reportOnly = REPORT_ONLY_TARGETS.has(key) || solverIgnoredElements.has(key);
    const configured = priorities?.[key] || {};
    solverTargetPriorities[key] = {
      under: reportOnly ? 0 : normalizedPriority(configured.under),
      over: reportOnly ? 0 : normalizedPriority(configured.over),
    };
  });
}

function buildCurrentSolverConfig() {
  return {
    ...buildSolverConfigPayload(solverConfigDefinitions, solverConfigControls),
    ignored_elements: [...solverIgnoredElements],
    target_priorities: serializeTargetPriorities(solverTargetDefinitions, new Set([...REPORT_ONLY_TARGETS, ...solverIgnoredElements]), solverTargetPriorities),
  };
}

function persistSolverConfig(config = buildCurrentSolverConfig()) {
  return api.persistPreferences({ solver_config: config }).then(() => true).catch((error) => {
    notifications.reportError(error, t("errors.saveFailed"));
    return false;
  });
}

function syncSolverModelControls() {
  const model = solverConfigControls.solver_model?.value || MASS_MODEL;
  const tuningEnabled = model === NNLS_TUNING_MODEL;
  Object.entries(solverConfigControls).forEach(([key, input]) => {
    if (input && key !== "solver_model") input.disabled = !tuningEnabled;
  });
  if (solverMassModelHint) {
    const hintKey = model === RELATIVE_MINIMAX_MODEL
      ? "solver.modelRelativeMinimaxHint"
      : model === HIERARCHICAL_MODEL
      ? "solver.modelHierarchicalHint"
      : model === NNLS_TUNING_MODEL
        ? "solver.modelNnlsTuningHint"
        : "solver.modelMassHint";
    solverMassModelHint.dataset.i18n = hintKey;
    solverMassModelHint.textContent = t(hintKey);
  }
  solverPriorityLegend?.classList.toggle("is-hidden", !isPrioritizedModel(model));
}

function applyConfig(config = {}) {
  setTargetPriorities(config.target_priorities, config.ignored_elements);
  applySolverConfig(solverConfigDefinitions, solverConfigControls, config);
  syncSolverModelControls();
  renderSolverTargetsTable();
  renderSolverResults(null);
}

function updateSolverTargetScaleDisplay() {
  if (solverTargetScaleValue) solverTargetScaleValue.textContent = formatScaleFactor(solverTargetScaleFactor);
  if (solverTargetScaleDownButton) solverTargetScaleDownButton.disabled = false;
  if (solverTargetScaleUpButton) solverTargetScaleUpButton.disabled = false;
}

const targetDraftKey = "horticalc.solver.targetDraft.v1";

function persistTargetDraft() {
  if (!storageSet(targetDraftKey, solverTargetValues)) {
    notifications.setSolverApplyStatus(t("errors.saveFailed"));
  }
}

function restoreTargetDraft() {
  const saved = storageGet(targetDraftKey, null);
  for (const field of solverTargetDefinitions) {
    const value = saved?.[field.key];
    if (!Number.isFinite(value) || value < 0) continue;
    solverTargetValues[field.key] = value;
    solverTargetBaseValues[field.key] = value;
  }
}

function applySolverTargetScaleFactor(nextFactor) {
  solverTargetScaleFactor = applyScaledValues(
    solverTargetDefinitions,
    nextFactor,
    (field) => solverTargetBaseValues[field.key],
    (field, value) => {
      if (Object.prototype.hasOwnProperty.call(solverTargetBaseValues, field.key)) solverTargetValues[field.key] = value;
      else delete solverTargetValues[field.key];
    },
  );
  persistTargetDraft();
  updateSolverTargetScaleDisplay();
  renderSolverTargetsTable();
  renderSolverResults(null);
}

function buildNutrientLimits() {
  const { limits, invalidElement } = parseNutrientLimitInputs(nutrientLimitInputs);
  if (invalidElement) throw new Error(t("solver.invalidNutrientLimit", { element: invalidElement }));
  return limits;
}

function inputError() {
  if (invalidTargets.size) return t("solver.invalidTarget");
  if (solverAllowedFertilizers.some((name) => invalidFixedAmounts.has(name))) return t("calculator.invalidDose");
  return null;
}

function requireValidInputs() {
  const error = inputError();
  if (error) throw new RangeError(error);
}

function buildSolvePayload(recommending = false, stockSettings = null, farmer = false) {
  requireValidInputs();
  return buildNutritionPayload({
    recommending, stockSettings, farmer, t, units, water, inventory, chemistry, economics,
    buildNutrientLimits, buildCurrentSolverConfig,
    solverTargetValues, solverFixedGrams, solverAdjusters, solverAllowedFertilizers,
    ureaAsNh4: solverUreaToggle.checked,
  });
}

function editNutrientValues() {
  renderSolverResults(null);
  scheduleRecommendation();
}

function renderNutrientLimits() {
  renderNutrientLimitInputs(qs("#solverNutrientLimitsTable tbody"), solverTargetDefinitions, nutrientLimitInputs, t, editNutrientValues);
}

function renderSolverTargetsTable() {
  renderSolverTargetEditor({
    solverConfigControls, solverTargetsTableEl, solverTargetsTable,
    solverTargetDefinitions, t, invalidTargets, solverTargetValues, solverTargetBaseValues,
    getScaleFactor: () => solverTargetScaleFactor, persistTargetDraft, editNutrientValues,
    solverTargetPriorities, getIgnoredElements: () => solverIgnoredElements,
    renderSolverResults, persistSolverConfig, REPORT_ONLY_TARGETS,
  });
}

const { updateSolverAllowedCount, renderSolverAllowedOptions, setFilter, setHideInactive } = createFertilizerPicker({
  solverAllowedCount, solverAllowedFertilizersSelect, solverAllowedFertilizers,
  getOptions: () => fertilizerOptions, updateSolverAllowedFertilizers, t, i18n, isActive,
});

function activeSolverOverrideCount() {
  return activeFixedAmountCount(solverFixedGrams);
}

function syncSolverOverridePanel() {
  const activeCount = activeSolverOverrideCount();
  if (solverOverrideSummary) {
    solverOverrideSummary.textContent = t("status.activeCount", { count: activeCount });
  }
  onFixedAmountsChange(activeCount);
}

function removeFixedDoseFertilizer(name) {
  delete solverFixedGrams[name];
  invalidFixedAmounts.delete(name);
  solverAdjusters.delete(name);
  renderSolverFixedTable();
  renderSolverResults(null);
  scheduleRecommendation();
}

function renderSolverFixedTable() {
  if (!isActive()) return;
  renderSolverFixedAmountRows({
    table: solverFixedTable,
    names: compactFixedDoseEditor ? solverAllowedFertilizers.filter(name => Object.prototype.hasOwnProperty.call(solverFixedGrams, name) || invalidFixedAmounts.has(name)) : solverAllowedFertilizers,
    fertilizerOptions, compact: compactFixedDoseEditor,
    onRemove: removeFixedDoseFertilizer,
    locale: i18n.getLocale?.(), units, t, fixedGrams: solverFixedGrams,
    invalidFixedAmounts, adjusters: solverAdjusters,
    onChange: () => renderSolverResults(null),
    onAmountChange: syncSolverOverridePanel,
  });
  syncSolverOverridePanel();
}

let invalidatePreview;
function renderSolverResults(data) {
  invalidatePreview?.();
  if (strictReportInput && data !== lastSolveResult) strictReportInput.checked = true;
  if (!data) {
    if (recommendationTimer) window.clearTimeout(recommendationTimer);
    lastRecommendation = recommendationRequest = null;
    if (recommendationStatus) recommendationStatus.textContent = "";
    solveRequests.invalidate();
    lastSolveRequest = null;
    deliverySolvePending = false;
  }
  lastSolveResult = data || null;
  inventory.render(data?.nutrient_diagnostics?.inventory_uncertainty);
  chemistry.render(data?.nutrient_diagnostics?.solution_chemistry);
  economics.render(lastRecommendation?.cost || data?.nutrient_diagnostics?.economics);
  if (data?.delivery_checks && recommendationStatus) recommendationStatus.textContent = deliveryReviewText(data, t);
  updateSolverResultActions();
  solverTargetsResultsTableEl?.classList.toggle("is-hidden", !data);
  solverTargetsResultsEmpty?.classList.toggle("is-hidden", Boolean(data));
  if (solverModelUsed) {
    solverModelUsed.textContent = data?.solver_model
      ? `${t("solver.modelLabel")}: ${solverModelLabel(data.solver_model, t)}`
      : "";
  }
  renderNutritionVisuals(qs("#solverNutritionVisuals"), data, data ? solverResultDisplayKeys(data, summaryColumnOrder) : [], t, value => formatNumber(value, nutrientFormatter, i18n.getLocale()));
  renderSolverTables({
    data,
    fertilizersTable: solverFertilizersTable,
    targetsTable: solverTargetsResultsTable,
    noFertilizersLabel: t("solver.noFertilizersCalculated"),
    formatAmount: (fertilizer) =>
      `${units.formatDoseDisplay(fertilizer.grams, fertilizer.name)} ${units.doseUnitDefinition(fertilizer.name).symbol}`,
    displayKeys: data ? solverResultDisplayKeys(data, summaryColumnOrder) : [],
    labels: {
      N_total: t("solver.nTotal"),
      N_NO3: t("solver.nNo3"),
      N_NH4: t("solver.nNh4"),
      N_UREA: t("solver.nUrea"),
      prioritySummary: (key) => targetPrioritySummary(data, key, t),
      fertilizer: t("common.fertilizer"),
      materialLabel: name => reportMaterial(name,fertilizerOptions,i18n.getLocale()),
      diagnosticText: t,
    },
    formatNutrient: (value) => formatNumber(value, nutrientFormatter, i18n.getLocale()),
  });
}

function solverAutoApplyEnabled() {
  return !solverAutoApplyInput || solverAutoApplyInput.checked;
}

function restoreSolverAutoApplyPreference() {
  if (!solverAutoApplyInput) {
    return;
  }
  const stored = storageGet(SOLVER_AUTO_APPLY_KEY, true);
  solverAutoApplyInput.checked = stored !== false;
}

function persistSolverAutoApplyPreference() {
  if (!solverAutoApplyInput) {
    return;
  }
  storageSet(SOLVER_AUTO_APPLY_KEY, solverAutoApplyInput.checked);
}

async function buildSolverClipboardText({ farmerReport = false, structured = false } = {}) {
  const result = lastSolveResult;
  return buildCurrentSolverPrintableText({ result, request: lastSolveRequest, api, t, units,
    allowManualReport: strictReportInput?.checked === false, farmerReport, structured, isCurrent: () => result === lastSolveResult,
    fertilizerCatalogue: fertilizerOptions, locale: i18n.getLocale(), reportContext:lastReportContext });
}

async function copySolverResultsToClipboard() {
  if (!lastSolveResult || !Array.isArray(lastSolveResult.fertilizers)) {
    notifications.reportError(null, t("solver.noResult"));
    return;
  }

  try {
    const result = lastSolveResult;
    const text = await buildSolverClipboardText();
    if (!text || result !== lastSolveResult) return;
    await notifications.copyText(text);
    if (result === lastSolveResult) notifications.setCopySolverStatus(t("status.copied"));
  } catch (error) {
    notifications.reportError(error, t("errors.copyFailed"));
    notifications.setCopySolverStatus(t("status.copyFailed"));
  }
}

async function solveRecipe(stockSettings = null, balanceFarmerDraft = false) {
  const payload = buildSolvePayload(false, stockSettings, balanceFarmerDraft);
  const request = nutritionApiRequest(payload, stockSettings, balanceFarmerDraft);
  const data = await api.solve(request, t("errors.solveFailed"));
  return { data, payload: resolvedNutritionRequest(payload, data, stockSettings) };
}

async function refreshAutoAcidCatalogue(data,version) {
  if (Object.keys(data.stock_acid_fixed_doses || {}).some(name=>!fertilizerOptions.some(item=>item.name===name))) {
    const catalogue = await api.fetchFertilizers(t("errors.loadFertilizers"));
    if (!solveRequests.isCurrent(version)) return false;
    // Preserve the request only if the refresh adds the acid and leaves every existing definition unchanged.
    const additive = Object.keys(data.stock_acid_fixed_doses).every(name => catalogue.some(item => item.name === name))
      && fertilizerOptions.every(item => JSON.stringify(catalogue.find(next => next.name === item.name)) === JSON.stringify(item));
    setFertilizers(catalogue, {persist:false, preservePendingSolve:additive});
    onAcidCatalogueChange(catalogue);
  }
  return solveRequests.isCurrent(version);
}
async function runSolve({ allowAutoApply = true, stockSettings, includeDelivery = false, balanceFarmerDraft = false, ensureAutomaticSelection = false } = {}) {
  if (recommendationTimer) window.clearTimeout(recommendationTimer);
  if (ensureAutomaticSelection && autoRecommendInput?.checked) {
    // Never solve with a stale/manual selection while a new recommendation is pending.
    const proposal = await recommendFromBank({ automatic: false, balanceFarmerDraft });
    if (!proposal || !autoRecommendInput.checked) return;
  }
  const explicitStock = stockSettings !== undefined;
  try { if (stockSettings === undefined) stockSettings = getStockSettings(); }
  catch (error) { notifications.reportError(error, t("errors.solveFailed")); return; }
  if (!solverAllowedFertilizers.length) {
    notifications.reportError(null, t("solver.noAllowed"));
    return;
  }
  const deliverySettings = nutritionDeliverySettings(stockSettings, {
    farmer: balanceFarmerDraft, adjusters: solverAdjusters, includeDelivery, explicitStock,
  });
  renderSolverResults(null);
  const version = solveRequests.reserve();
  deliverySolvePending = Boolean(deliverySettings);
  try {
    const reportContext=currentReportContext();
    const { data, payload } = await solveRecipe(deliverySettings, balanceFarmerDraft);
    if (!solveRequests.isCurrent(version)) return;
    if (!await refreshAutoAcidCatalogue(data,version) || !solveRequests.isCurrent(version)) return;
    lastSolveRequest = payload;
    lastReportContext=reportContext;
    renderSolverResults(data);
    onSolved(data);
    if (allowAutoApply && solverAutoApplyEnabled() && resultCanApply(data)) {
      onApplyResult({ switchToCalculator: false });
    }
    return data;
  } catch (error) {
    if (solveRequests.isCurrent(version)) notifications.reportError(error, t("errors.solveFailed"));
  } finally {
    if (solveRequests.isCurrent(version)) deliverySolvePending = false;
  }
}

async function recommendFromBank({ automatic = false, balanceFarmerDraft = false } = {}) {
  if (recommendationTimer) window.clearTimeout(recommendationTimer);
  if (!Object.values(solverTargetValues).some((value) => Number.isFinite(value) && value > 0)) {
    if (!automatic) notifications.reportError(null, t("solver.recommendationTargetsRequired"));
    return;
  }
  renderSolverResults(null);
  const version = solveRequests.reserve();
  recommendationRequest = version;
  if (recommendationStatus) recommendationStatus.textContent = t("solver.recommendationRunning");
  try {
    const stockSettings = nutritionDeliverySettings(getStockSettings(), {
      farmer: balanceFarmerDraft, adjusters: solverAdjusters, includeDelivery: balanceFarmerDraft,
    });
    const inputs = buildSolvePayload(true, stockSettings, balanceFarmerDraft);
    const payload = nutritionApiRequest(inputs, stockSettings, balanceFarmerDraft, { recommending: true });
    const reportContext=currentReportContext();
    const proposal = await api.recommend(payload, t("errors.solveFailed"));
    if (!solveRequests.isCurrent(version)) return;
    const known = new Set(fertilizerOptions.map(({ name }) => name));
    if (!Array.isArray(proposal.recommended_names) || !proposal.recommended_names.length || proposal.recommended_names.some(name => !known.has(name))) {
      throw new Error(t("solver.noAllowed"));
    }
    // In smart mode the proposal is editable; never automatically apply or save it.
    updateSolverAllowedFertilizers(proposal.recommended_names, "replace", { persist: false });
    lastSolveRequest = {
      ...payload, fertilizers_allowed: proposal.recommended_names,
      ...(proposal.delivery_plan?.settings ? { stock_settings: proposal.delivery_plan.settings } : {}),
    };
    lastRecommendation = proposal;
    lastReportContext=reportContext;
    renderSolverResults({ ...proposal.result, delivery_plan: proposal.delivery_plan, delivery_error: proposal.delivery_error, delivery_checks: proposal.delivery_checks });
    renderRecommendationStatus(recommendationStatus, proposal, t, (value) => formatNumber(value, nutrientFormatter, i18n.getLocale()));
    return proposal;
  } catch (error) {
    if (!solveRequests.isCurrent(version)) return;
    if (recommendationStatus) recommendationStatus.textContent = error?.message || t("errors.solveFailed");
    if (!automatic) notifications.reportError(error, t("errors.solveFailed"));
  } finally {
    if (recommendationRequest === version) recommendationRequest = null;
  }
}

function invalidateRecommendation() {
  // A delivery screen only authorizes the settings used in that proposal.
  if (lastRecommendation || recommendationRequest !== null || deliverySolvePending || lastSolveRequest?.stock_settings) renderSolverResults(null);
}

function scheduleRecommendation() {
  if (recommendationTimer) window.clearTimeout(recommendationTimer);
  if (!mounted || !autoRecommendInput?.checked || inputError()) return;
  recommendationTimer = window.setTimeout(() => {
    const balanceFarmerDraft = !qs("#nutritionOverview").classList.contains("is-hidden");
    return recommendFromBank({ automatic: true, balanceFarmerDraft });
  }, 700);
}

function applyNutrientSolution(solution) {
  if (Object.prototype.hasOwnProperty.call(solution || {}, "solution_chemistry")) chemistry.restore(solution.solution_chemistry);
  if (Object.prototype.hasOwnProperty.call(solution || {}, "fertilizer_prices_per_kg")) economics.restore(solution.fertilizer_prices_per_kg);
  if (Object.prototype.hasOwnProperty.call(solution || {}, "fertilizer_stock_kg")) economics.restoreStock(solution.fertilizer_stock_kg);
  if (Object.prototype.hasOwnProperty.call(solution || {}, "inventory_uncertainty")) {
    inventory.restore(solution.inventory_uncertainty);
  }
  invalidTargets.clear();
  const targets = solution?.targets_mg_per_l || solution?.targets || {};
  if (Object.prototype.hasOwnProperty.call(solution || {}, "nutrient_bounds_mg_per_l")) {
    nutrientLimitInputs = Object.fromEntries(Object.entries(solution.nutrient_bounds_mg_per_l || {})
      .map(([key, limits]) => [key, { ...limits }]));
    renderNutrientLimits();
  }
  solverTargetScaleFactor = 1.0;
  solverTargetDefinitions.forEach((field) => {
    delete solverTargetBaseValues[field.key];
    delete solverTargetValues[field.key];
    if (Number.isFinite(targets[field.key])) {
      solverTargetBaseValues[field.key] = targets[field.key];
      solverTargetValues[field.key] = targets[field.key];
    }
  });
  persistTargetDraft();
  updateSolverTargetScaleDisplay();
  if (solution && Object.prototype.hasOwnProperty.call(solution, "solver_config")) {
    applyConfig(solution.solver_config || {});
  } else {
    renderSolverTargetsTable();
  }
  renderSolverResults(null);
  scheduleRecommendation();
}

function resetSolverTargets() {
  invalidTargets.clear();
  chemistry.restore(null);
  inventory.restore(null);
  nutrientLimitInputs = {};
  renderNutrientLimits();
  solverTargetScaleFactor = 1.0;
  solverTargetDefinitions.forEach((field) => {
    delete solverTargetValues[field.key];
    delete solverTargetBaseValues[field.key];
  });
  persistTargetDraft();
  updateSolverTargetScaleDisplay();
  renderSolverTargetsTable();
  renderSolverResults(null);
}

const resultCanApply = (result = lastSolveResult) => isSolverResultApplicable(result, lastRecommendation);

async function downloadSolverReport() {
  try {
    const text = await buildSolverClipboardText({ farmerReport: true });
    if (text) downloadNutritionText(text);
  } catch (error) {
    notifications.reportError(error, t("errors.copyFailed"));
  }
}

function updateSolverResultActions() {
  const hasResult = !!(lastSolveResult && Array.isArray(lastSolveResult.fertilizers));
  const canApply = hasResult && lastSolveResult.fertilizers.length > 0 && resultCanApply();
  const manual = hasResult && !canApply && manualReportAllowed(lastSolveResult);
  if (strictReportInput) {
    strictReportInput.disabled = !manual;
    if (!manual) strictReportInput.checked = true;
  }
  saveSolverAsRecipeButton.disabled = !canApply;
  makeSolverStocksButton.disabled = !canApply;
  if (downloadSolverReportButton) downloadSolverReportButton.disabled = !hasResult;
  applySolverToCalculatorButton.disabled = !canApply;
  if (copySolverResultsButton) {
    copySolverResultsButton.disabled = !hasResult;
    copySolverResultsButton.dataset.i18n = canApply ? "common.copyClipboard"
      : manual && strictReportInput?.checked === false ? "solver.manualCopy" : "solver.diagnosticCopy";
    copySolverResultsButton.textContent = t(copySolverResultsButton.dataset.i18n);
  }
  if (applySolverToCalculatorInlineButton) {
    applySolverToCalculatorInlineButton.disabled = !canApply;
  }
}

function pruneSolverFixedGrams() {
  for (const name of invalidFixedAmounts.keys()) if (!solverAllowedFertilizers.includes(name)) invalidFixedAmounts.delete(name);
  Object.keys(solverFixedGrams).forEach((key) => {
    if (!solverAllowedFertilizers.includes(key)) {
      delete solverFixedGrams[key];
      solverAdjusters.delete(key);
    }
  });
}

function setSolverAdjusters(names = []) {
  solverAdjusters.clear();
  for (const name of names) {
    if (solverAllowedFertilizers.includes(name) && solverFixedGrams[name] > 0) solverAdjusters.add(name);
  }
  renderSolverFixedTable();
  renderSolverResults(null);
}

function setSolverFixedGrams(values = {}) {
  invalidFixedAmounts.clear();
  solverAdjusters.clear();
  Object.keys(solverFixedGrams).forEach((key) => delete solverFixedGrams[key]);
  Object.entries(values).forEach(([name, value]) => {
    const numeric = Number(value);
    if (solverAllowedFertilizers.includes(name) && Number.isFinite(numeric) && numeric > 0) {
      solverFixedGrams[name] = numeric;
    }
  });
  renderSolverFixedTable();
  renderSolverResults(null);
}

function setSolverUreaAsNh4(value) {
  solverUreaToggle.checked = Boolean(value);
  renderSolverResults(null);
}

function missingFertilizers(names = []) {
  const available = new Set(fertilizerOptions.map((fertilizer) => fertilizer.name));
  return names.filter((name) => !available.has(name));
}

function updateSolverAllowedFertilizers(names, mode = "merge", { rerenderPicker = true, persist = true, recover = false, invalidate = true } = {}) {
  const uniqueNames = Array.from(new Set(names.filter(Boolean)));
  if (mode === "replace") {
    solverAllowedFertilizers.length = 0;
    solverAllowedFertilizers.push(...uniqueNames);
  } else {
    uniqueNames.forEach((name) => {
      if (!solverAllowedFertilizers.includes(name)) {
        solverAllowedFertilizers.push(name);
      }
    });
  }
  pruneSolverFixedGrams();
  if (rerenderPicker) {
    renderSolverAllowedOptions();
  } else {
    updateSolverAllowedCount();
  }
  renderSolverFixedTable();
  if (persist) persistSolverAllowedToStorage(recover);
  if (invalidate) renderSolverResults(null);
}

function normalizeSolverAllowedContext(context) {
  if (typeof context !== "string") {
    return "global";
  }
  const trimmed = context.trim();
  return trimmed || "global";
}

function solverAllowedStorageKey(context = solverAllowedContext) {
  const normalized = normalizeSolverAllowedContext(context);
  return `${LAST_FERTILIZERS_ALLOWED_CONTEXT_KEY_PREFIX}${normalized}`;
}

function persistSolverAllowedToStorage(recover = false) {
  try { saveCatalogueSelection(fertilizerOptions, solverAllowedStorageKey(), solverAllowedFertilizers, { recover }); }
  catch (error) { notifications.reportError(error, t("catalogue.migrationFailed")); }
}

function syncSolverAllowedWithSelection(mode = "merge") {
  const names = getSelectedFertilizers();
  if (!names.length) {
    return false;
  }
  updateSolverAllowedFertilizers(names, mode);
  return true;
}

function restoreSolverAllowedFromStorage(context = solverAllowedContext) {
  let filtered;
  try { filtered = readCatalogueSelection(fertilizerOptions, solverAllowedStorageKey(context)); }
  catch (error) { notifications.reportError(error, t("catalogue.migrationFailed")); return false; }
  if (filtered === null) return false;
  solverAllowedFertilizers.length = 0;
  solverAllowedFertilizers.push(...filtered);
  renderSolverAllowedOptions();
  renderSolverFixedTable();
  return true;
}

function setFertilizers(fertilizers, { persist = true, preservePendingSolve = false } = {}) {
  const next = remapSolverCatalogueState(fertilizerOptions, fertilizers || [], solverAllowedFertilizers, solverFixedGrams, solverAdjusters);
  const invalidate = !preservePendingSolve || JSON.stringify(next) !== JSON.stringify({ allowed: solverAllowedFertilizers, fixed: solverFixedGrams, adjusters: [...solverAdjusters] });
  fertilizerOptions = fertilizers || [];
  economics.setCatalogue(fertilizerOptions);
  Object.keys(solverFixedGrams).forEach((name) => delete solverFixedGrams[name]);
  Object.assign(solverFixedGrams, next.fixed);
  solverAdjusters.clear();
  next.adjusters.forEach((name) => solverAdjusters.add(name));
  updateSolverAllowedFertilizers(next.allowed, "replace", { persist, invalidate });
}

function setAllowedContext(context) {
  solverAllowedContext = normalizeSolverAllowedContext(context);
  return restoreSolverAllowedFromStorage(solverAllowedContext);
}

function scaleFixedAmounts(previousLiters, nextLiters) {
  Object.assign(
    solverFixedGrams,
    scaleAmountsByVolume(solverFixedGrams, previousLiters, nextLiters),
  );
  renderSolverFixedTable();
}

function bindConfigEvents() {
  solverConfigDefinitions.forEach((definition) => {
    const input = solverConfigControls[definition.key];
    if (!input || input.dataset.solverBound === "true") return;
    input.dataset.solverBound = "true";
    const numeric = definition.type !== "boolean" && definition.type !== "string"
      && definition.key !== "nitrogen_objective_mode";
    const eventName = numeric ? "input" : "change";
    input.addEventListener(eventName, () => {
      if (numeric && parseDecimalInput(input.value) === null) return;
      if (definition.key === "solver_model") {
        syncSolverModelControls();
        renderSolverTargetsTable();
      }
      renderSolverResults(null);
      persistSolverConfig();
    });
    if (definition.type !== "boolean"
      && definition.type !== "string"
      && definition.key !== "nitrogen_objective_mode") {
      input.addEventListener("change", () => {
        normalizeDecimalInputElement(input, parseDecimalInput(input.value));
      });
    }
  });
}

function mount({ configDefinitions = [], config = {} } = {}) {
  solverConfigDefinitions = normalizeSolverConfigDefinitions(
    configDefinitions,
    FALLBACK_SOLVER_CONFIG_DEFINITIONS,
    (key) => Boolean(solverConfigControls[key]),
  );
  setTargetPriorities(config.target_priorities, config.ignored_elements);
  applySolverConfig(solverConfigDefinitions, solverConfigControls, config);
  syncSolverModelControls();
  bindConfigEvents();
  if (mounted) return;
  mounted = true;
  restoreSolverAutoApplyPreference();
  restoreTargetDraft();
  inventory.mount();
  invalidatePreview = mountNutritionPreviews({
    panel: qs("#solverSolutionChemistry"), api, t, buildSolvePayload,
    format: value => formatNumber(value, nutrientFormatter, i18n.getLocale()),
    apply(targets) {
      requireValidInputs();
      const N_total = targets.N_NH4 + targets.N_NO3 + (solverTargetValues.N_UREA || 0);
      applyNutrientSolution({ targets_mg_per_l: { ...solverTargetValues, ...targets, N_total } });
    },
  });
  if (autoRecommendInput) autoRecommendInput.checked = storageGet(AUTO_RECOMMEND_KEY, false) === true;
  recommendButton.addEventListener("click", () => recommendFromBank());
  autoRecommendInput?.addEventListener("change", () => {
    storageSet(AUTO_RECOMMEND_KEY, autoRecommendInput.checked);
    if (!autoRecommendInput.checked) {
      if (recommendationTimer) window.clearTimeout(recommendationTimer);
      solveRequests.invalidate();
      if (!lastRecommendation && recommendationStatus) recommendationStatus.textContent = "";
      return;
    }
    scheduleRecommendation();
  });
  renderSolverTargetsTable();
  renderNutrientLimits();
  updateSolverTargetScaleDisplay();
  updateSolverResultActions();
  bindScaleButtons(
    solverTargetScaleDownButton,
    solverTargetScaleUpButton,
    () => solverTargetScaleFactor,
    applySolverTargetScaleFactor,
  );
  solverAllowedSearchInput?.addEventListener("input", (event) => {
    setFilter(event.target.value || "");
    if (searchTimer) clearTimeout(searchTimer);
    searchTimer = window.setTimeout(renderSolverAllowedOptions, 150);
  });
  solverAllowedFromRecipeButton?.addEventListener("click", () => syncSolverAllowedWithSelection("merge"));
  solverAllowedAllButton?.addEventListener("click", () => {
    updateSolverAllowedFertilizers(fertilizerOptions.map(({ name }) => name), "replace");
  });
  solverAllowedHideInactiveInput?.addEventListener("change", (event) => {
    setHideInactive(event.target.checked);
    renderSolverAllowedOptions();
  });
  solverAllowedClearButton?.addEventListener("click", () => updateSolverAllowedFertilizers([], "replace", { recover: true }));
  solverAutoApplyInput?.addEventListener("change", persistSolverAutoApplyPreference);
  solverConfigResetDefaultsButton?.addEventListener("click", async () => {
    setTargetPriorities();
    applySolverConfig(solverConfigDefinitions, solverConfigControls);
    syncSolverModelControls();
    renderSolverTargetsTable();
    renderSolverResults(null);
    if (await persistSolverConfig({})) notifications.setSolverApplyStatus(t("solver.configResetDone"));
  });
  solverUreaToggle.addEventListener("change", () => renderSolverResults(null));
  solveButton.addEventListener("click", () => runSolve());
  strictReportInput?.addEventListener("change", updateSolverResultActions);
  copySolverResultsButton?.addEventListener("click", copySolverResultsToClipboard);
  downloadSolverReportButton?.addEventListener("click", downloadSolverReport);
  applySolverToCalculatorInlineButton?.addEventListener("click", () => onApplyResult({ switchToCalculator: true }));
}

function activate() {
  refreshLocalized();
}

function deactivate() {
  solverAllowedFertilizersSelect.replaceChildren();
  solverFixedTable.replaceChildren();
}

function refreshLocalized() {
  economics.refresh();
  renderNutrientLimits();
  renderSolverAllowedOptions();
  renderSolverFixedTable();
  renderSolverTargetsTable();
  renderSolverResults(lastSolveResult);
  renderRecommendationStatus(recommendationStatus, lastRecommendation, t, (value) => formatNumber(value, nutrientFormatter, i18n.getLocale()));
}

return {
  activate,
  applyConfig,
  applyNutrientSolution,
  buildConfigPayload: buildCurrentSolverConfig,
  buildNutrientLimits,
  requireValidInputs,
  buildInventoryOptions: () => inventory.options(units.liters),
  buildFertilizerPrices: () => economics.prices(solverAllowedFertilizers),
  buildFertilizerStock: economics.stock,
  buildSolutionChemistry: chemistry.options,
  deactivate,
  get allowedFertilizers() { return [...solverAllowedFertilizers]; }, get fertilizerCount() { return fertilizerOptions.length; },
  get fixedDoseCatalogue() {
    return fertilizerOptions.map(item => ({
      name: item.name,
      label: fertilizerSelectionLabel(item, i18n.getLocale?.()),
      liquid: item.liquid,
    }));
  },
  setCompactFixedDoseEditor(enabled) {
    compactFixedDoseEditor = Boolean(enabled);
    renderSolverFixedTable();
  },
  addFixedDoseFertilizer(name) {
    if (!fertilizerOptions.some(item => item.name === name)) return false;
    if (!Object.prototype.hasOwnProperty.call(solverFixedGrams, name)) solverFixedGrams[name] = 0;
    if (!solverAllowedFertilizers.includes(name)) updateSolverAllowedFertilizers([name], "merge");
    else renderSolverFixedTable();
    return solverAllowedFertilizers.includes(name);
  },
  get fixedGrams() { return { ...solverFixedGrams }; },
  get phAdjusterNames() { return [...solverAdjusters]; },
  get lastResult() { return lastSolveResult; },
  get canApplyResult() { return resultCanApply(); },
  get resultRecipe() {
    if (!lastSolveResult || !lastSolveRequest || !resultCanApply()) return null;
    return JSON.parse(JSON.stringify({
      liters: lastSolveRequest.liters,
      fertilizers: lastSolveResult.fertilizers,
      urea_as_nh4: lastSolveRequest.urea_as_nh4,
      ph_adjuster_names: lastSolveRequest.ph_adjuster_names || [],
      water_mg_l: lastSolveRequest.water_profile?.mg_per_l || {},
      ro_mg_per_l: lastSolveRequest.water_profile?.ro_mg_per_l,
      inventory_uncertainty: lastSolveRequest.inventory_uncertainty,
      solution_chemistry: lastSolveRequest.solution_chemistry,
      osmosis_percent: lastSolveRequest.water_profile?.osmosis_percent || 0,
      ...((lastSolveResult.delivery_plan?.settings || lastRecommendation?.delivery_plan?.settings) ? { stock_solution: lastSolveResult.delivery_plan?.settings || lastRecommendation.delivery_plan.settings } : {}),
    }));
  },
  get targets() { return { ...solverTargetValues }; },
  get ureaAsNh4() { return solverUreaToggle.checked; },
  get activeFixedAmountCount() { return activeSolverOverrideCount(); },
  missingFertilizers,
  mount,
  refreshDoseUnits() { renderSolverFixedTable(); if (lastSolveResult) renderSolverResults(lastSolveResult); },
  refreshLocalized,
  renderResults: renderSolverResults,
  resetTargets: resetSolverTargets,
  scheduleRecommendation,
  formatBudgetDose(dose) { return units.formatDoseDisplay(dose.grams, dose.name) + " " + units.doseUnitDefinition(dose.name).symbol; },
  async previewBudget(evidence) {
    const payload = buildSolvePayload();
    const result = await api.previewBudget(payload, evidence, t("errors.solveFailed"));
    if (JSON.stringify(payload) !== JSON.stringify(buildSolvePayload())) throw new Error(t("errors.solveFailed"));
    return result;
  },
  runSolve, buildPrintableReport: buildSolverClipboardText,
  invalidateRecommendation,
  scaleFixedAmounts,
  setAllowedContext,
  setAllowedFertilizers: updateSolverAllowedFertilizers,
  setFixedGrams: setSolverFixedGrams,
  setPhAdjusters: setSolverAdjusters,
  setFertilizers,
  setUreaAsNh4: setSolverUreaAsNh4,
};
}


