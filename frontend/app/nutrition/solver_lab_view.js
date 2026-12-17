import { createTextElement } from "../dom.js";
import { formatScaleFactor } from "../formatting.js";


export function createSolverLabView(t, getLocale, onWueChange = () => {}, readers = {}) {
  // Release lock: laboratory contribution remains unavailable until validated.
  const contributionEnabled = false;
  const { tissueDraftV1 = () => null, tissueLinesV1 = () => [], soilLinesV1 = () => [] } = readers;
  let tissueContext = null;
  const tissueContextPanel = document.querySelector("#solverTissueContext");
  const tissueContextRows = document.querySelector("#solverTissueContextRows");

  const wueDraft = () => tissueDraftV1(tissueContext);

  function renderTissueContext() {
    if (!tissueContextPanel || !tissueContextRows) return;
    tissueContextPanel.hidden = !tissueContext;
    tissueContextRows.replaceChildren();
    if (!tissueContext) return;
    for (const line of tissueLinesV1(tissueContext, t)) {
      tissueContextRows.append(createTextElement("p", line));
    }
  }

  function setTissueContext(context) {
    const previous = tissueContext;
    tissueContext = contributionEnabled && context ? JSON.parse(JSON.stringify(context)) : null;
    renderTissueContext();
    if (previous || tissueContext) onWueChange();
  }

  let soilContext = null;
  function renderSoilContext() {
    const panel = document.querySelector("#solverSoilContext");
    const rows = document.querySelector("#solverSoilContextRows");
    if (!panel || !rows) return;
    panel.hidden = !soilContext;
    rows.replaceChildren();
    if (!soilContext) return;
    for (const line of soilLinesV1(soilContext, getLocale)) {
      rows.append(createTextElement("p", line));
    }
  }

  function setSoilContext(context) {
    const previous = soilContext;
    soilContext = contributionEnabled && context ? JSON.parse(JSON.stringify(context)) : null;
    renderSoilContext();
    if (previous || soilContext) onWueChange();
  }
  function labPayload() {
    const soil = soilContext?.input;
    const tissue = tissueContext?.mode === "diagnosis" ? tissueContext.input : null;
    return soil || tissue ? { lab_context: { ...(soil ? { soil } : {}), ...(tissue ? { tissue, tissue_priority: tissueContext.priority ?? 1 } : {}) } } : {};
  }
  function reportText({ farmerReport = false } = {}) {
    const sections = [];
    if (soilContext) sections.push([t("contextTools.soil"), t("science.soilCaution"), ...soilLinesV1(soilContext, getLocale)].join("\n"));
    if (tissueContext) {
      const rows = tissueLinesV1(tissueContext, t);
      if (farmerReport && tissueContext.mode !== "diagnosis") rows.shift();
      sections.push([t("contextTools.tissue"), t("tissue.linkHint"), ...rows].join("\n"));
    }
    return sections.join("\n\n");
  }
  return {
    render() { renderTissueContext(); renderSoilContext(); },
    reportText,
    labPayload,
    wueDraft,
    renderTargetScale(value, down, up, factor) {
      const draft = Boolean(wueDraft());
      if (value) value.textContent = formatScaleFactor(draft ? 1 : factor);
      if (down) down.disabled = draft;
      if (up) up.disabled = draft;
    },
    actions: { setTissueContext, setSoilContext },
  };
}
