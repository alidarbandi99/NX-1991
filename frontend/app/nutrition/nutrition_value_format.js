import { NUTRIENT_FORMATTER, NUTRIENT_INTEGER_FORMATTER } from "./constants.js";
import { getLocale } from "../../i18n/runtime.js";
import { formatNumber, formatLocalizedNumber } from "../formatting.js";

const nutrientFormatter = NUTRIENT_FORMATTER;
const nutrientIntegerFormatter = NUTRIENT_INTEGER_FORMATTER;
const nutrientIntegerKeys = new Set(["N_total", "P", "K", "Ca", "Mg", "S"]);
const nutrientTraceKeys = new Set(["Fe", "Mn", "Cu", "Zn", "B", "Mo", "Si"]);
const oxideIntegerKeys = new Set(["N_total", "P2O5", "K2O", "CaO", "MgO", "SO4"]);
const oxideTraceKeys = new Set(["Fe", "Mn", "Cu", "Zn", "B", "Mo", "SiO2"]);

export function formatTraceValue(value, locale = getLocale()) {
  if (!Number.isFinite(value)) {
    return "—";
  }

  const absValue = Math.abs(value);
  let maxDecimals = 2;
  if (absValue < 0.01) {
    maxDecimals = 4;
  } else if (absValue < 1) {
    maxDecimals = 3;
  }

  return formatLocalizedNumber(value, locale, {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxDecimals,
    useGrouping: false,
  });
}

function formatByBasis(key, value, integerKeys, traceKeys, locale) {
  if (!Number.isFinite(value)) {
    return "—";
  }

  if (integerKeys.has(key)) {
    return formatNumber(value, nutrientIntegerFormatter, locale);
  }

  if (traceKeys.has(key)) {
    return formatTraceValue(value, locale);
  }

  return formatNumber(value, nutrientFormatter, locale);
}

export function formatNutrientValue(key, value, locale = getLocale()) {
  return formatByBasis(key, value, nutrientIntegerKeys, nutrientTraceKeys, locale);
}

export function formatOxideValue(key, value, locale = getLocale()) {
  return formatByBasis(key, value, oxideIntegerKeys, oxideTraceKeys, locale);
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

// Localize *display* of an already rounded, canonical decimal. Input fields,
// stored values, JSON and scientific identifiers keep their original lexemes.
export function localizeCanonicalDecimal(text, locale = getLocale()) {
  if (typeof text !== "string" || !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(text)) return "—";
  const value = Number(text);
  if (!Number.isFinite(value)) return "—";
  const [mantissa, exponent] = text.split(/[eE]/);
  const fraction = Math.min(20, (mantissa.split(".")[1] || "").length);
  return formatLocalizedNumber(value, locale, {
    useGrouping: false,
    minimumFractionDigits: fraction,
    maximumFractionDigits: fraction,
    ...(exponent == null ? {} : {notation:"scientific"}),
  });
}

export function formatVolumeDisplay(value, options = {}, locale = getLocale()) {
  return localizeCanonicalDecimal(formatVolumeValue(value, options), locale);
}

export function localizeNpkMetric(value, locale = getLocale()) {
  if (typeof value !== "string" || !value) return "—";
  // NPK metric strings contain only already calculated numeric components
  // and CaO/MgO labels; this is not used for arbitrary chemical names or IDs.
  return value.replace(/\d+(?:\.\d+)?/g, match => localizeCanonicalDecimal(match, locale));
}

export function formatScaleFactor(value, locale = getLocale()) {
  return `${formatLocalizedNumber(value, locale, {minimumFractionDigits:2, maximumFractionDigits:2, useGrouping:false})}x`;
}

export function chemicalSubscripts(caption) {
  return caption.replace(/[0-9]/g, digit => "₀₁₂₃₄₅₆₇₈₉"[Number(digit)]);
}
