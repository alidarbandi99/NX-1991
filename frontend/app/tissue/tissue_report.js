import { bindCopyButton } from "../notifications.js";
import { mountTransient } from "../dom.js";
import { downloadBlob, downloadText } from "../download.js";
import { textReportPdf } from "./tissue_report_pdf.js";
import { localeDirection } from "../../i18n/runtime.js";
import { numberFormatter } from "../formatting.js";
import { referenceBars, reportVisuals } from "./tissue_visuals.js";
import { renderTissueVisuals, tissueChartModel } from "./tissue_visuals.js";

export function createTissueReport({ q, t, i18n, mode, wueSelect, farmerReport, referenceLabel, cells, contextNow }) {
  function formatDiagnosticNumber(value) {
    return Number.isFinite(value) ? numberFormatter(i18n.getLocale(), { maximumFractionDigits: 6, useGrouping: false }).format(value) : "—";
  }
  function reportLine(root, value, tag = "p") {
    const node = document.createElement(tag);
    node.textContent = value;
    root.append(node);
  }
  function showBalance(root, label, balance) {
    reportLine(root, label, "h3");
    if (!balance.available) {
      reportLine(root, t(balance.reason));
      return;
    }
    if (balance.preliminary) reportLine(root, t("preliminary"));
    reportLine(root, Object.entries(balance.indices).map(([key, value]) => key + ": " + formatDiagnosticNumber(value)).join(" | "));
    reportLine(root, (label === "DRIS" ? "NBI: " : "CND D²: ") + formatDiagnosticNumber(balance.nbi ?? balance.distance_squared));
    reportLine(root, t("relativeRanking") + ": " + balance.ranking.join(" → "));
    reportLine(root, balance.source);
  }
  function renderDiagnosisRows(root, rows) {
    for (const row of rows) {
      const range = row.rule ? " (" + formatDiagnosticNumber(row.rule[1]) + "–" + formatDiagnosticNumber(row.rule[2]) + ")" : "";
      const delta = Number.isFinite(row.deviation_percent) ? " | Δ " + formatDiagnosticNumber(row.deviation_percent) + "%" : "";
      const risk = row.toxicity_screen_basis === "provisional"
        ? " | " + t("provisionalToxicity") + " > " + formatDiagnosticNumber(row.toxicity_screen_threshold)
        : "";
      const exceedance = row.toxicity_screen_exceeded && Number.isFinite(row.toxicity_exceedance_percent)
        ? " | " + t("toxicityExceedance") + " " + formatDiagnosticNumber(row.toxicity_exceedance_percent) + "%"
        : "";
      cells.get(row.element).textContent = t(row.status) + range + delta + risk + exceedance;
      const limits = row.rule ? [
        row.rule[0] == null ? "" : t("deficient") + " < " + formatDiagnosticNumber(row.rule[0]),
        t("sufficient") + " " + formatDiagnosticNumber(row.rule[1]) + "–" + formatDiagnosticNumber(row.rule[2]),
        row.rule[3] == null ? "" : t("excess") + " > " + formatDiagnosticNumber(row.rule[3]),
        row.rule[4] == null ? (risk ? risk.slice(3) : t("toxicity") + ": —") : t("toxicity") + " > " + formatDiagnosticNumber(row.rule[4]),
      ].filter(Boolean).join(" | ") : "";
      reportLine(root, row.element + ": " + formatDiagnosticNumber(row.value) + " " + row.unit + " — " + t(row.status) + delta + (limits ? " | " + limits : "") + exceedance);
    }
  }
  function renderDiagnosis(data) {
    const { diagnosisRefs, resultInput } = contextNow();
    const root = q("tissueDiagnosisReport");
    root.replaceChildren();
    reportLine(root, t("reportTitle"), "h3");
    reportLine(root, t("sampleContext"), "h4");
    const context = data.context || {};
    const selected = diagnosisRefs.find((ref) => ref.id === data.reference_id);
    reportLine(root, [selected?.label_en ? referenceLabel(selected) : [context.crop && t(context.crop), context.stage && t(context.stage), context.organ && t(context.organ)].filter(Boolean).join(" | "), data.sample_cultivar || context.cultivar].filter(Boolean).join(" | "));
    const metadata = [q("tissueDiagnosisName").value.trim(), q("tissueLabSampleId").value.trim(), q("tissueSampleDate").value, q("tissueSampleGroup").value.trim()].filter(Boolean);
    if (metadata.length) reportLine(root, metadata.join(" | "));
    if (resultInput.possible_spray_contamination) reportLine(root, t("sprayed"));
    reportLine(root, t("measuredResults"), "h4");
    renderTissueVisuals(root, data.rows, t, formatDiagnosticNumber);
    const visualModel = tissueChartModel(data.rows);
    if (visualModel.classified) reportLine(root, t("sufficientShare") + ": " + formatDiagnosticNumber(visualModel.sufficientShare) + "% (" + formatDiagnosticNumber(visualModel.counts.sufficient) + "/" + formatDiagnosticNumber(visualModel.classified) + ") — " + t("notHealthScore"));
    reportVisuals(root, [referenceBars(t("sufficient"), data.rows.filter(row => !["contamination", "methodReview"].includes(row.status)).map(row => ({
      name: row.element, value: row.value, unit: row.unit, min: row.rule?.[1], max: row.rule?.[2],
    })), formatDiagnosticNumber)]);
    renderDiagnosisRows(root, data.rows);
    if (i18n.getLocale() === "fa") {
      for (const item of data.scientific_interpretation || []) {
        reportLine(root, item.element + ": " + item.interpretation_fa + " " + item.recommendation_fa);
      }
      for (const line of data.combined_interpretation_fa || []) reportLine(root, line);
    }
    reportLine(root, t("priorityTitle"), "h3");
    const rows = new Map(data.rows.map((row) => [row.element, row]));
    for (const key of data.priorities) {
      const row = rows.get(key);
      reportLine(root, formatDiagnosticNumber(row.priority) + ". " + key + " — " + t(row.status) + " | Δ " + formatDiagnosticNumber(row.deviation) + " " + row.unit + " (" + formatDiagnosticNumber(row.deviation_percent) + "%) — " + t(row.action));
    }
    for (const row of data.rows.filter((item) => item.action === "resample")) {
      reportLine(root, row.element + " — " + t(row.action));
    }
    reportLine(root, t("noDoseInference"));
    showBalance(root, "DRIS", data.dris);
    showBalance(root, "CND", data.cnd);
    reportLine(root, t("reportSources"), "h4");
    if (data.source) reportLine(root, data.source);
    if (data.reference_id) reportLine(root, data.reference_id);
    if (selected) reportLine(root, t(selected.scope_key));
    reportLine(root, t("fieldCaution"));
    farmerReport.ready();
  }
  function renderCalculationReport(data) {
    const { wueReferences, resultInput } = contextNow();
    const root = q("tissueDiagnosisReport");
    root.replaceChildren();
    reportLine(root, t("reportTitle"), "h3");
    reportLine(root, mode.value === "tissue" ? t("scope") : t("commercial"));
    if (mode.value === "tissue") {
      reportLine(root, "WUE: " + formatDiagnosticNumber(resultInput.wue_g_dry_per_l) + " g/L");
      const ref = wueReferences.find(item => item.id === wueSelect.value);
      if (ref) reportLine(root, t(ref.context_key));
      reportLine(root, t("wueCaution"));
    }
    else reportLine(root, [formatDiagnosticNumber(resultInput.dose) + " " + resultInput.dose_unit, formatDiagnosticNumber(resultInput.volume_l) + " L", resultInput.assay_basis].join(" | "));
    reportLine(root, t("measuredResults") + " / mg/L", "h4");
    for (const [key, value] of Object.entries(data.targets_mg_per_l || {})) reportLine(root, key + ": " + formatDiagnosticNumber(value));
    reportLine(root, t("fieldCaution"));
    farmerReport.ready();
  }
  return { formatDiagnosticNumber, reportLine, renderDiagnosis, renderCalculationReport };
}

export function bindTissueOutput(q, i18n, onPdfError) {
  const root = q("tissueDiagnosisReport");
  const download = q("tissueReportDownload");
  const print = q("tissueReportPrint");
  const pdf = q("tissueReportPdf");
  let revision = 0;
  function setReady(ready) {
    revision++;
    copyButton.disabled = download.disabled = print.disabled = pdf.disabled = !ready;
  }
  pdf.addEventListener("click", async () => {
    if (pdf.disabled) return;
    const version = revision;
    const snapshot = diagnosisText(root);
    pdf.disabled = true;
    try {
      const blob = await textReportPdf(snapshot, i18n.getLocale());
      if (version === revision) downloadBlob(blob, "agrinest-nutrilab-tissue-report.pdf");
    } catch (error) { if (version === revision) onPdfError(error); }
    finally { if (version === revision) pdf.disabled = false; }
  });
  const copyButton=bindCopyButton(download,i18n,()=>diagnosisText(root),()=>revision,q("tissueStatus"));
  download.addEventListener("click", () => {
    if (!download.disabled) downloadText(diagnosisText(root), "agrinest-nutrilab-tissue-report.txt");
  });
  print.addEventListener("click", () => {
    if (!print.disabled) printDiagnosis(root, i18n);
  });
  return {
    clear() { root.replaceChildren(); setReady(false); },
    ready() { setReady(true); },
  };
}

function diagnosisText(root) {
  const lines = Array.from(root.children).filter(node => node.dataset.reportExclude !== "true")
    .map(node => node.textContent.trim()).filter(Boolean);
  return ["Agrinest NutriLab", ...lines].join("\n\n");
}

function printDiagnosis(root, i18n) {
  const sheet = document.createElement("pre");
  sheet.id = "tissuePrintableSheet";
  sheet.dir = localeDirection(i18n.getLocale());
  sheet.textContent = diagnosisText(root);
  const cleanup = mountTransient(sheet, window, "afterprint");
  try { window.print(); } catch (error) { cleanup(); throw error; }
}
