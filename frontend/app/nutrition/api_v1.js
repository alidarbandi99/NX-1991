import { getJson, postJson, putJson, deleteJson } from "../../runtime/json.js";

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
export const previewBudget = (payload, evidence, message) => postJson("/solve/budget-preview", { payload, evidence }, message);
export const solve = (payload, message) => postJson("/solve", payload, message);
export const recommend = (payload, message) => postJson("/solve/recommend", payload, message);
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

export async function fetchFertilizerCompKeys(message) {
  const data = await getJson("/schema/fertilizer-comp-keys", message);
  return Array.isArray(data) ? data : Array.isArray(data?.keys) ? data.keys : [];
}

export async function fetchSolverConfigDefinitions(message) {
  const data = await getJson("/schema/solver-config", message);
  return data?.definitions || [];
}

// Scientific preparation routes; no equipment or PLC requests.
export const planStocks = (payload, message) => postJson("/stock-solutions/plan", payload, message);
export const migrateStockSettings = (settings, message) => postJson("/stock-solutions/migrate-settings", { settings }, message);

// Serialize scientific writes so a slow request cannot replace a newer selection.
let preferenceWrites = Promise.resolve();
export function loadPreferences() {
  return getJson("/nutrition/preferences", "Unable to load nutrition preferences");
}
export function persistPreferences(changes) {
  const write = preferenceWrites.then(() =>
    putJson("/nutrition/preferences", changes, "Unable to save nutrition preferences", { keepalive: true }));
  preferenceWrites = write.catch(() => {});
  return write;
}

export const previewPH = (body, message) => postJson("/solve/ph-preview", body, message);
export const previewSonneveld = (body, message) => postJson("/nutrient-solutions/sonneveld/preview", body, message);
export const reviewLot = (body, message) => postJson("/fertilizers/lot-review", body, message);
export const reviewObservations = (body, message) => postJson("/stock-solutions/plan/observations", body, message);
export const estimateIrrigation = (payload,message) => postJson("/stock-solutions/plan/irrigation-estimate",payload,message);
export const estimateResidual = (payload,message) => postJson("/stock-solutions/plan/irrigation-residual",payload,message);
