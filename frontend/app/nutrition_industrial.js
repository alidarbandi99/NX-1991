import { renderAcidSolverReview } from "./acid_report_view.js";
import { replaceAcidAdjusters } from "./stock_acid_view.js";

// One stock controller for manual preparation, equipment and read-only lab review.
// Entering the overview never applies a solver result or authorizes injection.
export function createNutritionIndustrial({
  api, i18n, units, notifications, calculator, solver, water, snapshotStore, createStocksController,
  getShell, getEditor, startRecipe,
}) {
  let acidReportForReview = null;
  let labIndustrialReview = null;
  const acidSolverReview = document.getElementById("solverAcidSimulationReview");

  function renderAcidReview() {
    if (!acidReportForReview) return;
    renderAcidSolverReview(acidSolverReview, acidReportForReview, i18n.t);
    acidSolverReview.hidden = false;
  }

  const stocks = createStocksController({
    api, i18n, units, notifications,
    onReviewAcidReport(review) {
      acidReportForReview = review;
      renderAcidReview();
      getShell().show("solver", { scroll: false });
      acidSolverReview.focus();
      acidSolverReview.scrollIntoView({ block: "nearest" });
    },
    async onApplyAcidDoses(doses, isCurrent, stockSettings) {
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
    getRecipe: () => calculator.currentRequest,
    getTargets: () => solver.targets,
    getWater: () => ({
      mg_per_l: water.buildWaterPayload(),
      ro_mg_per_l: water.buildRoPayload?.() ?? undefined,
      osmosis_percent: water.osmosisPercent,
    }),
    onDisplayResult(result) {
      const shown = result || calculator.lastCalculation;
      if (shown) water.renderCalculation(shown);
      else water.renderEmptyCalculation();
      document.querySelector("#stockSidebarLabel").textContent = result ? i18n.t("stock.expected") : "";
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
    onClose: () => getShell().show(fromNutrition ? "nutrition" : "fertilizers"),
    onNavigate: view => view === "nutrition" ? startRecipe() : getShell().show(view),
  });

  async function openLabIndustrialReview() {
    const result = solver.lastResult;
    if (!solver.canReviewLabResult) return;
    try {
      const text = await solver.buildPrintableReport({ farmerReport: true });
      if (!text || result !== solver.lastResult || !solver.canReviewLabResult) return;
      labIndustrialReview = text;
      getShell().show("stocks", { detail: "lab-review" });
    } catch (error) {
      notifications.reportError(error, i18n.t("errors.copyFailed"));
    }
  }

  async function openSolverStocks() {
    if (!calculator.applySolverResult({ switchToCalculator: true })) return;
    try {
      if (await calculator.calculateAndRender()) getShell().show("stocks");
    } catch (error) { notifications.reportError(error, i18n.t("stock.failed")); }
  }

  let fromNutrition = false;
  function onViewChange(nextView, detail, previousView) {
    if (nextView === "stocks" && previousView !== "stocks") fromNutrition = previousView === "nutrition";
    const normalStocks = nextView === "stocks" && detail !== "lab-review";
    stocks.setActive(normalStocks);
    if (normalStocks) stocks.open();
    else stocks.close();
  }
  function onDetailChange(view, detail) {
    if (view === "stocks" && detail === "lab-review") stocks.openLabReview(labIndustrialReview);
    else if (view === "stocks" && stocks.isLabReview) {
      stocks.close();
      stocks.setActive(true);
      stocks.open();
    }
  }
  function mount() {
    stocks.mount();
    document.querySelector("#makeSolverStocks").addEventListener("click", openSolverStocks);
    document.querySelector("#reviewSolverLabIndustrial").addEventListener("click", openLabIndustrialReview);
  }
  return { stocks, mount, onViewChange, onDetailChange, renderAcidReview, openLabIndustrialReview, openSolverStocks };
}
