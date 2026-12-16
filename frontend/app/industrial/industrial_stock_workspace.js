import { createLatestRequestGate } from "../../request_gate.js";
import { createInjectionDraftView } from "./injection_draft_view.js";
import { createSensorMonitorView } from "./sensor_monitor_view.js";
import { mountIndustrialOverview } from "./industrial_overview.js";

// Own the industrial view lifecycle and its independent request gate.
// The stock controller remains the sole owner of the accepted preparation plan.
export function createIndustrialStockWorkspace({ api, t, i18n, notifications, panel, onNavigate, getPlan, isCurrent, getRecipe, getSettings, getChemistryEnabled, getConfirmedAcidReceipt, onReviewAcidReport, textElement, injectionInput }) {
  const injectionRequests = createLatestRequestGate();
  const injectionPanel = document.createElement("details");
  injectionPanel.id = "stockInjectionPanel";
  let overview;
  const sensorMonitor = createSensorMonitorView({ api, textElement, t, getLocale: i18n.getLocale, onObservation: result => overview?.updateObservation(result) });
  const renderInjectionControls = createInjectionDraftView({ api, t, notifications, injectionPanel, injectionRequests,
    getPlan, isCurrent, getRecipe, getSettings, getChemistryEnabled, getConfirmedAcidReceipt, onReviewAcidReport, textElement, injectionInput });
  return {
    mount(output) {
      output.append(injectionPanel);
      output.before(sensorMonitor.panel);
      overview = mountIndustrialOverview({ panel, i18n, onNavigate });
    },
    invalidateDraft() {
      injectionRequests.invalidate();
      injectionPanel.replaceChildren();
    },
    updatePlan(plan) { overview?.updatePlan(plan); },
    renderDraft(preserveDraft) { renderInjectionControls(null, { preserveDraft }); },
    close() {
      overview?.resetDetail();
      sensorMonitor.stop();
      injectionRequests.invalidate();
    },
    stopMonitoring() { sensorMonitor.stop(); },
    refreshMonitoring() { sensorMonitor.refresh(); },
    refreshLocalized() { overview?.refreshLocalized(); },
  };
}
