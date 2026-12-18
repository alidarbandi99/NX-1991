// Generic versioned numeric file contract. No scientific vocabulary or validation.
export const BATCH_CREDIT_SCHEMA = "element-batch-credit-v1";
export function batchCredits(values) {
  if (!values || typeof values !== "object" || Array.isArray(values) || !Object.keys(values).length) throw new Error("Invalid batch credits");
  for (const [key, value] of Object.entries(values)) {
    if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(key) || typeof value !== "number" || !Number.isFinite(value) || value <= 0) throw new Error("Invalid batch credit");
  }
  return { schema: BATCH_CREDIT_SCHEMA, grams: { ...values } };
}
export function readNumericBatchCredits(data) {
  if (!data || typeof data !== "object" || Array.isArray(data) || data.schema !== BATCH_CREDIT_SCHEMA || Object.keys(data).sort().join(",") !== "grams,schema") throw new Error("Invalid data contract");
  return batchCredits(data.grams).grams;
}
