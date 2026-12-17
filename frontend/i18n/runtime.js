import { storageBackend } from "../app/storage.js";
import { structuredLabels } from "./structured_labels.js";
import { createTranslationBindings } from "./dom_bindings.js";
import { buildCatalogs } from "./catalogs.js";
import climateUiMessages from "./climate_ui_messages.js";

let catalogs = buildCatalogs(locale => ({ ...climateUiMessages[locale] }));

// Optional domains register their own immutable translations without becoming startup dependencies.
export function registerDomainMessages(messages) {
  catalogs = Object.freeze(Object.fromEntries(Object.entries(catalogs).map(([locale, catalog]) => [
    locale, Object.freeze({ ...messages[locale], ...catalog }),
  ])));
}

export const DEFAULT_LOCALE = "en";
export const LOCALE_STORAGE_KEY = "horticalc.locale";
export let supportedLocales = Object.keys(catalogs);
const listeners = new Set();
const missingMessages = new Map();
const own = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
const hasMessage = (object, key) => own(object, key) && typeof object[key] === "string" && object[key].trim().length > 0;

const localizedLabels = new Map(Object.entries(structuredLabels).map(([locale, banks]) => [
  locale, Object.freeze({ ...banks }),
]));
export function labelsFor(locale = currentLocale) {
  return localizedLabels.get(locale) ?? localizedLabels.get(DEFAULT_LOCALE);
}

export function cultivationOrStageLabel(value, key, t, locale) {
  const { additionalSubstrateLabels, additionalCropLabels, choiceLabels } = labelsFor(locale);
  if (key === "substrates" && additionalSubstrateLabels[value]) return additionalSubstrateLabels[value];
  if (key === "crop" && additionalCropLabels[value]) return additionalCropLabels[value];
  return (key === "cultivation" || key === "stage" ? choiceLabels[value] : null) || t("cropFilter.value." + value);
}

export function translationCoverage(locale = currentLocale) {
  const local = catalogs[locale] || {};
  const reference = catalogs[DEFAULT_LOCALE];
  const missing = Object.keys(reference).filter(key => !hasMessage(local, key)).sort();
  return { locale, total: Object.keys(reference).length, missing,
    translated: Object.keys(reference).length - missing.length };
}

export function missingTranslationKeys() {
  return [...missingMessages.entries()].map(([locale, keys]) => ({ locale, keys: [...keys].sort() }));
}

export function clearMissingTranslationKeys() {
  missingMessages.clear();
}

export function configureSupportedLocales(locales) {
  if (!Array.isArray(locales)) return;
  const configured = locales.filter((locale) => typeof locale === "string" && catalogs[locale]);
  if (configured.length) supportedLocales = configured;
}

function isSupportedLocale(locale) {
  return supportedLocales.includes(locale) && catalogs[locale];
}

function readStoredLocale() {
  try {
    return storageBackend().getItem(LOCALE_STORAGE_KEY);
  } catch {
    return null;
  }
}

function writeStoredLocale(locale) {
  try {
    storageBackend().setItem(LOCALE_STORAGE_KEY, locale);
  } catch {
    // The active page language still changes when storage is unavailable.
  }
}

export function normalizeLocale(locale) {
  return isSupportedLocale(locale) ? locale : DEFAULT_LOCALE;
}

export function detectBrowserLocale(languages = globalThis.navigator?.languages, language = globalThis.navigator?.language) {
  const browserLocales = Array.isArray(languages) && languages.length ? languages : [language];
  for (const locale of browserLocales) {
    const candidate = String(locale || "").trim().toLowerCase().split(/[-_]/, 1)[0];
    if (isSupportedLocale(candidate)) return candidate;
  }
  return DEFAULT_LOCALE;
}

let currentLocale = normalizeLocale(readStoredLocale() || detectBrowserLocale());

export function interpolate(text, params) {
  return String(text).replace(/\{([a-zA-Z0-9_]+)\}/g, (match, key) =>
    Object.prototype.hasOwnProperty.call(params || {}, key) ? String(params[key]) : match
  );
}

export function translate(locale, key, params = {}, { optional = false } = {}) {
  const activeCatalog = catalogs[locale] || {};
  const fallbackCatalog = catalogs[DEFAULT_LOCALE];
  if (hasMessage(activeCatalog, key)) return interpolate(activeCatalog[key], params);
  if (!optional) {
    if (!missingMessages.has(locale)) missingMessages.set(locale, new Set());
    const keys = missingMessages.get(locale);
    if (keys.size < 2000) keys.add(key);
  }
  return interpolate(hasMessage(fallbackCatalog, key) ? fallbackCatalog[key] : key, params);
}

export function t(key, params = {}, options = {}) {
  return translate(currentLocale, key, params, options);
}

const { applyDomTranslations, observeTranslations } = createTranslationBindings(t);
export { applyDomTranslations };

export function localeDirection(locale) {
  return locale === "fa" ? "rtl" : "ltr";
}

function applyDocumentLocale() {
  if (typeof document === "undefined") return;
  document.documentElement.lang = currentLocale;
  document.documentElement.dir = localeDirection(currentLocale);
}

export function setLocale(locale, { persist = true } = {}) {
  currentLocale = normalizeLocale(locale);
  applyDocumentLocale();
  if (persist) writeStoredLocale(currentLocale);
  if (typeof document !== "undefined") {
    applyDomTranslations();
  }
  listeners.forEach((listener) => listener(currentLocale));
}

export function getLocale() {
  return currentLocale;
}

export function onLocaleChange(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

applyDocumentLocale();
observeTranslations();
