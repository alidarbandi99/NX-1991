import test from "node:test";
import assert from "node:assert/strict";
import { phGuidance } from "../../frontend/app/water/water_lab_ph.js";

test("pH guidance respects management boundaries and actual position", () => {
  for (const [value,status] of [[5.79,"acidic"],[5.8,"optimal"],[6.5,"optimal"],[6.5001,"caution"],[7.5,"caution"],[7.5001,"alkaline"]]) assert.equal(phGuidance(String(value)).status,status);
  assert.equal(phGuidance("۶٫۰").position,25);
  assert.deepEqual(phGuidance("10"),{value:10,status:"alkaline",position:100,outsideScale:true});
  assert.equal(phGuidance("4").position,0);
});
test("missing, invalid and censored pH never create a marker", () => {
  for (const value of ["","Trace","<6","NaN","-1","15",undefined]) assert.equal(phGuidance(value),null);
  assert.equal(phGuidance("0").value,0);
});
