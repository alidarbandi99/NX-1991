// Composition only. Domain adapters depend on transport, never on this facade.
import { getJson } from "../runtime/json.js";
export { localizedErrorMessage, getJson, postJson, putJson, deleteJson } from "../runtime/json.js";
export {
  loadPreferences,
  persistPreferences,
  fetchPreferenceOptions,
} from "./settings/api_v1.js";
export {
  validateEquipmentProfile,
  convertFlowmeterSample,
  probeWiredConnection,
  previewModbusRead,
  readWiredMonitor,
  prepareSimulationRequest,
  exchangeWindowsReceiptProbe,
  reviewGatewayFrame,
  acceptGatewayFrame,
} from "./industrial/api_v1.js";
export {
  fetchFertilizers,
  fetchFertilizerFamilies,
  fetchAcidBank,
  planStocks,
  migrateStockSettings,
  putFertilizers,
  registerAcidProducts,
  fetchMolarMasses,
  fetchWaterProfiles,
  fetchWaterProfileData,
  saveWaterProfileData,
  fetchDefaultRecipe,
  fetchRecipes,
  fetchRecipeData,
  saveRecipeData,
  deleteRecipeData,
  fetchNutrientSolutions,
  fetchNutrientSolutionData,
  saveNutrientSolutionData,
  deleteNutrientSolutionData,
  calculate,
  solve,
  recommend,
  migrateBrowserReferences,
  fetchSolverHistory,
  fetchSolverHistoryEntry,
  setSolverHistoryPinned,
  acceptSolverVersion,
  compareSolverVersions,
  clearSolverHistory,
  fetchFertilizerCompKeys,
  fetchSolverConfigDefinitions,
} from "./nutrition/api_v1.js";

export async function fetchAppVersion() {
  const data = await getJson("/health", "Unable to load application version");
  return typeof data?.version === "string" ? data.version : "";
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
