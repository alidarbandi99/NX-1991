import test from "node:test";
import assert from "node:assert/strict";
import { nutritionDeliverySettings } from "../../frontend/app/nutrition/nutrition_request.js";

test("farmer proposal and final calculation use identical stock projection for every tank count", () => {
  for (let count = 2; count <= 12; count++) {
    const source = {
      mode: count === 2 ? "ab" : "multi",
      tanks: Object.fromEntries(Array.from({ length: count }, (_, i) => [
        String.fromCharCode(65 + i), { liters: 100, factor: 100, injection_flow_l_per_h: 5 },
      ])),
      final_flow_l_per_h: 1000, assignments: { salt: "A" },
      irrigation_acid: { chemical: "HNO3" },
    };
    const before = JSON.stringify(source);
    const options = { farmer: true, adjusters: ["acid"], includeDelivery: true };
    const final = nutritionDeliverySettings(source, options);
    const proposal = nutritionDeliverySettings(source, options);
    assert.deepEqual(final, proposal);
    assert.equal(final.chemistry_screen_enabled, true);
    assert.equal("irrigation_acid" in final, false);
    assert.equal(JSON.stringify(source), before);
  }
});

test("specialist nominal calculation does not silently inherit a saved industrial stock draft", () => {
  const stock = { mode: "ab", tanks: { A: { liters: 10, factor: 100 }, B: { liters: 10, factor: 100 } } };
  const before = JSON.stringify(stock);
  assert.equal(nutritionDeliverySettings(stock), null);
  assert.deepEqual(nutritionDeliverySettings(stock, { explicitStock: true }), stock);
  assert.deepEqual(nutritionDeliverySettings(stock, { includeDelivery: true }), { ...stock, chemistry_screen_enabled: true });
  assert.equal(JSON.stringify(stock), before);
  const acid = { ...stock, irrigation_acid: { chemical: "HNO3" } };
  assert.deepEqual(nutritionDeliverySettings(acid, { adjusters: ["acid"] }).assignments, { acid: "separate" });
  assert.equal(nutritionDeliverySettings(null), null);
  assert.deepEqual(nutritionDeliverySettings(null, { farmer: true, includeDelivery: true }), {
    schema_version: 2, mode: "direct", tanks: {}, chemistry_screen_enabled: true,
  });
});
