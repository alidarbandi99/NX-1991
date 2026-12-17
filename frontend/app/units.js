// Persisted mol_l denotes millimoles. Keep mole_l distinct for existing samples.
export const waterInputUnits = Object.freeze({
  mg_l: "mg/L", g_l: "g/L", mol_l: "mmol/L", mole_l: "mol/L", meq_l: "meq/L",
});

import { parseDecimalInput } from "./formatting.js";

export function findDefinition(definitions, key, canonical, fallback) {
  return definitions.find(definition => definition.key === key)
    || definitions.find(definition => definition.key === canonical)
    || fallback;
}

export function volumeInLiters(value, definition) {
  const parsed = parseDecimalInput(value);
  return Number.isFinite(parsed) ? parsed * definition.liters_per_unit : null;
}

export function volumeFromLiters(liters, definition) {
  return liters / definition.liters_per_unit;
}
