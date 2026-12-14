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

test("farmer acid advice uses shared measured temperature, not stale legacy values",()=>{
  const original={carrier_temperature:{temperature_c:21},irrigation_acid:{chemical:"HNO3",water_temperature_c:25,water_temperature_source:"approximate"}};
  assert.deepEqual(farmerAutomaticStockSettings(original).irrigation_acid,{chemical:"HNO3",water_temperature_c:21,water_temperature_source:"measured"});
  assert.deepEqual(farmerAutomaticStockSettings({...original,carrier_temperature:{temperature_c:null}}).irrigation_acid,{chemical:"HNO3"});
  assert.equal(original.irrigation_acid.water_temperature_c,25);
});

test("farmer projection ignores industrial flow without mutating stored settings",()=>{
  const source={mode:"ab", final_flow_l_per_h:1200, tanks:{A:{liters:1000,factor:100,injection_flow_l_per_h:12,prepared:{available_liters:900}},B:{liters:500,factor:50,injection_flow_l_per_h:24}}};
  const before=JSON.stringify(source);
  const output=farmerAutomaticStockSettings(source);
  assert.equal("final_flow_l_per_h" in output,false);
  assert.equal("injection_flow_l_per_h" in output.tanks.A,false);
  assert.equal("injection_flow_l_per_h" in output.tanks.B,false);
  assert.equal(output.tanks.A.prepared.available_liters,900);
  assert.equal(output.tanks.B.factor,50);
  assert.equal(JSON.stringify(source),before);
});
