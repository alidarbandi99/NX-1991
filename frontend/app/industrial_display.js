import { interpolate } from "../i18n/runtime.js";
import { formatEpochSeconds } from "./formatting.js";

export function diagnosticLabel(t, category, code) {
  const key = "industrial." + category + "." + code;
  if (code == null) return "—";
  const label = t(key, {}, { optional: true });
  if (label !== key) return t(key);
  return category === "status" ? industrialText(t, code) : code;
}

export function diagnosticWarning(t, reason) {
  const split = reason.indexOf(":");
  const code = split < 0 ? reason : reason.slice(split + 1);
  const key = "industrial.warning." + code;
  const translated = t(key);
  const warning = translated === key ? t("industrial.unknownWarning", { code }) : translated;
  if (split < 0) return warning;
  return t("industrial.subjectWarning", { subject: diagnosticLabel(t, "sensor", reason.slice(0, split)), warning });
}

export function industrialDateTime(seconds, locale) {
  return formatEpochSeconds(seconds, locale);
}

export function industrialText(t, source, params = {}, options = {}) {
  if (source == null) return "—";
  const key = "industrial.ui." + source;
  const translated = t(key, params, options);
  const label = translated === key ? source : translated;
  return interpolate(label, params);
}

const errorPatterns = [
  [/^Windows BLE transport rejected request: (.+)$/, "Windows BLE transport rejected request: {reason}", "reason"],
  [/^Conflicting nutrient limits · (.+)$/, "Conflicting nutrient limits · {field}"],
  [/^Missing meter calibration · (.+)$/, "Missing meter calibration · {field}"],
  [/^Invalid pulse count · (.+)$/, "Invalid pulse count · {field}"],
  [/^Missing raw reading · (.+)$/, "Missing raw reading · {field}"],
  [/^Missing or invalid (.+)$/, "Missing or invalid {field}"],
  [/^Missing (.+)$/, "Missing {field}"],
  [/^Invalid (.+)$/, "Invalid {field}"],
];

function industrialErrorMessage(t, message) {
  const key = "industrial.ui." + message;
  // English translations may equal the original message. Compare the key, not its text.
  if (t(key, {}, { optional: true }) !== key) return t(key);
  const validationPrefix = "Value error, ";
  if (message.startsWith(validationPrefix)) {
    const validationKey = "industrial.ui." + message.slice(validationPrefix.length);
    if (t(validationKey, {}, { optional: true }) !== validationKey) return t(validationKey);
  }
  const ecLimit = /^(Invalid (inlet|outlet) EC limits|EC range exceeds approved (inlet|outlet) limits)$/.exec(message);
  if (ecLimit) {
    const side = industrialText(t, ecLimit[2] || ecLimit[3]);
    return industrialText(t, ecLimit[2] ? "Invalid {side} EC limits" : "EC range exceeds approved {side} limits", { side });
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
