import "../../i18n/climate/i18n_register.js";
import { labelsFor } from "../../i18n/runtime.js";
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

export function settingsLabel(i18n, key) {
  const full = "climateUi.settings." + key;
  const value = i18n.t(full, {}, { optional: true });
  return value === full ? i18n.t("science." + key) : value;
}

export function dashboardText(locale, key) {
  const full = "climateUi.dashboard." + key;
  const value = translate(locale, full, {}, { optional: true });
  return value === full ? climateText(locale, key) : value;
}

export function cultivationOrStageLabel(value, key, t, locale) {
  const { additionalSubstrateLabels, additionalCropLabels, choiceLabels } = labelsFor(locale);
  if (key === "substrates" && additionalSubstrateLabels[value]) return additionalSubstrateLabels[value];
  if (key === "crop" && additionalCropLabels[value]) return additionalCropLabels[value];
  return (key === "cultivation" || key === "stage" ? choiceLabels[value] : null) || t("cropFilter.value." + value);
}
