import { roundDisplaySignificant } from "../formatting.js";

export function ecScopeLabel(scope, t) {
  return scope === "final" ? t("stock.finalVolume") : scope;
}

export function manualECReportLines(plan, t) {
  const report = plan.delivery?.manual_ec;
  if (!report || report.status === "not_recorded") return [];
  if (report.status === "stale") return [t("stock.manualEcStale")];
  const lines = Object.entries(report.values_mS_cm_at_25 || {}).map(([scope, value]) =>
    ecScopeLabel(scope, t) + " · " + t("stock.manualEcRecorded") + ": " + value + " mS/cm");
  const comparison = report.final_ec_comparison;
  if (Number.isFinite(comparison?.difference_ms_cm)) {
    lines.push(t("stock.finalEcDelta") + ": " + roundDisplaySignificant(comparison.difference_ms_cm, 5) + " mS/cm");
  }
  return lines;
}

