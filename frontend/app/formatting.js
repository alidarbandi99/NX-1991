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
  const formatted = formatter.format(value);
  if (locale !== "fa") return formatted;
  return formatted.replace(/[0-9]/g, digit => "۰۱۲۳۴۵۶۷۸۹"[Number(digit)]).replace(".", "٫");
}

// Shared presentation policies for editable and compact quantities.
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

export function formatDoseValue(value) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return "-";
  const abs = Math.abs(numeric);
  const decimals = abs >= 1 ? 4 : abs >= 0.01 ? 6 : 8;
  const formatted = numeric.toFixed(decimals).replace(/(\.\d*?[1-9])0+$/, "$1").replace(/\.0+$/, "");
  return numeric !== 0 && Number(formatted) === 0 ? numeric.toExponential(4) : formatted;
}

export function formatScaleFactor(value) {
  return `${value.toFixed(2)}x`;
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

export function formatLocalizedNumber(value, locale, options) {
  return new Intl.NumberFormat(locale, options).format(value);
}

// A missing measurement is not a timestamp; preserve the existing locale display.
export function formatEpochSeconds(seconds, locale) {
  return seconds == null ? "—" : new Date(seconds * 1000).toLocaleString(locale);
}

// Compact solver-history date display; retain its existing locale and invalid marker.
export function formatHistoryTimestamp(value, locale) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "–"
    : new Intl.DateTimeFormat(locale, {
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    }).format(date);
}

// Farmer report precision and conservative display rounding; never mutate engine values.
export function reportNumber(value,locale="en",lower=false) {
  if(!Number.isFinite(value))return "—";
  const magnitude=Math.abs(value);
  const places=magnitude===0||magnitude>=1?2:Math.min(16,Math.max(3,Math.ceil(-Math.log10(magnitude))+2));
  const scale=10**places;
  const displayed=lower&&value>=0?Math.floor(value*scale+1e-10)/scale:value;
  if(displayed!==0&&Math.abs(displayed)<1e-15)
    return formatLocalizedNumber(displayed, locale, {notation:"scientific",maximumSignificantDigits:3});
  return formatLocalizedNumber(displayed, locale, {maximumFractionDigits:places,useGrouping:true});
}

// Shared localized display punctuation; never change scientific identifiers.
export function formatDisplayList(values, locale = "en") {
  return values.join(locale === "fa" ? "، " : ", ");
}

// Display only: keep canonical grams in the solver and saved recipes.
export function practicalMassParts(grams) {
  if (!Number.isFinite(grams)) return ["—", "g"];
  const magnitude=Math.abs(grams);
  const [factor,symbol]=magnitude>=1000?[1000,"kg"]:magnitude>0&&magnitude<.001?[.000001,"µg"]:magnitude>0&&magnitude<1?[.001,"mg"]:[1,"g"];
  return [String(roundDisplaySignificant((grams/factor), 8)),symbol];
}

export function buildAlignedRows(headers, rows, numericColumns = []) {
  const allRows = headers ? [headers, ...rows] : rows;
  const widths = allRows.reduce((current, row) => {
    row.forEach((cell, index) => {
      current[index] = Math.max(current[index] || 0, String(cell).length);
    });
    return current;
  }, []);
  const numeric = new Set(numericColumns);
  return allRows.map((row) => row.map((cell, index) => {
    const value = String(cell);
    return numeric.has(index) ? value.padStart(widths[index]) : value.padEnd(widths[index]);
  }).join("  ").trimEnd());
}

export function buildDoseTable(fertilizers, { t, units, fertilizerKinds = {} }) {
  return buildAlignedRows(
    [t("common.fertilizer"), t("common.amount"), t("common.unit")],
    fertilizers.map(({ name, grams }) => {
      const kind = fertilizerKinds[name];
      const definition = kind ? { name, liquid: kind === "liquid" } : name;
      return [name, units.formatDoseDisplay(Number(grams), definition), units.doseUnitDefinition(definition).symbol];
    }),
    [1],
  );
}

function ratioValueText(value) {
  const text = String(value || "").trim();
  if (!text) return "-";
  const markerIndex = text.indexOf("=");
  return markerIndex >= 0 ? text.slice(markerIndex + 1) : text;
}

function formatRatioNumber(value) {
  if (!Number.isFinite(value)) return "-";
  return (Math.round(value * 10) / 10).toFixed(1).replace(/\.0$/, "");
}

function calciumMagnesiumRatio(value) {
  const parts = ratioValueText(value).split(":").map(Number);
  if (parts.length !== 2 || !parts.every(Number.isFinite)) return "-";
  const [left, right] = parts;
  if (left <= 0 && right <= 0) return "0 Ca : 0 Mg";
  if (right <= 0) return `${formatRatioNumber(left)} Ca : 0 Mg`;
  return `${formatRatioNumber(left / right)} Ca : 1 Mg`;
}

export function sidebarRatioRows(metrics = {}) {
  const ratios = metrics.npk_ratios_ion || {};
  const nitrogen = metrics.n_form_pct;
  return [
    ["Ca:Mg", calciumMagnesiumRatio(ratios["Ca:Mg"])],
    ["N:K", ratioValueText(ratios["N:K"])],
    ["Ca:K", ratioValueText(ratios["Ca:K"])],
    ["NO3:NH4:UR (%)", nitrogen ? `${nitrogen.no3}:${nitrogen.nh4}:${nitrogen.urea}` : "-", "live.nitrogenFormsHint"],
    ["SO4:P", ratioValueText(ratios["SO4:P"])],
    ["P:K", ratioValueText(ratios["P:K"])],
    ["Fe:Mg", ratioValueText(ratios["Fe:Mg"])],
  ];
}

// Shared display-only chemical subscripts; never modify a payload identifier.
export function chemicalSubscripts(caption) {
  return caption.replace(/[0-9]/g, digit => "₀₁₂₃₄₅₆₇₈₉"[Number(digit)]);
}

// Keep the scientific identifier intact in payloads and use the short symbol only for display.
export function nutrientSymbol(key, caption = key) {
  return key === "N_total" ? "N" : caption;
}

export function nutrientTargetLabel(key) {
  return nutrientSymbol(key) + " (mg/L)";
}
