export function ecScopeLabel(scope, t) {
  return scope === "final" ? t("stock.finalVolume") : scope;
}

export function manualECReportLines(plan, t) {
  const report = plan.delivery?.manual_ec;
  if (!report || report.status === "not_recorded") return [];
  if (report.status === "stale") return [t("stock.manualEcStale")];
  return Object.entries(report.values_mS_cm_at_25 || {}).map(([scope, value]) =>
    ecScopeLabel(scope, t) + " · " + t("stock.manualEcRecorded") + ": " + value + " mS/cm");
}

