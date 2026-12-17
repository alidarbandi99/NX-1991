import { localeDirection } from "../i18n/runtime.js";
import { makeTablePagesPdf } from "./report_table_pdf.js";
import { makeTextPagesPdf } from "./report_text_pdf.js";

// Both layouts consume completed report content. They never request an analysis.
export function textReportPdf(text, locale, model) {
  return makeTextPagesPdf(text, localeDirection(locale) === "rtl", model);
}

export function tableReportPdf(root, locale) {
  return makeTableDocumentPdf(root, localeDirection(locale) === "rtl");
}

export function makeTableDocumentPdf(root,rtl) {
  const blocks=Array.from(root.children,node=>{
    const table=node.querySelector("table");
    if(table)return {rows:Array.from(table.rows,row=>({cells:Array.from(row.cells,cell=>cell.textContent),tone:row.dataset.tone||"header"}))};
    return {pageBreak:node.dataset?.reportBreak==="before",text:node.classList.contains("lab-doc-meta")?Array.from(node.children,child=>child.textContent).join("\n"):node.textContent,heading:node.matches("h2,h3")};
  });
  return makeTablePagesPdf(blocks,rtl);
}
