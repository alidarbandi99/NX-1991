import { localeDirection } from "../i18n/runtime.js";
import { makeSoilTablePdf } from "./soil_report_pdf.js";
import { makeWaterReportPdf } from "./water_lab_pdf.js";

// Both layouts consume completed report content. They never request an analysis.
export function textReportPdf(text, locale, model) {
  return makeWaterReportPdf(text, localeDirection(locale) === "rtl", model);
}

export function tableReportPdf(root, locale) {
  return makeTableDocumentPdf(root, localeDirection(locale) === "rtl");
}

export function makeTableDocumentPdf(root,rtl) {
  const blocks=Array.from(root.children,node=>{
    const table=node.querySelector("table");
    if(table)return {rows:Array.from(table.rows,row=>({cells:Array.from(row.cells,cell=>cell.textContent),tone:row.dataset.tone||"header"}))};
    return {text:node.classList.contains("soil-doc-meta")?Array.from(node.children,child=>child.textContent).join("\n"):node.textContent,heading:node.matches("h2,h3")};
  });
  return makeSoilTablePdf(blocks,rtl);
}
