import { localeDirection } from "../i18n/runtime.js";
// Shared output of actual rendered advisory, independent of opt-in nutrition context.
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
  sheet.dir = localeDirection(i18n.getLocale());
  if (structured) {
    sheet.className = "lab-report-document";
    sheet.append(...Array.from(root.children, child => child.cloneNode(true)));
    for (const child of sheet.querySelectorAll("[id]")) child.removeAttribute("id");
  } else sheet.textContent = farmerReportText(root);
  document.getElementById(sheet.id)?.remove();
  document.body.append(sheet);
  const cleanup = () => sheet.remove();
  window.addEventListener("afterprint", cleanup, { once: true });
  try { window.print(); } catch (error) { cleanup(); throw error; }
}
