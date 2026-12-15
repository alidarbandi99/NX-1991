import { translate } from "../../i18n/runtime.js";

function climateMessage(locale, scope, key) {
  const full = "climateUi." + scope + "." + key;
  const value = translate(locale, full, {}, { optional: true });
  return value === full ? key : value;
}

export function climateText(locale, key) {
  return climateMessage(locale, "overview", key);
}

export function climateDetailText(locale, key) {
  return climateMessage(locale, "detail", key);
}
