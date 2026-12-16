import { test } from "node:test";
import assert from "node:assert/strict";
import { validDay, localDay, growthDay, fieldKey, irrigationEntry, irrigationSummary, tissueSummary } from "../../frontend/app/dashboard/dashboard_data.js";

test("growth day uses calendar days, no assumed dates", () => {
  assert.equal(growthDay("2026-03-01", "2026-03-01"), 1);
  assert.equal(growthDay("2026-03-01", "2026-04-19"), 50);
  assert.equal(growthDay("2026-02-30", "2026-03-02"), null);
  assert.equal(growthDay("2026-04-01", "2026-03-02"), null);
  assert.equal(validDay("2024-02-29"), true);
  assert.equal(fieldKey(null), null);
  assert.notEqual(fieldKey({field: {name: "A", box:[1,2,3,4]}}), fieldKey({field:{name:"A",box:[2,3,4,5]}}));
});
test("manual irrigation only counts positive, recorded volumes on the selected day", () => {
  const a = new Date(2026, 3, 1, 8), b = new Date(2026, 3, 1, 13), c = new Date(2026, 3, 2, 8);
  const now = c.getTime();
  const x = irrigationEntry(a.toISOString(), 12, now), y = irrigationEntry(b.toISOString(), 3.5, now);
  assert.equal(irrigationEntry(a.toISOString(), -2, now), null);
  assert.equal(irrigationEntry(c.toISOString(), 1, a.getTime()), null);
  assert.equal(irrigationEntry("invalid", 1, now), null);
  assert.deepEqual(irrigationSummary([],localDay(a)), {total:null,points:[]});
  assert.deepEqual(irrigationSummary([y, x, irrigationEntry(c.toISOString(), 8, now),{timestamp:a.toISOString(),volume_m3:-6}],localDay(a)), {total:15.5,points:[{minute:480,total:12},{minute:780,total:15.5}]});
});
test("tissue classification coverage excludes unknown and contamination", () => {
  assert.deepEqual(tissueSummary(null), {counts:[0,0,0],total:0,shares:[null,null,null]});
  const rows = [ {value:1,status:"sufficient"},{value:2,status:"below"},{value:3,status:"toxicity"},{value:4,status:"contamination"},{value:null,status:"sufficient"},{value:2,status:"noReference"},{value:2,status:"sufficient"} ];
  assert.deepEqual(tissueSummary(rows), {counts:[2,1,1],total:4,shares:[50,25,25]});
});

test("storage unavailability does not report a successful save", async () => {
  const { storageGet, storageSet } = await import("../../frontend/app/storage.js");
  assert.equal(storageGet("key", "fallback", null), "fallback");
  assert.equal(storageSet("key", {}, null), false);
  const denied = { getItem() { throw new Error("denied"); }, setItem() { throw new Error("denied"); } };
  assert.equal(storageGet("key", "fallback", denied), "fallback");
  assert.equal(storageSet("key", {}, denied), false);
});
