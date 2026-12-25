import { localTimestamp } from "./civil_day.js";

function normalizeDecimalText(raw) {
  return String(raw ?? "").trim()
    .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .replaceAll("٫", ".").replaceAll(",", ".");
}

export function parseDecimalInput(raw) {
  const value = parseAssayInput(raw);
  return Number.isFinite(value) ? value : null;
}

export function parseAssayInput(raw) {
  const value = normalizeDecimalText(raw);
  if (!value) return null;
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(value)) return Number.NaN;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : Number.NaN;
}

// Required decimal fields retain their existing error contract and reject missing or malformed input.
export function requireDecimalInput(raw, fieldName) {
  const value = parseAssayInput(raw);
  if (!Number.isFinite(value)) throw new Error("Missing or invalid " + fieldName);
  return value;
}

// A malformed draft must not become null, zero or NaN in a JSON snapshot.
export function numericDraft(raw, scale = 1) {
  const value = parseAssayInput(raw);
  if (value === null) return null;
  const scaled = value * scale;
  return Number.isFinite(scaled) ? scaled : String(raw);
}

export function decimalInputValue(raw, fallback = 0) {
  const parsed = parseDecimalInput(raw);
  return parsed === null ? fallback : parsed;
}

export function normalizeDecimalInputElement(input, value, fallback = "0") {
  input.value = Number.isFinite(value) ? String(value) : fallback;
}

const defaultNumberFormatter = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 3,
  maximumFractionDigits: 3,
  useGrouping: false,
});

export function formatNumber(value, formatter = defaultNumberFormatter, locale) {
  if (!Number.isFinite(value)) return "-";
  if (!locale) return formatter.format(value);
  // Retain the owner's precision policy, applying only the presentation locale.
  const options = formatter.resolvedOptions();
  delete options.locale;
  delete options.numberingSystem;
  return numberFormatter(locale, options).format(value);
}

// Fixed decimal presentation preserves the caller's precision and ASCII digits.
export function formatFixedDecimal(value, digits) {
  return value.toFixed(digits);
}

// Presentation rounding only; callers retain their own missing-value and precision policies.
export function formatDisplayPrecision(value, digits) {
  return value.toPrecision(digits);
}

export function roundDisplaySignificant(value, digits) {
  return Number(formatDisplayPrecision(value, digits));
}

export function numberFormatter(locale, options) {
  return new Intl.NumberFormat(locale, options);
}

export function formatLocalizedNumber(value, locale, options) {
  // Intl coerces null and empty strings to zero; that is not a measurement.
  if (value == null || typeof value === "boolean" || (typeof value === "string" && !value.trim())
      || (typeof value !== "bigint" && !Number.isFinite(Number(value)))) return "—";
  return numberFormatter(locale, options).format(value);
}

// A missing measurement is not a timestamp; preserve the existing locale display.
export function formatEpochSeconds(seconds, locale) {
  return seconds == null ? "—" : localTimestamp(seconds * 1000, locale);
}

// Shared localized display punctuation; never change scientific identifiers.
export function formatDisplayList(values, locale = "en") {
  return values.join(locale === "fa" ? "، " : ", ");
}
