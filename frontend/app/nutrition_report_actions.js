import { downloadFarmerText, printFarmerReport } from "./farmer_report.js";
import { makeWaterReportPdf } from "./water_lab_pdf.js";

const labels = {
  en: ["PDF report", "Print report"], fa: ["دریافت PDF", "چاپ گزارش"],
  de: ["PDF-Bericht", "Bericht drucken"], es: ["Informe PDF", "Imprimir informe"],
  nl: ["PDF-rapport", "Rapport afdrukken"], zh: ["PDF 报告", "打印报告"],
};
export function addNutritionReportActions({ commands, output, text, i18n, notifications, current, copyLabel }) {
  const [pdfLabel, printLabel] = labels[i18n.getLocale()] || labels.en;
  const more=document.createElement("details");
  more.className="nutrition-report-more";
  const summary=document.createElement("summary");
  summary.textContent=i18n.t("solver.farmer.details");
  const secondary=document.createElement("div");
  secondary.className="nutrition-report-secondary";
  more.append(summary,secondary);
  function button(key, label, action) {
    const control = document.createElement("button");
    control.type = "button";
    control.className = "btn btn--outline";
    control.dataset.nutritionReport = key;
    control.textContent = label;
    control.addEventListener("click", async () => {
      if (!current()) return;
      try { await action(control); }
      catch (error) { if (current()) notifications.reportError(error); }
    });
    (key==="text"?commands:secondary).append(control);
  }
  button("text", i18n.t("tissue.manualDownload"), () => downloadFarmerText(text, "nutrition"));
  button("pdf", pdfLabel, async control => {
    control.disabled = true;
    try {
      const blob = await makeWaterReportPdf(text, i18n.getLocale() === "fa");
      if (!current()) return;
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "agrinest-nutrilab-nutrition-report.pdf";
      link.click();
      window.setTimeout(() => window.URL.revokeObjectURL(url), 1000);
    } finally { if (current()) control.disabled = false; }
  });
  button("copy", copyLabel, () => notifications.copyText(text));
  button("print", printLabel, () => {
    const printable=output.cloneNode(true);
    for(const detail of printable.querySelectorAll("details")) detail.open=true;
    printFarmerReport(printable,i18n,true);
  });
  return {more,secondary};
}
