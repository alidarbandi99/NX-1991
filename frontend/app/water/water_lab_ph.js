import { parseAssayInput } from "../formatting.js";

// AGRINEST management target, not a raw-water suitability standard.
export function phGuidance(raw) {
  const value = parseAssayInput(raw);
  if (!Number.isFinite(value) || value < 0 || value > 14) return null;
  const status = value < 5.8 ? "acidic" : value <= 6.5 ? "optimal" : value <= 7.5 ? "caution" : "alkaline";
  return { value, status, position: Math.max(0, Math.min(100, (value - 5) * 25)), outsideScale: value < 5 || value > 9 };
}
