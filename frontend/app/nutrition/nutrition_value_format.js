import { NUTRIENT_FORMATTER, NUTRIENT_INTEGER_FORMATTER } from "./constants.js";
import { formatLocalizedNumber } from "../formatting.js";

const nutrientFormatter = NUTRIENT_FORMATTER;
const nutrientIntegerFormatter = NUTRIENT_INTEGER_FORMATTER;
const nutrientIntegerKeys = new Set(["N_total", "P", "K", "Ca", "Mg", "S"]);
const nutrientTraceKeys = new Set(["Fe", "Mn", "Cu", "Zn", "B", "Mo", "Si"]);
const oxideIntegerKeys = new Set(["N_total", "P2O5", "K2O", "CaO", "MgO", "SO4"]);
const oxideTraceKeys = new Set(["Fe", "Mn", "Cu", "Zn", "B", "Mo", "SiO2"]);

export function formatTraceValue(value) {
  if (!Number.isFinite(value)) {
    return "-";
  }

  const absValue = Math.abs(value);
  let maxDecimals = 2;
  if (absValue < 0.01) {
    maxDecimals = 4;
  } else if (absValue < 1) {
    maxDecimals = 3;
  }

  return formatLocalizedNumber(value, "en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxDecimals,
    useGrouping: false,
  });
}

function formatByBasis(key, value, integerKeys, traceKeys) {
  if (!Number.isFinite(value)) {
    return "-";
  }

  if (integerKeys.has(key)) {
    return nutrientIntegerFormatter.format(value);
  }

  if (traceKeys.has(key)) {
    return formatTraceValue(value);
  }

  return nutrientFormatter.format(value);
}

export function formatNutrientValue(key, value) {
  return formatByBasis(key, value, nutrientIntegerKeys, nutrientTraceKeys);
}

export function formatOxideValue(key, value) {
  return formatByBasis(key, value, oxideIntegerKeys, oxideTraceKeys);
}

export function formatVolumeValue(value, { compact = false } = {}) {
  if (!Number.isFinite(value)) return "";
  // Read-only history summaries retain their compact precision, but never
  // round a nonzero quantity to zero. Editable quantities keep full precision.
  if (compact) {
    const rounded = Math.round(value * 10000) / 10000;
    if (Number.isFinite(rounded) && (rounded !== 0 || value === 0)) return String(rounded);
  }
  return String(Number(value.toPrecision(15)));
}

export function formatScaleFactor(value) {
  return `${value.toFixed(2)}x`;
}

export function chemicalSubscripts(caption) {
  return caption.replace(/[0-9]/g, digit => "₀₁₂₃₄₅₆₇₈₉"[Number(digit)]);
}
