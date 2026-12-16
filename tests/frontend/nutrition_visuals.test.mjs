import test from "node:test";
import assert from "node:assert/strict";
import { solverVisualRows, calculatorVisualRows } from "../../frontend/app/nutrition/nutrition_visuals.js";
test("solver visualization preserves verified zero, excess and unknown evidence", () => {
  const data = { targets_mg_per_l: { N: 100, P: 0, K: 50 }, achieved_elements_mg_per_l: { K: 52 },
    nutrient_diagnostics: { elements: { N: { final_mg_per_l: 120, delta_percent: 20, water_mg_per_l: 20, fertilizer_mg_per_l: 100 },
      P: { final_mg_per_l: 0, delta_percent: null, water_mg_per_l: null, fertilizer_mg_per_l: 0 },
      K: { final_mg_per_l: null, water_mg_per_l: null, fertilizer_mg_per_l: 52 } } } };
  assert.deepEqual(solverVisualRows(data, ["N","P","K","Ca"]), [
    {name:"N",values:[100,120],delta:20,sources:[20,100]},
    {name:"P",values:[0,0],delta:null,sources:[null,0]},
    {name:"K",values:[50,null],delta:null,sources:[null,52]},
  ]);
  assert.deepEqual(solverVisualRows(null, ["N"]), []);
});
test("manual recipe visualization never treats provisional estimates as verified", () => {
  assert.deepEqual(calculatorVisualRows({final_elements_verified_mg_per_l:{N:50,P:0,K:null},elements_mg_per_l:{K:30}}),[{name:"N",values:[50]},{name:"P",values:[0]}]);
  assert.deepEqual(calculatorVisualRows({elements_mg_per_l:{N:50}}),[]);
});
