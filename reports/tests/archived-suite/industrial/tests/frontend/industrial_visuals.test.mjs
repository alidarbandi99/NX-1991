import test from "node:test";
import assert from "node:assert/strict";
import { industrialVisualRows } from "../../frontend/app/industrial/industrial_visuals.js";
test("industrial read-only charts preserve missing and zero observations and signed deviations", () => {
  const report = { feedback: { channels: { A: { target_l_per_h:10,actual_l_per_h:0,difference_percent:-100,status:"stopped" }, B: { target_l_per_h:5,actual_l_per_h:null } } },
    mode_review:{ fixed_session:{ A:{target_liters:20,measured_liters:3,remaining_liters:17},B:{target_liters:10,measured_liters:null,remaining_liters:null} } } };
  const result=industrialVisualRows(report);
  assert.deepEqual(result.flows[0],{name:"A",values:[10,0],deviation:-100,status:"stopped"});
  assert.deepEqual(result.flows[1].values,[5,null]);
  assert.deepEqual(result.volumes.map(r=>r.values),[[20,3,17],[10,null,null]]);
  assert.deepEqual(industrialVisualRows({}),{flows:[],volumes:[]});
});
