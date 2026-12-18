// Nutrition-owned interpretation of reviewed elemental batch credits.
import { batchCredits as numericBatchCredits, readNumericBatchCredits } from "../../runtime/data_contract.js";
const elements = new Set(["N_total","N_NO3","N_NH4","P","K","Ca","Mg","S","B","Fe","Mn","Cu","Zn","Mo"]);
export function batchCredits(values) {
  const numeric = numericBatchCredits(values);
  for (const key of Object.keys(numeric.grams)) if (!elements.has(key)) throw new Error("Invalid element");
  return numeric;
}
export function readBatchCredits(data) {
  const grams = readNumericBatchCredits(data);
  const aliases = new Map([["NO3_N","N_NO3"], ["NH4_N","N_NH4"], ["N","N_total"]]);
  const normalized = Object.create(null);
  for (const [key, value] of Object.entries(grams)) {
    const canonical = aliases.get(key) ?? key;
    if (!elements.has(canonical) || Object.hasOwn(normalized, canonical)) throw new Error("Invalid or duplicate element");
    normalized[canonical] = value;
  }
  return batchCredits(normalized);
}
