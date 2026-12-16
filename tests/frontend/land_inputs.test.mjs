import test from "node:test";
import assert from "node:assert/strict";
import { ATLAS_NUMBER_LIMITS } from "../../frontend/app/atlas/land_inputs.js";
import { centerBounds } from "../../frontend/app/atlas/land_layers.js";
test("compact radius limits exactly match the underlying land engine",()=>{
  const [min,max]=ATLAS_NUMBER_LIMITS.landRadius;
  assert.doesNotThrow(()=>centerBounds(57,27,min));
  assert.doesNotThrow(()=>centerBounds(57,27,max));
  assert.throws(()=>centerBounds(57,27,min-1));
  assert.throws(()=>centerBounds(57,27,max+1));
  assert.deepEqual(ATLAS_NUMBER_LIMITS.landMaxCloud,[0,100]);
});
