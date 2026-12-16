export function tissueDraftV1(tissueContext) {
  if (tissueContext?.mode !== "tissue") return null;
  const { input, result } = tissueContext;
  if (result.method !== "hydrobuddy-tissue-wue-dry-mass" || result.field_use_approved !== false) return null;
  const targets = Object.fromEntries(Object.entries(result.targets_mg_per_l || {}).filter(([, value]) => value != null));
  if (!Object.keys(targets).length || Object.values(targets).some(value => !Number.isFinite(value) || value < 0)) return null;
  return { input, targets };
}

export function tissueLinesV1(tissueContext, t) {
  const lines = [];
  const { mode, result } = tissueContext;
  const append = (value) => {
    lines.push(String(value));
  };
  if (mode === "diagnosis") {
    append(result.reference_id + " — " + result.source);
    const priority = tissueContext.priority ?? 1;
    append(t("tissue.priority") + ": " +
      t(["", "tissue.priorityHigh", "tissue.priorityMedium", "tissue.priorityLow"][priority]));
    for (const row of result.rows) {
      append(row.element + ": " + (row.value ?? "—") + " " + row.unit + " — "
        + t("tissue." + row.status)
        + (row.action ? " — " + t("tissue." + row.action) : ""));
    }
  } else {
    append(t("tissue.wueDraft"));
    append("WUE: " + tissueContext.input.wue_g_dry_per_l + " g/L");
    for (const [key, value] of Object.entries(result.targets_mg_per_l || {})) {
      append(key + ": " + (value ?? "—") + " mg/L");
    }
  }
  return lines;
}
