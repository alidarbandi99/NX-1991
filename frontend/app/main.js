import { climateNavigationEvents } from "./climate/index.js";
import { createNutritionProfileState } from "./nutrition/nutrition_profile_state.js";
import "./platform_layout.js";
import * as api from "./api.js";
import * as nutritionRequests from "./nutrition/api_v1.js";
import { mountPlantTissue } from "./tissue/plant_tissue.js";
import { mountScienceModules } from "./science_modules.js";
import { mountLandAssessment } from "./atlas/land_assessment.js";
import { mountMobileAtlas } from "./atlas/mobile_atlas.js";
import * as i18n from "../i18n/runtime.js";
import {
  DEFAULT_LITERS,
  DEFAULT_THEME,
  DEFAULT_UI_SCALE,
  FALLBACK_UI_SCALES,
  FALLBACK_LIQUID_VOLUME_UNITS,
  FALLBACK_MASS_UNITS,
  FALLBACK_VOLUME_UNITS,
} from "./constants.js";
import { createCalculatorController } from "./nutrition/calculator.js";
import { createEditorController } from "./nutrition/editor.js";
import { createHistoryController } from "./nutrition/history.js";
import { createNotifications } from "./notifications.js";
import { createTextElement } from "./dom.js";
import { createProfilesController } from "./nutrition/profiles.js";
import { createSettingsController } from "./settings/settings.js";
import { preferenceIds } from "./settings/settings_routes.js";
import { mountSettingsOverview } from "./settings/settings_overview.js";
import { mountDashboard } from "./dashboard/dashboard.js";
import { createShellController } from "./shell.js";
import { createSolverController } from "./nutrition/solver.js";
import { FALLBACK_SOLVER_CONFIG_DEFINITIONS } from "./nutrition/constants.js";
import { mountNutritionOverview } from "./nutrition/nutrition_overview.js";
import { createPreparationSourceV1, createNutritionPreparation, preparationDraftV1 } from "./nutrition/preparation_v1.js";
import { createBrowserSnapshotStore, migrateStoredSelections } from "./nutrition/browser_catalogue_storage.js";
import { createRecipeUnits } from "./nutrition/recipe_units.js";
import * as preferenceApi from "./settings/api_v1.js";
import { createWaterController } from "./nutrition/water.js";
import { mountWaterLab } from "./water/water_lab.js";
import { mountSolarCalendar } from "./solar_calendar.js";

// Compose only the operations consumed by each controller.
const nutritionApi = nutritionRequests;
const readApi = Object.freeze({ getJson: api.getJson });
const scienceApi = Object.freeze({ ...readApi, postJson: api.postJson });
const notifications = createNotifications(i18n);
const snapshotStore = createBrowserSnapshotStore({
  convert: (snapshot) => nutritionRequests.migrateBrowserReferences(snapshot, i18n.t("catalogue.migrationFailed")),
  migrateStock: (stock) => nutritionRequests.migrateStockSettings(stock, i18n.t("stock.migrationFailed")),
});
let calculator;
let editor;
let history;
let profiles;
let settings;
let shell;
let dashboard;
let nutritionOverview;
let settingsOverview;
let landAssessment;
let solver;
let stocks;
let water;
let plantTissue;
let scienceModules;
let waterLab;
let industrialWorkspace;
let industrialLoading;
async function openIndustrialEquipment() {
  const panel = document.querySelector("#industrialEquipmentHost");
  if (!panel) return;
  if (!industrialLoading) industrialLoading = import("./industrial/industrial_stock_workspace.js").then(({ createIndustrialEquipmentWorkspace }) => {
    industrialWorkspace = createIndustrialEquipmentWorkspace({ panel, i18n, notifications, textElement: createTextElement });
    if (!shell.isActive("industrial")) industrialWorkspace.close();
  }).catch(() => {
    panel.textContent = i18n.t("home.unavailable");
    industrialLoading = undefined;
  });
  await industrialLoading;
  if (shell.isActive("industrial")) industrialWorkspace?.refresh();
}
let startupControllersReady = false;
let startupQueuedControl = null;
const units = createRecipeUnits({
  onRecipeVolumeChange(updates) {
    history?.refreshDisplay();
    stocks?.refreshLocalized();
    nutritionRequests.persistPreferences({ default_liters: updates.default_liters }).then(() => preferenceApi.persistPreferences({ volume_unit: updates.volume_unit })).then(saved => {
      document.dispatchEvent(new window.CustomEvent("agrinest:preferences-saved", { detail: saved }));
    }).catch(error => notifications.reportError(error, i18n.t("errors.saveFailed")));
  },
  onLitersChange({ previousLiters, nextLiters, scaleBatch, recalculate, invalidateSolver }) {
    if (scaleBatch && previousLiters > 0 && previousLiters !== nextLiters) {
      calculator.scaleBatch(previousLiters, nextLiters);
      solver.scaleFixedAmounts(previousLiters, nextLiters);
      stocks?.onBatchVolumeChange();
    }
    if (invalidateSolver) solver.renderResults(null);
    if (recalculate) calculator.scheduleRecalculate();
    settings?.render();
  },
  onDoseUnitsChange() {
    calculator.refreshDoseUnits();
    solver.refreshDoseUnits();
    history?.refreshDisplay();
    stocks?.refreshLocalized();
  },
});

water = createWaterController({
  api: nutritionApi,
  i18n,
  notifications,
  onDraftChange: () => calculator.persistDraft(),
  onChange: () => {
    solver.renderResults(null);
    calculator.scheduleRecalculate();
    solver.scheduleRecommendation();
  },
});

solver = createSolverController({
  api: nutritionApi,
  i18n,
  notifications,
  units,
  water,
  getSelectedFertilizers: () => calculator.collectSelectedFertilizerNames(),
  getStockSettings: () => stocks?.attachment || null,
  onApplyResult: (options) => calculator.applySolverResult(options),
  onFixedAmountsChange: () => profiles?.refreshSetupWarning(),
  onSolved: () => history?.refresh(),
  onAcidCatalogueChange(fertilizers) {
    calculator.setFertilizers(fertilizers);
    editor.setData(fertilizers);
  },
  isActive: () => Boolean(shell?.isActive("solver") || shell?.isActive("nutrition")),
});

calculator = createCalculatorController({
  api: nutritionApi,
  i18n,
  notifications,
  units,
  water,
  getSolverResult: () => solver.lastResult,
  getSolverAllowed: () => solver.allowedFertilizers,
  getSolverUrea: () => solver.ureaAsNh4,
  getSolverRecipe: () => solver.resultRecipe,
  saveSnapshot: snapshotStore.save,
  stageSnapshot: snapshotStore.stage,
  getStockSettings: () => stocks?.attachment || null,
  onRecipeApplied(recipe) {
    stocks?.load(recipe.stock_solution || null);
    if (shell?.isActive("stocks")) shell.show("fertilizers");
  },
  onResultStateChange(current) {
    if (!current) stocks?.invalidate();
    else stocks?.refreshBatch();
  },
  onCalculation(data) {
    shell.updateLiveResult(data);
    dashboard?.onCalculation(data);
  },
  onShowCalculator: () => shell.show("fertilizers"),
});

const preparation = createNutritionPreparation({
  api: nutritionApi, i18n, units, notifications,
  source: createPreparationSourceV1({
    api: nutritionApi, i18n, notifications, calculator, solver, water, snapshotStore,
    getEditor: () => editor, getShell: () => shell,
  }),
  getShell: () => shell,
});
stocks = preparation.stocks;
const preparationDraft = preparationDraftV1(stocks);

const { restoreSolverHistorySetup, applyRecipeProfile, applyNutrientSolutionProfile, buildTargetProfile } = createNutritionProfileState({
  i18n, units, water, solver, calculator, stocks: preparationDraft, getShell: () => shell,
});

history = createHistoryController({
  api: nutritionApi,
  i18n,
  notifications,
  units,
  onRestore: restoreSolverHistorySetup,
  onEntriesChange: entries => dashboard?.onHistory(entries),
});

editor = createEditorController({
  api: nutritionApi,
  i18n,
  notifications,
  isActive: () => shell?.isActive("editor") || false,
  onCatalogChange(fertilizers) {
    calculator.setFertilizers(fertilizers);
    solver.setFertilizers(fertilizers);
    solver.renderResults(null);
    calculator.scheduleRecalculate();
  },
});

profiles = createProfilesController({
  api: nutritionApi,
  i18n,
  notifications,
  actions: {
    applyNutrientSolution: applyNutrientSolutionProfile,
    applyRecipeProfile,
    applySolverResult: (options) => calculator.applySolverResult(options),
    buildCalculatorRecipe: (name) => calculator.buildRecipePayloadFromSelection(name),
    buildNutrientSolution: buildTargetProfile,
    buildSolverRecipe: (name) => calculator.buildRecipePayloadFromSolver(name),
    getActiveFixedAmountCount: () => solver.activeFixedAmountCount,
    hasSolverResult: () => solver.canApplyResult,
    resetSolverTargets: () => solver.resetTargets(),
  },
});

shell = createShellController({
  i18n,
  beforeViewRender(previousView) {
    if (previousView === "nutrition") nutritionOverview?.leaveDetail();
    if (previousView === "industrial") industrialWorkspace?.close();
    if (previousView === "settings") settingsOverview?.leaveDetail();
  },
  onViewChange(nextView, previousView, detail) {
    dashboard?.onView(nextView, previousView);
    if(!startupControllersReady)return;
    if (nextView === "climate") document.dispatchEvent(new window.Event(climateNavigationEvents.overviewOpen));
    if (previousView === "editor") editor.deactivate();
    const nextNutrition = nextView === "solver" || nextView === "nutrition";
    if ((previousView === "solver" || previousView === "nutrition") && !nextNutrition) solver.deactivate();
    // Rebuild profile/filter options only when their actual mode changes.
    if (nextNutrition !== (previousView === "solver" || previousView === "nutrition")) {
      profiles.setMode(nextNutrition ? "solver" : "calculator");
    }
    if (nextView === "editor") editor.activate();
    if (nextNutrition) solver.activate();
    if (nextView === "nutrition") nutritionOverview?.refresh();
    if (nextView === "industrial") void openIndustrialEquipment();
    if (nextView === "fertilizers") calculator.refreshLocalized();
    if (nextView === "tissue") plantTissue?.activate();
    if (nextView === "water-lab") waterLab?.activate();
    if (nextView === "soil") scienceModules?.activateSoil();
    preparation.onViewChange(nextView, detail, previousView);
  },
  onDetailChange(view, detail) {
    if (view === "nutrition") nutritionOverview?.renderDetail(detail);
    if (view === "settings") settingsOverview?.renderDetail(detail);
    if (view === "map") landAssessment?.renderDetail(detail);
    else landAssessment?.leave();
    if (view === "climate") scienceModules?.renderClimateTab(detail);
    if (view === "water-lab") waterLab?.renderTab(detail);
    if (view === "tissue") plantTissue?.renderTab(detail);
    if (view === "soil") scienceModules?.renderSoilTab(detail);
  },
});

function refreshLocalizedUi() {
  notifications.refreshApiStatus();
  shell.refreshLocalized();
  profiles.refreshLocalized();
  water.refreshLocalized();
  waterLab?.refreshLocalized();
  editor.refreshLabelFieldNames();
  if (shell.isActive("editor")) editor.refreshLocalized();
  else if (shell.isActive("solver") || shell.isActive("nutrition")) solver.refreshLocalized();
  else if (shell.isActive("fertilizers")) calculator.refreshLocalized();
  history.refreshLocalized();
  stocks.refreshLocalized();
  nutritionOverview?.refresh();
}

settings = createSettingsController({
  units,
  i18n,
  persistPreferences: preferenceApi.persistPreferences,
  persistRecipe: nutritionRequests.persistPreferences,
  onLocaleChange: refreshLocalizedUi,
  onUnitsChange: () => { history.refreshDisplay(); stocks.refreshLocalized(); },
  clearSolverHistory: nutritionRequests.clearSolverHistory,
  onSolverHistoryChange: () => history.refresh(),
  reportError: notifications.reportError,
});

function resourceValue(result, fallback, message, errors) {
  if (result.status === "fulfilled") return result.value;
  errors.push({ error: result.reason, message });
  return fallback;
}

async function loadStartupResources() {
  const results = await Promise.allSettled([
    preferenceApi.fetchPreferenceOptions(i18n.t("errors.loadPreferenceOptions")),
    nutritionRequests.fetchSolverConfigDefinitions(i18n.t("errors.loadSolverConfig")),
    nutritionRequests.fetchFertilizerCompKeys(i18n.t("errors.loadFertilizerSchema")),
    nutritionRequests.fetchFertilizers(i18n.t("errors.loadFertilizers")),
    nutritionRequests.fetchMolarMasses(i18n.t("errors.loadMolarMasses")),
    nutritionRequests.fetchWaterProfiles(i18n.t("errors.loadWaterProfiles")),
    nutritionRequests.fetchRecipes(i18n.t("errors.loadRecipes")),
    nutritionRequests.fetchNutrientSolutions(i18n.t("errors.loadNutrientSolutions")),
    api.fetchUnitDefinitions(i18n.t("errors.loadUnitSchema")),
    api.fetchAppVersion(),
  ]);
  const errors = [];
  return {
    preferenceOptions: resourceValue(results[0], {
      defaultTheme: DEFAULT_THEME,
      defaultUiScale: DEFAULT_UI_SCALE,
      themes: [DEFAULT_THEME],
      uiScales: [...FALLBACK_UI_SCALES],
      locales: i18n.supportedLocales,
    }, i18n.t("errors.loadPreferenceOptions"), errors),
    solverConfigDefinitions: resourceValue(
      results[1],
      [...FALLBACK_SOLVER_CONFIG_DEFINITIONS],
      i18n.t("errors.loadSolverDefaults"),
      errors,
    ),
    fertilizerKeys: resourceValue(results[2], [], i18n.t("errors.loadFertilizerSchema"), errors),
    fertilizers: resourceValue(results[3], [], i18n.t("errors.loadFertilizers"), errors),
    molarMasses: resourceValue(results[4], {}, i18n.t("errors.loadMolarMasses"), errors),
    waterProfiles: resourceValue(results[5], [], i18n.t("errors.loadWaterProfiles"), errors),
    recipes: resourceValue(results[6], [], i18n.t("errors.loadRecipes"), errors),
    solutions: resourceValue(results[7], [], i18n.t("errors.loadNutrientSolutions"), errors),
    unitDefinitions: resourceValue(results[8], {
      volumeUnits: [...FALLBACK_VOLUME_UNITS],
      massUnits: [...FALLBACK_MASS_UNITS],
      liquidVolumeUnits: [...FALLBACK_LIQUID_VOLUME_UNITS],
    }, i18n.t("errors.loadUnitSchema"), errors),
    appVersion: results[9].status === "fulfilled" ? results[9].value : "",
    errors,
  };
}

async function fetchInitialWater(preferences) {
  const preferred = preferences.last_water_profile || "default.yml";
  try {
    return { filename: preferred.endsWith(".yml") ? preferred : preferred + ".yml",
      profile: await water.loadProfile(preferred) };
  } catch {
    return { filename: "default.yml", profile: await water.loadProfile("default") };
  }
}

const startupSurfaces = [document.querySelector(".app-shell"), document.getElementById("mobileAppNavigation"), document.getElementById("mobileSharedHeader")];

function showStartupDashboard() {
  i18n.applyDomTranslations();
  for (const surface of startupSurfaces) {
    surface.inert = false;
    surface.setAttribute("aria-busy", "true");
    surface.hidden = false;
  }
  document.querySelector("#appStartup strong").textContent = i18n.t("status.loadingData");
  document.documentElement.dataset.startupPreview = "";
  document.addEventListener("click", queueStartupControl, true);
}
function queueStartupControl(event) {
  const control=event.target.closest("button, a, [data-dashboard-route], [role=button]");
  if(!control||!startupSurfaces.some(surface=>surface.contains(control)))return;
  if(["home","modules","search"].includes(control.dataset.dashboardRoute)||["dashboard","modules"].includes(control.dataset.shellView)){
    startupQueuedControl=null;return;
  }
  event.preventDefault();event.stopImmediatePropagation();
  startupQueuedControl=control;
  document.querySelector("#appStartup strong").textContent=i18n.t("status.loadingData");
}

function finishStartupDashboard() {
  for (const surface of startupSurfaces) {
    surface.hidden = false;
    surface.inert = false;
    surface.removeAttribute("aria-busy");
  }
  document.documentElement.removeAttribute("data-startup-preview");
  document.documentElement.removeAttribute("data-booting");
  document.removeEventListener("click",queueStartupControl,true);
  const pending=startupQueuedControl;startupQueuedControl=null;
  if(startupControllersReady&&pending?.isConnected)window.requestAnimationFrame(()=>pending.click());
}

async function init() {
  notifications.setApiStatus(i18n.t("status.loadingData"), "loading");
  landAssessment = mountLandAssessment({ i18n, shell, api: readApi });
  dashboard = mountDashboard({
    api: readApi, i18n, shell,
    localeControlId: preferenceIds.locale,
    mountAtlas: onSelection => mountMobileAtlas({ i18n, landAssessment, onSelection }),
    readAtlasSelection: () => landAssessment.atlasSelection(),
    onAtlasSoil: id => scienceModules?.selectAtlasField(id),
  });
  shell.mount();
  showStartupDashboard();
  const preferencesRequest = Promise.all([preferenceApi.loadPreferences(), nutritionRequests.loadPreferences()]).then(([display, recipe]) => ({ ...display, ...recipe }));
  const resourcesRequest = loadStartupResources();
  const snapshotRequest = snapshotStore.restore().then(
    snapshot => ({ snapshot }),
    error => ({ error }),
  );
  // A fresh or reset workspace can fetch its defaults while the banks load.
  const defaultsRequest = snapshotRequest.then(result => {
    if (result.snapshot) return null;
    return Promise.allSettled([
      preferencesRequest.then(fetchInitialWater),
      nutritionRequests.fetchDefaultRecipe(i18n.t("errors.loadDefaultRecipe")),
    ]);
  });
  const [preferences, resources] = await Promise.all([preferencesRequest, resourcesRequest]);
  resources.errors.forEach(({ error, message }) => notifications.reportError(error, message));

  i18n.configureSupportedLocales(resources.preferenceOptions.locales);
  settings.mount(preferences, resources.unitDefinitions, resources.preferenceOptions);
  water.setResources({ profiles: resources.waterProfiles, masses: resources.molarMasses });
  water.mount();
  document.querySelector("#waterContinueToSolver").addEventListener("click", () => {
    if (water.osmosisPercent === null) {
      document.querySelector("#osmosisPercent").focus();
      return;
    }
    shell.show("solver");
  });
  calculator.mount();
  preparation.mount();
  calculator.setFertilizers(resources.fertilizers);
  solver.setFertilizers(resources.fertilizers, { persist: false });
  solver.mount({ configDefinitions: resources.solverConfigDefinitions, config: preferences.solver_config || {} });
  editor.setData(resources.fertilizers, resources.fertilizerKeys);
  editor.mount();
  profiles.setFavorites(preferences);
  profiles.setProfiles({ recipeProfiles: resources.recipes, solutions: resources.solutions });
  profiles.mount();
  nutritionOverview = mountNutritionOverview({ i18n, shell, solver, water, stocks: preparationDraft, profiles, editor, units, notifications, history });
  document.getElementById("appVersion").textContent=resources.appVersion ? "v"+resources.appVersion : "";
  settingsOverview = mountSettingsOverview({ i18n, shell, api: readApi, settings });
  history.mount();
  waterLab = mountWaterLab({ api: scienceApi, i18n, onReport: dashboard.onWaterLab,
    onNavigate: detail => shell.show("water-lab", { detail, scroll: false }),
    onBack: () => shell.back(),
  });
  scienceModules = mountScienceModules({ api: scienceApi, i18n, onClimateReading: dashboard.onReading, onClimateProfiles: dashboard.onClimateProfiles, onSoilReport: dashboard.onSoil, onSoilNavigate: (detail, options) => shell.show("soil", { detail, ...options }), onSoilBack: () => shell.back("soil"), onClimateNavigate: (detail, options) => shell.show("climate", { detail, ...options }), onClimateBack: () => shell.back("climate") });
  plantTissue = mountPlantTissue({ api: scienceApi, i18n, onDiagnosis: dashboard.onTissue, onNavigate: detail => shell.show("tissue", { detail, scroll: false }), onBack: () => shell.back("tissue") });
  const migrationMessage = i18n.t("catalogue.migrationFailed");
  const reportMigrationError = (error) => {
    resources.errors.push({ error, message: migrationMessage });
    notifications.reportError(error, migrationMessage);
  };
  try { migrateStoredSelections(resources.fertilizers); }
  catch (error) { reportMigrationError(error); }
  solver.setAllowedContext("global");

  const { snapshot, error } = await snapshotRequest;
  if (error) {
    reportMigrationError(error);
    if (!window.confirm(i18n.t("catalogue.recoverSnapshot"))) {
      notifications.finishStartup(resources.errors);
      return;
    }
    try { await snapshotStore.recover(); }
    catch (recoveryError) {
      reportMigrationError(recoveryError);
      notifications.finishStartup(resources.errors);
      return;
    }
  }
  if (snapshot) {
    water.restoreSnapshot(snapshot);
    units.setLiters(snapshot.liters || DEFAULT_LITERS, {
      scaleBatch: false,
      recalculate: false,
      invalidateSolver: false,
    });
    calculator.applyRecipe({
      fertilizers: snapshot.fertilizers || [],
      urea_as_nh4: snapshot.urea_as_nh4,
      stock_solution: snapshot.stock_solution,
      inventory_uncertainty: snapshot.inventory_uncertainty,
      solution_chemistry: snapshot.solution_chemistry,
      ph_adjuster_names: snapshot.ph_adjuster_names,
    }, { applyLiters: false });
  } else {
    const [source, recipe] = await defaultsRequest;
    if (source.status === "fulfilled") {
      water.setSelectedProfile(source.value.filename);
      water.applyProfile(source.value.profile);
    } else {
      const message = i18n.t("errors.loadWaterProfile");
      resources.errors.push({ error: source.reason, message });
      notifications.reportError(source.reason, message);
      water.renderTable();
    }
    if (recipe.status === "fulfilled") {
      calculator.applyRecipe(recipe.value, { applyLiters: false });
    } else {
      resources.errors.push({ error: recipe.reason, message: i18n.t("errors.loadDefaultRecipe") });
      notifications.reportError(recipe.reason, i18n.t("errors.loadDefaultRecipe"));
      calculator.refreshLocalized();
      notifications.finishStartup(resources.errors);
      return;
    }
  }

  // Inputs and controllers are ready. The initial result can arrive while the
  // user navigates. The calculator already discards results for edited inputs.
  mountSolarCalendar(i18n);
  calculator.enableDraftPersistence();
  startupControllersReady=true;
  finishStartupDashboard();
  try {
    await calculator.calculateAndRender();
  } catch (error) {
    resources.errors.push({ error, message: i18n.t("errors.calculateFailed") });
    notifications.reportError(error, i18n.t("errors.calculateFailed"));
  }
  notifications.finishStartup(resources.errors);
}

init().catch((error) => {
  notifications.reportError(error, i18n.t("errors.unknown"));
  notifications.setApiStatus(i18n.t("status.dataIncomplete"), "error");
}).finally(finishStartupDashboard);
