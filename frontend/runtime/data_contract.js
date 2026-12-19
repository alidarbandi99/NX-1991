// Generic versioned numeric file contract. No scientific vocabulary or validation.
export function numericDocument(values, schema, field) {
  if (!values || typeof values !== "object" || Array.isArray(values) || !Object.keys(values).length) throw new Error("Invalid numeric document");
  for (const [key, value] of Object.entries(values)) {
    if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(key) || typeof value !== "number" || !Number.isFinite(value)) throw new Error("Invalid numeric value");
  }
  return { schema: schema, [field]: { ...values } };
}
export function readNumericDocument(data, schema, field) {
  if (!data || typeof data !== "object" || Array.isArray(data) || data.schema !== schema || Object.keys(data).sort().join(",") !== [field, "schema"].sort().join(",")) throw new Error("Invalid data contract");
  return numericDocument(data[field], schema, field)[field];
}
