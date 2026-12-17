import test from "node:test";
import assert from "node:assert/strict";
import { createClimateSession } from "../../frontend/app/climate/climate_session.js";

test("one session publishes validated measurements once and rejects stale replies", () => {
  const session = createClimateSession();
  const received = [];
  session.subscribe(reading=>received.push(reading));
  const input = {air_temp_c:25,rh_percent:65};
  assert.equal(session.matches(input),false);
  assert.equal(session.accept(0,input,{reading:input,stored:false}),true);
  assert.equal(session.matches(input),true);
  assert.equal(session.accept(0,input,{reading:input,stored:true}),true);
  assert.equal(session.report.stored,true);
  assert.deepEqual(received,[null,input]);
  session.invalidate();
  session.invalidate();
  assert.deepEqual(received,[null,input,null]);
  assert.equal(session.accept(0,input,{reading:input}),false);
  assert.equal(session.report,null);
  const updated={...input,air_temp_c:26};
  assert.equal(session.accept(session.revision,updated,{reading:updated}),true);
  assert.deepEqual(received,[null,input,null,updated]);
});
