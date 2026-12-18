import { storageBackend } from "../app/storage.js";
import { structuredLabels } from "./structured_labels.js";
import { createTranslationBindings } from "./dom_bindings.js";
import { buildCatalogs, publicCatalogLayers } from "./catalogs.js";

const catalogs = { ...buildCatalogs() };

// Preserve the established translation precedence regardless of owner load order.
const messagePriorities = new Map(Object.keys(catalogs).map(locale => [locale, new Map()]));
for (const [priority, layer] of publicCatalogLayers) {
  for (const [locale, bank] of Object.entries(layer)) {
    for (const key of Object.keys(bank)) messagePriorities.get(locale)?.set(key, priority);
  }
}
export function registerMessages(banks, priority = 200) {
  for (const [locale, messages] of Object.entries(banks)) {
    if (!catalogs[locale] || !messages) continue;
    const updated = { ...catalogs[locale] };
    const ranks = messagePriorities.get(locale);
    for (const [key, value] of Object.entries(messages)) {
      if (!ranks.has(key) || priority >= ranks.get(key)) {
        updated[key] = value;
        ranks.set(key, priority);
      }
    }
    catalogs[locale] = Object.freeze(updated);
  }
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
// Owners may register their own structured translation banks without a runtime import.
export function registerStructuredLabels(banks) {
  for (const [locale, values] of Object.entries(banks)) {
    localizedLabels.set(locale, Object.freeze({ ...localizedLabels.get(locale), ...values }));
  }
}

export function labelsFor(locale = currentLocale) {
  return localizedLabels.get(languageCode(locale)) ?? localizedLabels.get(DEFAULT_LOCALE);
}

export function translationCoverage(locale = currentLocale) {
  const local = catalogs[languageCode(locale)] || {};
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
  const configured = [...new Set(locales.map(languageCode).filter(locale => own(catalogs, locale)))];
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

function languageCode(locale) {
  return typeof locale === "string" ? locale.trim().toLowerCase().split(/[-_]/, 1)[0] : "";
}

export function normalizeLocale(locale) {
  const language = languageCode(locale);
  return isSupportedLocale(language) ? language : DEFAULT_LOCALE;
}

export function detectBrowserLocale(languages = globalThis.navigator?.languages, language = globalThis.navigator?.language) {
  const browserLocales = Array.isArray(languages) && languages.length ? languages : [language];
  for (const locale of browserLocales) {
    const candidate = languageCode(locale);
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
  const activeCatalog = catalogs[languageCode(locale)] || {};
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
  return languageCode(locale) === "fa" ? "rtl" : "ltr";
}

function applyDocumentLocale() {
  if (typeof document === "undefined") return;
  document.documentElement.lang = currentLocale;
  document.documentElement.dir = localeDirection(currentLocale);
}

export function setLocale(locale, { persist = true } = {}) {
  const previous = currentLocale;
  currentLocale = normalizeLocale(locale);
  applyDocumentLocale();
  if (persist) writeStoredLocale(currentLocale);
  if (typeof document !== "undefined" && previous !== currentLocale) {
    applyDomTranslations();
  }
  const failures = [];
  for (const listener of [...listeners]) {
    try { listener(currentLocale); } catch (error) { failures.push(error); }
  }
  for (const error of failures) (globalThis.reportError ?? console.error)(error);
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
