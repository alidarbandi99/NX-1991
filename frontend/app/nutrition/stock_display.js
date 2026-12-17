import { interpolate } from "../../i18n/runtime.js";

// One optional-to-required lookup policy for diagnostics. Preserve the two
// distinct translator calls and the caller's own missing-key fallback.
function knownIndustrialTranslation(t, key) {
  const found = t(key, {}, { optional: true }) !== key;
  return found ? { found, text: t(key) } : { found };
}

export function diagnosticLabel(t, category, code) {
  const key = "industrial." + category + "." + code;
  if (code == null) return "—";
  const label = knownIndustrialTranslation(t, key);
  if (label.found) return label.text;
  return category === "status" ? industrialText(t, code) : code;
}

export function industrialText(t, source, params = {}, options = {}) {
  if (source == null) return "—";
  const key = "industrial.ui." + source;
  // Resolve the template before inserting identifiers. Never expand braces in user values.
  const translated = t(key, {}, options);
  const label = translated === key ? source : translated;
  return interpolate(label, params);
}

const diagnosticPatterns = [
  [/^Duplicate solubility reference key: (.+)$/, "Duplicate solubility reference key: {key}", "key"],
  [/^Liquid ingredients exceed the finished volume of stock (.+)$/, "Liquid ingredients exceed the finished volume of stock {tank_id}", "tank_id"],
  [/^Inactive tank (.+) has assigned materials$/, "Inactive tank {tank_id} has assigned materials", "tank_id"],
  [/^Dedicated tank (.+) requires a single explicitly assigned product$/, "Dedicated tank {tank_id} requires a single explicitly assigned product", "tank_id"],
  [/^Prepared stock (.+) does not match assigned materials$/, "Prepared stock {tank_id} does not match assigned materials", "tank_id"],
  [/^Prepared stock (.+) cannot be used as a concentrate for this recipe$/, "Prepared stock {tank_id} cannot be used as a concentrate for this recipe", "tank_id"],
  [/^Prepared stock (.+) cannot deliver this recipe with one withdrawal ratio$/, "Prepared stock {tank_id} cannot deliver this recipe with one withdrawal ratio", "tank_id"],
  [/^Unknown fertilizer: (.+)$/, "Unknown fertilizer: {name}", "name"],
  [/^Assignment refers to an unavailable stock: (.+)$/, "Assignment refers to an unavailable stock: {assignment}", "assignment"],
  [/^Outside physical pH range: process:(.+)$/, "Outside physical pH range: process:{name}", "name"],
  [/^Negative EC measurement: process:(.+)$/, "Negative EC measurement: process:{name}", "name"],
  [/^Outside declared calibration: (.+)$/, "Outside declared calibration: {key}", "key"],
  [/^(.+): declared calibration below physical minimum$/, "{name}: declared calibration below physical minimum", "name"],
];

const errorPatterns = [
  [/^Windows BLE transport rejected request: ([\s\S]*)$/, "Windows BLE transport rejected request: {reason}", "reason"],
  [/^Conflicting nutrient limits · (.+)$/, "Conflicting nutrient limits · {field}"],
  [/^Missing meter calibration · (.+)$/, "Missing meter calibration · {field}"],
  [/^Invalid pulse count · (.+)$/, "Invalid pulse count · {field}"],
  [/^Missing raw reading · (.+)$/, "Missing raw reading · {field}"],
  [/^Missing or invalid (.+)$/, "Missing or invalid {field}"],
  [/^Missing (.+)$/, "Missing {field}"],
  [/^Invalid (.+)$/, "Invalid {field}"],
];

function industrialErrorMessage(t, message) {
  if (message === "stock.stale") return t("stock.stale");
  const key = "industrial.ui." + message;
  // English translations may equal the original message. Compare the key, not its text.
  const translated = knownIndustrialTranslation(t, key);
  if (translated.found) return translated.text;
  const validationPrefix = "Value error, ";
  if (message.startsWith(validationPrefix)) {
    const validationKey = "industrial.ui." + message.slice(validationPrefix.length);
    const validation = knownIndustrialTranslation(t, validationKey);
    if (validation.found) return validation.text;
  }
  const ecLimit = /^(Invalid (inlet|outlet) EC limits|EC range exceeds approved (inlet|outlet) limits)$/.exec(message);
  if (ecLimit) {
    const side = industrialText(t, ecLimit[2] || ecLimit[3]);
    return industrialText(t, ecLimit[2] ? "Invalid {side} EC limits" : "EC range exceeds approved {side} limits", { side });
  }
  const diagnostic = message.startsWith(validationPrefix) ? message.slice(validationPrefix.length) : message;
  const reference = /^Invalid solubility reference (.+?): (.+)$/.exec(diagnostic);
  if (reference) {
    const [, name, reason] = reference;
    const reasonKey = "industrial.ui." + reason;
    const translatedReason = knownIndustrialTranslation(t, reasonKey);
    const exc = translatedReason.found ? translatedReason.text : reason;
    return t("industrial.ui.Invalid solubility reference {name}: {exc}", { name, exc });
  }
  for (const [pattern, source, parameter] of diagnosticPatterns) {
    const match = pattern.exec(diagnostic);
    if (match) return t("industrial.ui." + source, { [parameter]: match[1] });
  }
  for (const [pattern, source, parameter = "field"] of errorPatterns) {
    const match = pattern.exec(message);
    if (match) return industrialText(t, source, { [parameter]: match[1] });
  }
  return message;
}

export function industrialError(t, error) {
  const message = String(error?.message ?? error ?? "");
  // Preserve validation location and type, without rendering submitted input or internal context.
  const detail = error?.detail;
  if (Array.isArray(detail)) {
    const rows = detail.flatMap(item => {
      if (typeof item === "string") return [industrialErrorMessage(t, item)];
      if (typeof item?.msg !== "string") return [];
      const location = Array.isArray(item.loc) ? item.loc.map(String).join(".") : "";
      const type = typeof item.type === "string" ? item.type : "";
      return [[location, industrialErrorMessage(t, item.msg), type].filter(Boolean).join(" · ")];
    });
    if (rows.length) return rows.join(" | ");
  }
  return industrialErrorMessage(t, message);
}
