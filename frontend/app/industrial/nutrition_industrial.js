import { preparationClientV1 } from "./preparation_request_v1.js";
import { renderAcidSolverReview } from "./acid_report_view.js";

// One stock controller for manual preparation, equipment and read-only lab review.
// Entering the overview never applies a solver result or authorizes injection.
export function createNutritionIndustrial({
  api, i18n, units, notifications, source, createStocksController,
  getShell, startRecipe,
}) {
  if (source?.schemaVersion !== 1) throw new TypeError("Expected preparation source v1");
  let acidReportForReview = null;
  let labIndustrialReview = null;
  const acidSolverReview = document.getElementById("solverAcidSimulationReview");

  function renderAcidReview() {
    if (!acidReportForReview) return;
    renderAcidSolverReview(acidSolverReview, acidReportForReview, i18n.t);
    acidSolverReview.hidden = false;
  }

  const stocks = createStocksController({
    api: preparationClientV1(api, source, i18n.t), i18n, units, notifications,
    onReviewAcidReport(review) {
      acidReportForReview = review;
      renderAcidReview();
      getShell().show("solver", { scroll: false });
      acidSolverReview.focus();
      acidSolverReview.scrollIntoView({ block: "nearest" });
    },
    onApplyAcidDoses: source.onApplyAcidDoses,
    getRecipe: source.getRecipe,
    getTargets: source.getTargets,
    getWater: source.getWater,
    onDisplayResult(result) {
      source.display(result);
      document.querySelector("#stockSidebarLabel").textContent = result ? i18n.t("stock.expected") : "";
    },
    onSettingsChange: source.onSettingsChange,
    onClose: () => getShell().show(fromNutrition ? "nutrition" : "fertilizers"),
    onNavigate: view => view === "nutrition" ? startRecipe() : getShell().show(view),
  });

  async function openLabIndustrialReview() {
    try {
      const text = await source.labReview();
      if (!text) return;
      labIndustrialReview = text;
      getShell().show("stocks", { detail: "lab-review" });
    } catch (error) {
      notifications.reportError(error, i18n.t("errors.copyFailed"));
    }
  }

  async function openSolverStocks() {
    try {
      if (await source.prepare()) getShell().show("stocks");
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
