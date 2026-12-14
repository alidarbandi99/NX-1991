import test from "node:test";
import assert from "node:assert/strict";
import { farmerAutomaticStockSettings } from "../../frontend/app/farmer_stock_settings.js";
test("farmer mode removes stale pins but preserves prepared stock and pH roles", () => {
  const settings = { mode:"multi", tanks:{ A:{liters:100,factor:100}, B:{prepared:{}} }, assignments:{ a:"A", b:"B", c:"separate", d:"L" } };
  const before=JSON.stringify(settings);
  const output=farmerAutomaticStockSettings(settings,["acid"]);
  assert.deepEqual(output.assignments,{b:"B",acid:"separate"});
  assert.equal(JSON.stringify(settings),before);
  assert.equal(farmerAutomaticStockSettings(null),null);
});
