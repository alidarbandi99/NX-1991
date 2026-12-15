import { downloadJson } from "./download.js";
export function exportReport(report, filename) {
  if (!report) return;
  downloadJson(report, filename);
}
