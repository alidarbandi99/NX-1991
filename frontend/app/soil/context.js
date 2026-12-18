export function soilBatchCreditContext(enabled, input, result) {
  if (!enabled || !input || !result || result.field_use_approved !== false || !result.measurements || !result.professional_report) return null;
  return JSON.parse(JSON.stringify({ input, result }));
}
