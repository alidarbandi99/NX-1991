import { request } from "../runtime/client.js";
import { getLocale, translate } from "../i18n/runtime.js";

// Backend detail is evidence, not a translated UI caption. Retain it on the
// error for structured conflict handling and diagnostics; never present a
// Persian-only server message as the English UI's explanation.
const persianScript = /[\u0600-\u06ff\u0750-\u077f\u08a0-\u08ff]/u;
export function localizedErrorMessage(detail, fallback, status, locale = getLocale()) {
  const localized = typeof fallback === "string" && fallback.trim()
    && (locale === "fa" || !persianScript.test(fallback))
    ? fallback : translate(locale, "errors.unknown");
  if (typeof detail === "string" && detail.trim()
      && (locale === "fa" || !persianScript.test(detail))) return detail;
  return Number.isInteger(status) && typeof detail === "string" ? localized + " (HTTP " + status + ")" : localized;
}

let preferenceLoadPromise;
let preferenceWritePromise = Promise.resolve();
let preferences = {};

async function responseJson(response, errorMessage) {
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    const detail = data.detail;
    const error = new Error(localizedErrorMessage(detail, errorMessage, response.status));
    error.status = response.status;
    error.detail = detail;
    throw error;
  }
  return response.json();
}

export async function getJson(url, errorMessage) {
  return responseJson(await request(url), errorMessage);
}

export async function postJson(url, payload, errorMessage) {
  const response = await request(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return responseJson(response, errorMessage);
}

export async function putJson(url, payload, errorMessage, { keepalive = false } = {}) {
  const response = await request(url, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    keepalive,
  });
  return responseJson(response, errorMessage);
}

export async function deleteJson(url, errorMessage) {
  return responseJson(await request(url, { method: "DELETE" }), errorMessage);
}

export function loadPreferences() {
  if (!preferenceLoadPromise) {
    preferenceLoadPromise = getJson("/preferences", "Unable to load preferences")
      .then((data) => {
        preferences = data && typeof data === "object" ? data : {};
        return preferences;
      })
      .catch(() => preferences);
  }
  return preferenceLoadPromise;
}

export function persistPreferences(updates) {
  const write = preferenceWritePromise.then(() =>
    putJson("/preferences", updates, "Unable to save preferences", { keepalive: true })
      .then((data) => {
        preferences = data && typeof data === "object" ? data : preferences;
        return preferences;
      })
  );
  // Recover the queue while leaving the operation's rejection with its caller.
  preferenceWritePromise = write.catch(() => {});
  return write;
}

export const fetchFertilizers = (message) => getJson("/fertilizers", message);
export const fetchFertilizerFamilies = (message) => getJson("/fertilizers/families", message);
export const fetchAcidBank = (message) => getJson("/schema/acid-bank", message);
export const putFertilizers = (payload, message) => putJson("/fertilizers", payload, message);
export const registerAcidProducts = (payload, message) => postJson("/fertilizers/acid-products", payload, message);
export const fetchMolarMasses = (message) => getJson("/molar-masses", message);
export const fetchWaterProfiles = (message) => getJson("/water-profiles", message);
export const fetchWaterProfileData = (filename, message) =>
  getJson(`/water-profiles/${encodeURIComponent(filename)}`, message);
export const saveWaterProfileData = (payload, message) =>
  postJson("/water-profiles", payload, message);
export const fetchDefaultRecipe = (message) => getJson("/recipes/default", message);
export const fetchRecipes = (message) => getJson("/recipes", message);
export const fetchRecipeData = (filename, message) =>
  getJson(`/recipes/${encodeURIComponent(filename)}`, message);
export const saveRecipeData = (payload, message) => postJson("/recipes", payload, message);
export const deleteRecipeData = (filename, message) =>
  deleteJson(`/recipes/${encodeURIComponent(filename)}`, message);
export const fetchNutrientSolutions = (message) => getJson("/nutrient-solutions", message);
export const fetchNutrientSolutionData = (filename, message) =>
  getJson(`/nutrient-solutions/${encodeURIComponent(filename)}`, message);
export const saveNutrientSolutionData = (payload, message) =>
  postJson("/nutrient-solutions", payload, message);
export const deleteNutrientSolutionData = (filename, message) =>
  deleteJson(`/nutrient-solutions/${encodeURIComponent(filename)}`, message);
export const calculate = (payload, message) => postJson("/calculate", payload, message);
export const solve = (payload, message) => postJson("/solve", payload, message);
export const recommend = (payload, message) => postJson("/solve/recommend", payload, message);
export const planStocks = (payload, message) => postJson("/stock-solutions/plan", payload, message);
export const validateEquipmentProfile = (payload, message) => postJson("/stock-solutions/equipment-profile/validate", payload, message);
export const convertFlowmeterSample = (payload, message) => postJson("/stock-solutions/flowmeter/convert", payload, message);
export const probeWiredConnection = (payload, message) => postJson("/stock-solutions/modbus/connection-probe", payload, message);
export const previewModbusRead = (payload, message) => postJson("/stock-solutions/modbus/read-preview", payload, message);
export const readWiredMonitor = (payload, message) => postJson("/stock-solutions/modbus/monitor", payload, message);
export const prepareSimulationRequest = (payload, message) =>
  postJson("/stock-solutions/gateway/simulation-request", payload, message);
export const exchangeWindowsReceiptProbe = (payload, message) =>
  postJson("/stock-solutions/gateway/windows-receipt-probe", payload, message);
export const reviewGatewayFrame = (payload, message) => postJson("/stock-solutions/gateway/review", payload, message);
export const acceptGatewayFrame = (payload, message) => postJson("/stock-solutions/gateway/accept", payload, message);
export const migrateStockSettings = (settings, message) => postJson("/stock-solutions/migrate-settings", { settings }, message);
export const migrateBrowserReferences = (snapshot, message) => postJson("/fertilizers/browser-references", snapshot, message);
export const fetchSolverHistory = (message) => getJson("/solver-history", message);
export const fetchSolverHistoryEntry = (entryId, message) =>
  getJson(`/solver-history/${encodeURIComponent(entryId)}`, message);
export const setSolverHistoryPinned = (entryId, pinned, message) =>
  putJson(`/solver-history/${encodeURIComponent(entryId)}`, { pinned }, message);
export const acceptSolverVersion = (entryId, payload, message) =>
  postJson(`/solver-history/${encodeURIComponent(entryId)}/accept`, payload, message);
export const compareSolverVersions = (entryId, otherId, message) =>
  getJson(`/solver-history/${encodeURIComponent(entryId)}/compare/${encodeURIComponent(otherId)}`, message);
export const clearSolverHistory = (message) => deleteJson("/solver-history", message);

export async function fetchAppVersion() {
  const data = await getJson("/health", "Unable to load application version");
  return typeof data?.version === "string" ? data.version : "";
}

export async function fetchFertilizerCompKeys(message) {
  const data = await getJson("/schema/fertilizer-comp-keys", message);
  return Array.isArray(data) ? data : Array.isArray(data?.keys) ? data.keys : [];
}

export async function fetchSolverConfigDefinitions(message) {
  const data = await getJson("/schema/solver-config", message);
  return data?.definitions || [];
}

export async function fetchPreferenceOptions(message) {
  const data = await getJson("/schema/preferences", message);
  return {
    defaultTheme: data?.default_theme,
    defaultUiScale: data?.default_ui_scale,
    themes: Array.isArray(data?.themes) ? data.themes : [],
    uiScales: Array.isArray(data?.ui_scales) ? data.ui_scales : [],
    locales: Array.isArray(data?.locales) ? data.locales : [],
  };
}

function normalizeDefinitions(entries, factorKey, canonicalKey, message) {
  if (!Array.isArray(entries) || !entries.length) throw new Error(message);
  const definitions = entries.filter((definition) => definition
    && typeof definition.key === "string"
    && typeof definition.symbol === "string"
    && Number.isFinite(Number(definition[factorKey]))
    && Number(definition[factorKey]) > 0
  ).map((definition) => ({ ...definition, [factorKey]: Number(definition[factorKey]) }));
  if (!definitions.some((definition) => definition.key === canonicalKey)) throw new Error(message);
  return definitions;
}

export async function fetchUnitDefinitions(message) {
  const data = await getJson("/schema/units", message);
  return {
    volumeUnits: normalizeDefinitions(data.volume_units, "liters_per_unit", "liter", message),
    massUnits: normalizeDefinitions(data.mass_units, "grams_per_unit", "gram", message),
    liquidVolumeUnits: normalizeDefinitions(
      data.liquid_volume_units,
      "milliliters_per_unit",
      "milliliter",
      message,
    ),
  };
}
