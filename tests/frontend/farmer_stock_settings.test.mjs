import test from "node:test";
import assert from "node:assert/strict";
import { farmerAutomaticStockSettings, farmerBatchLiters } from "../../frontend/app/industrial/farmer_stock_settings.js";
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

test("direct uses entered final volume; stock modes derive a conservative batch independent of old volume and tank count",()=>{
  assert.equal(farmerBatchLiters({mode:"direct"},1234),1234);
  assert.equal(farmerBatchLiters(null,10),10);
  for(let n=2;n<=12;n++){
    const tanks=Object.fromEntries(Array.from({length:n},(_,i)=>[String.fromCharCode(65+i),{liters:1000,factor:100}]));
    const setup={mode:n===2?"ab":"multi",tanks};
    assert.equal(farmerBatchLiters(setup,10),100000);
    const snapshot=JSON.stringify(setup);
    farmerBatchLiters(setup,999);
    assert.equal(JSON.stringify(setup),snapshot);
  }
});
test("independent and prepared stock limits, inactive tanks and invalid input are not fabricated",()=>{
  const settings={mode:"multi",tanks:{A:{liters:1000,factor:100},B:{liters:500,factor:50,prepared:{available_liters:200}},C:{liters:50,factor:10,role:"inactive"}}};
  assert.equal(farmerBatchLiters(settings,5),10000);
  assert.equal(farmerBatchLiters({mode:"ab",tanks:{A:{liters:0,factor:100},B:{liters:100,factor:100}}},10),null);
  assert.equal(farmerBatchLiters({mode:"ab",tanks:{A:{liters:10,factor:1},B:{liters:100,factor:100}}},10),null);
  assert.equal(farmerBatchLiters({mode:"ab",tanks:{A:{liters:10,factor:100,prepared:{available_liters:11}}}},10),null);
  assert.equal(farmerBatchLiters({mode:"ab",tanks:{A:{liters:10,factor:100,prepared:{available_liters:0}}}},10),null);
});

test("direct farmer projection excludes inactive stock draft but preserves source settings and temperature",()=>{
  const source={mode:"direct",tanks:{A:{liters:500,factor:100,prepared:{available_liters:200}}},assignments:{salt:"A"},carrier_temperature:{temperature_c:25},water_acid_advice:{A:{chemical:"HNO3"},direct:{chemical:"H3PO4"}}};
  const before=JSON.stringify(source);
  const output=farmerAutomaticStockSettings(source,["acid"]);
  assert.deepEqual(output.tanks,{});
  assert.deepEqual(output.assignments,{acid:"separate"});
  assert.deepEqual(output.carrier_temperature,{temperature_c:25});
  assert.deepEqual(output.water_acid_advice,{direct:{chemical:"H3PO4"}});
  assert.equal(JSON.stringify(source),before);
});
