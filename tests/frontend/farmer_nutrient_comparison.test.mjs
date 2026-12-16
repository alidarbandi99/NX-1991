import test from "node:test";
import assert from "node:assert/strict";
import { farmerNutrientComparison } from "../../frontend/app/nutrition/solver_printable.js";
const t = key => key;
const format = String;
test("prepared delivery comparison exposes deficit, surplus and unknown independently", () => {
  const result = { targets_mg_per_l: { K: 100, Ca: 100, Mg: 50, P: 0 }, delivery_plan: { complete: true, final_solution: {
    water_elements_verified_mg_per_l: { K: 20, Ca: null, Mg: null, P: 0 },
    water_elements_mg_per_l: { K: 20, Ca: 80, Mg: 10, P: 0 },
    fertilizer_elements_mg_per_l: { K: 70, Ca: 30, Mg: 10, P: 5 },
    final_elements_verified_mg_per_l: { K: 90, Ca: null, Mg: null, P: 5 },
    elements_mg_per_l: { K: 90, Ca: 110, Mg: 20, P: 5 },
  } } };
  const comparison = farmerNutrientComparison(result, t, format);
  const row = key => comparison.rows.find(row => row[0] === key);
  assert.equal(comparison.title, "solver.farmer.prepared");
  assert.deepEqual(row("K"), ["K","100","20","70","90","10","0"]);
  assert.deepEqual(row("Ca"), ["Ca","100","≥80","30","≥110","—","≥10"]);
  assert.deepEqual(row("Mg"), ["Mg","50","≥10","10","≥20","—","—"]);
  assert.deepEqual(row("P"), ["P","0","0","5","5","0","5"]);
  assert.equal(row("Fe")[5], "—");
});
test("incomplete delivery is not represented as a verified final mixture", () => {
  const result = { targets_mg_per_l: { K: 100 }, delivery_plan: { complete: false }, nutrient_diagnostics: { elements: {
    K: { water_mg_per_l: 20, fertilizer_mg_per_l: 90, final_mg_per_l: 110 }
  } } };
  const comparison = farmerNutrientComparison(result, t, format);
  assert.equal(comparison.title, "solver.farmer.nominal");
  assert.deepEqual(comparison.rows.find(row => row[0] === "K"), ["K","100","20","90","110","0","10"]);
});
