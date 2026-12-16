export function soilLinesV1(soilContext, getLocale) {
  const lines = [];
  const { input, result } = soilContext;
  const append = (value) => {
    lines.push(String(value));
  };
  append([input.crop, input.stage, input.profile, (input.sample_depth_cm || []).join("–")].filter(Boolean).join(" | "));
  for (const [key, row] of Object.entries(input.measurements || {})) {
    append(key + ": " + row.value + " " + row.unit + " | " + row.method);
  }
  if (result.laboratory_report) {
    const fa = getLocale() === "fa";
    for (const row of result.laboratory_report.rows) append(row.key + " — " + (fa ? row.status_fa + " — " + row.action_fa : row.status_en + " — " + row.action_en));
    if (fa) append(result.laboratory_report.summary_fa);
  } else if (getLocale() === "fa") {
    for (const row of result.operational_assessment || []) append(row.key + " — " + row.status_fa + " — " + row.action_fa);
  } else {
    for (const row of result.report_en?.actions || []) append(row.element + " — " + row.status + " — " + row.action);
  }
  return lines;
}
