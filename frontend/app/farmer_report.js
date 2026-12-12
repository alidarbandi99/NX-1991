// Shared output of actual rendered advisory, independent of opt-in nutrition context.
import { makeWaterReportPdf } from "./water_lab_pdf.js";
function reportLines(node) {
  if (node.dataset?.reportExclude === "true") return [];
  if (node.tagName === "TABLE") return [
    node.caption?.textContent.trim() || "",
    ...Array.from(node.rows, row => Array.from(row.cells, cell => cell.textContent.trim()).join(" | ")),
  ];
  if (node.tagName === "CANVAS" || node.tagName === "METER") return [];
  if (node.querySelector?.("table") || ["DIV","SECTION","ARTICLE","FIELDSET"].includes(node.tagName)) {
    return Array.from(node.childNodes).flatMap(child => child.nodeType === 1 ? reportLines(child) : [child.textContent.trim()]);
  }
  return [node.textContent.trim()];
}

export function farmerReportText(root) {
  return ["Agrinest NutriLab", ...Array.from(root.children).flatMap(reportLines).filter(Boolean)].join("\n\n");
}

export function printFarmerReport(root, i18n, structured = false) {
  const sheet = document.createElement(structured ? "article" : "pre");
  sheet.id = "sciencePrintableSheet";
  sheet.dir = i18n.getLocale() === "fa" ? "rtl" : "ltr";
  if (structured) {
    sheet.className = "soil-report-document";
    sheet.append(...Array.from(root.children, child => child.cloneNode(true)));
    for (const child of sheet.querySelectorAll("[id]")) child.removeAttribute("id");
  } else sheet.textContent = farmerReportText(root);
  document.getElementById(sheet.id)?.remove();
  document.body.append(sheet);
  const cleanup = () => sheet.remove();
  window.addEventListener("afterprint", cleanup, { once: true });
  try { window.print(); } catch (error) { cleanup(); throw error; }
}

export function downloadFarmerText(text, name) {
  if (typeof text !== "string" || !text.trim()) return;
  const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "agrinest-nutrilab-" + name + "-report.txt";
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function createFarmerReportActions({ prefix, root, i18n, pdfEnabled = false, structuredPrint = false, onPdfError = () => {} }) {
  const download = document.getElementById(prefix + "ReportDownload");
  const print = document.getElementById(prefix + "ReportPrint");
  const pdf = pdfEnabled ? document.getElementById(prefix + "ReportPdf") : null;
  let revision = 0;
  function clear() { revision++; root.replaceChildren(); download.disabled = true; print.disabled = true; if (pdf) pdf.disabled = true; }
  function ready() { revision++; download.disabled = false; print.disabled = false; if (pdf) pdf.disabled = false; }
  pdf?.addEventListener("click", async () => {
    if (pdf.disabled) return;
    const version = revision;
    const snapshot = farmerReportText(root);
    pdf.disabled = true;
    try {
      const blob = await makeWaterReportPdf(snapshot, i18n.getLocale() === "fa");
      if (version !== revision) return;
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "agrinest-nutrilab-" + prefix + "-report.pdf";
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) { if (version === revision) onPdfError(error); }
    finally { if (version === revision) pdf.disabled = false; }
  });
  download.addEventListener("click", () => {
    if (download.disabled) return;
    downloadFarmerText(farmerReportText(root), prefix);
  });
  print.addEventListener("click", () => {
    if (print.disabled) return;
    printFarmerReport(root, i18n, structuredPrint);
  });
  return { clear, ready };
}
