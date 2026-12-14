import test from "node:test";
import assert from "node:assert/strict";
import { farmerPreparationLines } from "../../frontend/app/farmer_preparation_report.js";
const t = (key, params) => params ? key + ":" + params.tank : key;
test("tank allocations and acid estimates remain visible without authorizing an unverified recipe", () => {
  const plan = { mode: "multi", settings: { tanks: { A: {}, B: {}, L: {} } },
    tanks: [{ id: "A", liters: 10, dose_ml: 200, ingredients: [{ name: "KNO3", stock_amount: 50, unit: "g" }] }],
    ingredients: [{ name: "KNO3", assignment: "A" }],
    delivery: { manual_ph: { A: { measured_ph: 6 } }, irrigation_acid: { status: "estimated", chemical: "HNO3", target_ph: 5.8, estimated_product_ml: 12 } } };
  const text = farmerPreparationLines(plan, t, false).join("\n");
  for (const value of ["prepDraft", "prepTank:A", "prepUnused:B", "prepUnused:L", "KNO3 — 50 g", "prepMeasuredPh: 6", "prepTargetPh: 5.8", "HNO3 · 12 mL"]) assert.ok(text.includes(value), value);
  assert.ok(!text.includes("prepSequence"));
});
test("direct report uses exact dose and general sequence, not invented pH", () => {
  const text = farmerPreparationLines({ mode: "direct", ingredients: [{ name: "KNO3", assignment: "separate", recipe_amount: 50, unit: "g" }] }, t, true).join("\n");
  assert.ok(text.includes("KNO3 — 50 g"));
  assert.ok(text.includes("prepSequence"));
  assert.ok(text.includes("prepUnknownPh"));
});

test("measured pH and missing pH have distinct guidance; verified recipe has final checks", () => {
  const plan = { mode: "direct", delivery: { manual_ph: { direct: { measured_ph: 6 } } } };
  const text = farmerPreparationLines(plan, t, true).join("\n");
  assert.ok(text.includes("prepMeasuredPh: 6"));
  assert.ok(text.includes("prepRecheckPh"));
  assert.ok(!text.includes("prepUnknownPh"));
  assert.ok(text.includes("prepCheckBeforeUse"));
  assert.ok(!farmerPreparationLines(plan, t, false).join("\n").includes("prepCheckBeforeUse"));
});
