import { createStocksController } from "./stocks.js";
import { preparationClientV1 } from "./preparation_request_v1.js";
import { nutritionSourceWaterFields } from "./water_v1.js";

// The explicitly confirmed acid plan replaces earlier pH-adjuster doses only.
export function replaceAcidAdjusters(allowed, fixed, previousRoles, doses) {
  const previous = new Set(previousRoles);
  const roles = Object.keys(doses);
  return {
    allowed: [...new Set([...allowed.filter(name => !previous.has(name)), ...roles])],
    fixed: { ...Object.fromEntries(Object.entries(fixed).filter(([name]) => !previous.has(name))), ...doses },
    roles,
  };
}

// Only Nutrition holds references to its mutable controllers.
export function createPreparationSourceV1({
  api, i18n, notifications, calculator, solver, water, snapshotStore, getEditor, getShell,
}) {
  const copy = value => value == null ? value : JSON.parse(JSON.stringify(value, (_, item) => {
    if (typeof item === "number" && !Number.isFinite(item)) throw new TypeError("Invalid preparation input");
    return item;
  }));
  return Object.freeze({
    schemaVersion: 1,
    getRecipe: () => calculator.currentRequest,
    getTargets: () => copy(solver.targets),
    getWater: () => copy(nutritionSourceWaterFields(water, { osmosis: "draft" })),
    display(result) {
      const shown = result ? copy(result) : calculator.lastCalculation;
      if (shown) water.renderCalculation(shown);
      else water.renderEmptyCalculation();
    },
    async prepare() {
      if (!calculator.applySolverResult({ switchToCalculator: true })) return false;
      const result = await calculator.calculateAndRender();
      return Boolean(result && result === calculator.lastCalculation && calculator.currentRequest);
    },
    async labReview() {
      const result = solver.lastResult;
      if (!solver.canReviewLabResult) return null;
      const text = await solver.buildPrintableReport({ farmerReport: true });
      return result === solver.lastResult && solver.canReviewLabResult ? text : null;
    },
    async onApplyAcidDoses(doses, isCurrent, stockSettings) {
      doses = copy(doses);
      stockSettings = copy(stockSettings);
      if (!doses || Array.isArray(doses) || typeof doses !== "object" ||
          Object.entries(doses).some(([name, value]) => !name.trim() || !Number.isFinite(value) || value < 0)) {
        throw new RangeError(i18n.t("calculator.invalidDose"));
      }
      const fertilizers = await api.fetchFertilizers(i18n.t("errors.loadFertilizers"));
      if (!isCurrent()) return;
      calculator.setFertilizers(fertilizers);
      solver.setFertilizers(fertilizers);
      getEditor().setData(fertilizers);
      const next = replaceAcidAdjusters(solver.allowedFertilizers, solver.fixedGrams, solver.phAdjusterNames, doses);
      solver.setAllowedFertilizers(next.allowed, "replace");
      solver.setFixedGrams(next.fixed);
      solver.setPhAdjusters(next.roles);
      getShell().show("solver");
      if (Object.values(solver.targets).some(value => Number.isFinite(value) && value > 0)) {
        const assignments = { ...stockSettings.assignments, ...Object.fromEntries(next.roles.map(name => [name, "separate"])) };
        await solver.runSolve({ allowAutoApply: false, stockSettings: { ...stockSettings, assignments } });
      }
    },
    onSettingsChange: ({ valid = true } = {}) => {
      solver.invalidateRecommendation();
      if (!valid || water.osmosisPercent === null) return;
      try {
        const snapshot = calculator.buildSolutionSnapshot();
        snapshotStore.stage(snapshot);
        void snapshotStore.save(snapshot)
          .catch(error => notifications.reportError(error, i18n.t("errors.saveFailed")));
      } catch (error) {
        notifications.reportError(error, i18n.t("errors.saveFailed"));
      }
    },
  });
}

// Scientific preparation owns its own state and never initializes equipment.
export function preparationDraftV1(controller) {
  return Object.freeze({
    get attachment() { return controller.attachment; },
    load: value => controller.load(value),
    manualSetupNodes: action => controller.manualSetupNodes(action),
    mountManualPreparation: host => controller.mountManualPreparation(host),
    mountFarmerLiquidView: action => controller.mountFarmerLiquidView(action),
  });
}

export function createNutritionPreparation({ api, i18n, units, notifications, source, getShell }) {
  if (source?.schemaVersion !== 1) throw new TypeError("Expected preparation source v1");
  let fromNutrition = false;
  const stocks = createStocksController({
    api: preparationClientV1(api, source, i18n.t), i18n, units, notifications,
    onApplyAcidDoses: source.onApplyAcidDoses,
    getRecipe: source.getRecipe, getTargets: source.getTargets, getWater: source.getWater,
    onDisplayResult(result) {
      source.display(result);
      document.querySelector("#stockSidebarLabel").textContent = result ? i18n.t("stock.expected") : "";
    },
    onSettingsChange: source.onSettingsChange,
    onClose: () => getShell().show(fromNutrition ? "nutrition" : "fertilizers"),
    onNavigate: view => getShell().show(view),
  });
  async function openSolverStocks() {
    try { if (await source.prepare()) getShell().show("stocks"); }
    catch (error) { notifications.reportError(error, i18n.t("stock.failed")); }
  }
  function onViewChange(nextView, detail, previousView) {
    if (nextView === "stocks" && previousView !== "stocks") fromNutrition = previousView === "nutrition";
    const active = nextView === "stocks";
    stocks.setActive(active);
    if (active) void stocks.open(); else stocks.close();
  }
  function mount() {
    stocks.mount();
    document.querySelector("#makeSolverStocks").addEventListener("click", openSolverStocks);
  }
  return { stocks, mount, onViewChange, openSolverStocks };
}
