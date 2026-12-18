import { qs } from "../dom.js";
import { bindTabNavigation } from "../gestures.js";
import { createNutritionProfileState } from "./nutrition_profile_state.js";
import * as nutritionRequests from "./api_v1.js";
import { createCalculatorController } from "./calculator.js";
import { createEditorController } from "./editor.js";
import { createHistoryController } from "./history.js";
import { createProfilesController } from "./profiles.js";
import { createSolverController } from "./solver.js";
import { FALLBACK_SOLVER_CONFIG_DEFINITIONS } from "./constants.js";
import { mountNutritionOverview } from "./nutrition_overview.js";
import { createPreparationSourceV1, createNutritionPreparation, preparationDraftV1 } from "./preparation_v1.js";
import { createBrowserSnapshotStore, migrateStoredSelections } from "./browser_catalogue_storage.js";
import { createRecipeUnits, bindRecipePreferences } from "./recipe_units.js";
import { createWaterController } from "./water.js";
import { normalizeNutritionDetail } from "./nutrition_routes.js";
import { DEFAULT_LITERS } from "./constants.js";
import { localTime } from "../civil_day.js";

function recipeNotifications(shared) {
  const copySolverStatus = qs("#copySolverResultsStatus");
  const copyCalculatorStatus = qs("#copyCalculatorResultsStatus");
  const copyCalculatorButton = qs("#copyCalculatorResults");
  const solverApplyStatus = qs("#solverApplyStatus");
  let solverTimer;
  let calculatorTimer;
  let applyTimer;

  function timedStatus(element, message, timeout, timer, setTimer) {
    if (!element) return;
    element.textContent = message;
    if (timer) window.clearTimeout(timer);
    if (!message) {
      setTimer(undefined);
      return;
    }
    setTimer(window.setTimeout(() => {
      element.textContent = "";
      setTimer(undefined);
    }, timeout));
  }

  function setCopySolverStatus(message) {
    timedStatus(copySolverStatus, message, 2000, solverTimer, (value) => { solverTimer = value; });
  }
  function setCopyCalculatorStatus(message) {
    timedStatus(
      copyCalculatorStatus,
      message,
      2000,
      calculatorTimer,
      (value) => { calculatorTimer = value; },
    );
  }
  function setSolverApplyStatus(message) {
    timedStatus(solverApplyStatus, message, 2400, applyTimer, (value) => { applyTimer = value; });
  }

  function setCalculatorResultCurrent(isCurrent) {
    if (copyCalculatorButton) copyCalculatorButton.disabled = !isCurrent;
    if (!isCurrent) setCopyCalculatorStatus("");
  }

  return {
    ...shared,
    setCalculatorResultCurrent,
    setCopyCalculatorStatus,
    setCopySolverStatus,
    setSolverApplyStatus,
  };
}

export function register({ display, shell, notifications: shared, i18n }) {
  const notifications = recipeNotifications(shared);
  let renderRecipePreferences, lastCalculation, ready = false;
  const liveLastCalc = document.getElementById("liveLastCalc");
  function updateLiveResult(data = lastCalculation) {
    lastCalculation = data;
    if (!liveLastCalc) return;
    liveLastCalc.textContent = data
      ? i18n.t("status.updatedAt", { time: localTime(new Date(), i18n.getLocale()) })
      : i18n.t("status.noCalculation");
  }

  const snapshotStore = createBrowserSnapshotStore({
    convert: (snapshot) => nutritionRequests.migrateBrowserReferences(snapshot, i18n.t("catalogue.migrationFailed")),
    migrateStock: (stock) => nutritionRequests.migrateStockSettings(stock, i18n.t("stock.migrationFailed")),
  });
  let calculator;
  let editor;
  let history;
  let profiles;
  let nutritionOverview, solver, stocks, water;
  const units = createRecipeUnits(display, {
    onRecipeVolumeChange(updates) {
      history?.refreshDisplay();
      stocks?.refreshLocalized();
      nutritionRequests.persistPreferences(updates).catch(error => notifications.reportError(error, i18n.t("errors.saveFailed")));
    },
    onLitersChange({ previousLiters, nextLiters, scaleBatch, recalculate, invalidateSolver }) {
      if (scaleBatch && previousLiters > 0 && previousLiters !== nextLiters) {
        calculator.scaleBatch(previousLiters, nextLiters);
        solver.scaleFixedAmounts(previousLiters, nextLiters);
        stocks?.onBatchVolumeChange();
      }
      if (invalidateSolver) solver.renderResults(null);
      if (recalculate) calculator.scheduleRecalculate();
      renderRecipePreferences?.();
    },
    onDoseUnitsChange() {
      if (!ready) return;
      calculator.refreshDoseUnits();
      solver.refreshDoseUnits();
      history?.refreshDisplay();
      stocks?.refreshLocalized();
    },
  });

  water = createWaterController({
    api: nutritionRequests,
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
    api: nutritionRequests,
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
    api: nutritionRequests,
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
      updateLiveResult(data);
    },
    onShowCalculator: () => shell.show("fertilizers"),
  });

  const preparation = createNutritionPreparation({
    api: nutritionRequests, i18n, units, notifications,
    source: createPreparationSourceV1({
      api: nutritionRequests, i18n, notifications, calculator, solver, water, snapshotStore,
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
    api: nutritionRequests,
    i18n,
    notifications,
    units,
    onRestore: restoreSolverHistorySetup,
  });

  editor = createEditorController({
    api: nutritionRequests,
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
    api: nutritionRequests,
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

  function refreshLocalizedUi() {
    updateLiveResult();
    renderRecipePreferences?.();
    profiles.refreshLocalized();
    water.refreshLocalized();
    editor.refreshLabelFieldNames();
    if (shell.isActive("editor")) editor.refreshLocalized();
    else if (shell.isActive("solver") || shell.isActive("nutrition")) solver.refreshLocalized();
    else if (shell.isActive("fertilizers")) calculator.refreshLocalized();
    history.refreshLocalized();
    stocks.refreshLocalized();
    nutritionOverview?.refresh();
  }

  function resourceValue(result, fallback, message, errors) {
    if (result.status === "fulfilled") return result.value;
    errors.push({ error: result.reason, message });
    return fallback;
  }

  async function loadStartupResources() {
    const results = await Promise.allSettled([
      nutritionRequests.fetchSolverConfigDefinitions(i18n.t("errors.loadSolverConfig")),
      nutritionRequests.fetchFertilizerCompKeys(i18n.t("errors.loadFertilizerSchema")),
      nutritionRequests.fetchFertilizers(i18n.t("errors.loadFertilizers")),
      nutritionRequests.fetchMolarMasses(i18n.t("errors.loadMolarMasses")),
      nutritionRequests.fetchWaterProfiles(i18n.t("errors.loadWaterProfiles")),
      nutritionRequests.fetchRecipes(i18n.t("errors.loadRecipes")),
      nutritionRequests.fetchNutrientSolutions(i18n.t("errors.loadNutrientSolutions")),
    ]);
    const errors = [];
    return {
      solverConfigDefinitions: resourceValue(
        results[0],
        [...FALLBACK_SOLVER_CONFIG_DEFINITIONS],
        i18n.t("errors.loadSolverDefaults"),
        errors,
      ),
      fertilizerKeys: resourceValue(results[1], [], i18n.t("errors.loadFertilizerSchema"), errors),
      fertilizers: resourceValue(results[2], [], i18n.t("errors.loadFertilizers"), errors),
      molarMasses: resourceValue(results[3], {}, i18n.t("errors.loadMolarMasses"), errors),
      waterProfiles: resourceValue(results[4], [], i18n.t("errors.loadWaterProfiles"), errors),
      recipes: resourceValue(results[5], [], i18n.t("errors.loadRecipes"), errors),
      solutions: resourceValue(results[6], [], i18n.t("errors.loadNutrientSolutions"), errors),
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

  async function start() {
    const preferencesRequest = nutritionRequests.loadPreferences();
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

    renderRecipePreferences = bindRecipePreferences({
      units, i18n, preferences, persistRecipe: nutritionRequests.persistPreferences,
      clearSolverHistory: nutritionRequests.clearSolverHistory, onSolverHistoryChange: () => history.refresh(),
      reportError: notifications.reportError,
    });
    display.onChange(key => {
      if (key === "volume_unit") {
        renderRecipePreferences();
        history.refreshDisplay();
        stocks.refreshLocalized();
      }
    });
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
    nutritionOverview = mountNutritionOverview({ i18n, shell, solver, water, stocks: preparationDraft, openSolverStocks: preparation.openSolverStocks, profiles, editor, units, notifications, history });
    history.mount();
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
        return resources.errors;
      }
      try { await snapshotStore.recover(); }
      catch (recoveryError) {
        reportMigrationError(recoveryError);
        return resources.errors;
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
        return resources.errors;
      }
    }

    // Inputs and controllers are ready. The initial result can arrive while the
    // user navigates. The calculator already discards results for edited inputs.
    calculator.enableDraftPersistence();
    ready = true;
    i18n.onLocaleChange(refreshLocalizedUi);
    try {
      await calculator.calculateAndRender();
    } catch (error) {
      resources.errors.push({ error, message: i18n.t("errors.calculateFailed") });
      notifications.reportError(error, i18n.t("errors.calculateFailed"));
    }
    return resources.errors;
  }

  bindTabNavigation(qs("#summaryViewToggle"), "[data-summary-view]");
  if (window.matchMedia("(max-width: 640px)").matches) qs("#liveMetricsPane").open = false;
  return {
    layout(mode) {
      for (const [id, modes] of [
        ["calculatorMode", ["calculator", "stocks"]], ["solverMode", ["solver"]],
        ["nutritionOverview", ["nutrition"]], ["fertilizerEditorMode", ["editor"]],
        ["waterSection", ["water"]], ["profileSection", ["calculator", "solver", "stocks"]],
      ]) qs("#" + id)?.classList.toggle("is-hidden", !modes.includes(mode));
    },
    routes: {
      fertilizers: ["calculator", "fertilizers", null, { tab: "solver" }], stocks: ["stocks", "stocks", ["overview"], { tab: "solver" }],
      water: ["water", "water"], solver: ["solver", "profile", null, { tab: "solver" }], editor: ["editor", "editor"],
      nutrition: ["nutrition", "nutrition", normalizeNutritionDetail, { label: "home.nutrition", tab: "solver", top: true }],
    },
    start,
    leave(view) { if (view === "nutrition") nutritionOverview?.leaveDetail(); },
    view(nextView, previousView, detail) {
      if (!ready) return;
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
      if (nextView === "fertilizers") calculator.refreshLocalized();
      preparation.onViewChange(nextView, detail, previousView);
    },
    detail(view, key) {
      if (view === "nutrition") nutritionOverview?.renderDetail(key);
      updateLiveResult();
    },
  };
}
