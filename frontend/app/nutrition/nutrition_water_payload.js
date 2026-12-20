import { parseAssayInput } from "../formatting.js";

// Nutrition water input only. Preserve unknowns and measured zero.
export function readNutritionWater(water, { osmosis = "required" } = {}) {
  return {
    waterMgPerL: osmosis === "required" && water.buildCalculationWaterPayload ? water.buildCalculationWaterPayload() : water.buildWaterPayload(),
    roMgPerL: osmosis === "required" && water.buildCalculationRoPayload ? water.buildCalculationRoPayload() : water.buildRoPayload?.(),
    osmosisPercent: osmosis === "omitted" ? undefined
      : osmosis === "draft" ? water.osmosisPercent : water.requireOsmosisPercent(),
  };
}

// The calculation and saved-recipe contracts use the same measurements with
// the established flat field names. Saved recipes omit an absent RO analysis.
export function nutritionRecipeWaterFields(water, { omitMissingRo = false } = {}) {
  const { waterMgPerL, roMgPerL, osmosisPercent } = readNutritionWater(water);
  return {
    water_mg_l: waterMgPerL,
    ...(omitMissingRo && roMgPerL == null ? {} : { ro_mg_per_l: roMgPerL ?? undefined }),
    osmosis_percent: osmosisPercent,
  };
}

export function nutritionSourceWaterFields(water, options) {
  const { waterMgPerL, roMgPerL, osmosisPercent } = readNutritionWater(water, options);
  return { mg_per_l: waterMgPerL, ro_mg_per_l: roMgPerL ?? undefined, osmosis_percent: osmosisPercent };
}

// All nutrition RO controls enforce the same range, preserving measured zero.
export function parseNutritionOsmosisPercent(raw) {
  const value = parseAssayInput(raw);
  return Number.isFinite(value) && value >= 0 && value <= 100 ? value : null;
}
