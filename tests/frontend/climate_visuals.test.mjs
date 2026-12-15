import test from "node:test";
import assert from "node:assert/strict";
import { climateJournalPoints, sampleStatistics } from "../../frontend/app/climate/climate_visuals.js";
test("climate charts exclude missing and invalid observations, preserve negative values and zero",()=>{
  const rows=[{reading:{timestamp:"2026-03-01T04:30:00+03:30",air_temp_c:-2},physics:{leaf_vpd_kpa:0}},{reading:{timestamp:"2026-03-01T05:30:00+03:30",air_temp_c:2},physics:{leaf_vpd_kpa:null}},{reading:{timestamp:"bad",air_temp_c:999}},{reading:{timestamp:"2026-03-01T06:30:00+03:30",air_temp_c:null}}];
  assert.deepEqual(climateJournalPoints(rows,"air_temp_c"),[{minute:270,value:-2},{minute:330,value:2}]);
  assert.deepEqual(climateJournalPoints(rows,"leaf_vpd_kpa","physics"),[{minute:270,value:0}]);
  assert.deepEqual(sampleStatistics(climateJournalPoints(rows,"air_temp_c")),{count:2,mean:0,min:-2,max:2});
  assert.deepEqual(sampleStatistics([]),{count:0,mean:null,min:null,max:null});
});

test("large sensor histories preserve every finite reading without argument-list overflow", () => {
  const count = 200000;
  const points = Array.from({ length: count }, (_, i) => ({ value: i - 100000 }));
  points.push({ value: null }, { value: NaN }, { value: Infinity });
  assert.deepEqual(sampleStatistics(points), { count, mean: -0.5, min: -100000, max: 99999 });
});
