import test from "node:test";
import assert from "node:assert/strict";
import { climateJournalPoints, sampleStatistics, vpdContourBoundary, vpdContourRuns } from "#frontend/app/climate/climate_visuals.js";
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

test("outside light and root-zone chart data come from the original journal", () => {
  const entries=[{reading:{timestamp:"2026-12-15T10:00:00+03:30",rootzone_temp_c:22,rootzone_vwc_percent:0,
    outside_illuminance_lux:54000,outside_rh_percent:80},light_snapshot:{outside:{ppfd_umol_m2_s:1000}}}];
  assert.deepEqual(climateJournalPoints(entries,"rootzone_temp_c"),[{minute:600,value:22}]);
  assert.deepEqual(climateJournalPoints(entries,"rootzone_vwc_percent"),[{minute:600,value:0}]);
  assert.deepEqual(climateJournalPoints(entries,"outside_illuminance_lux"),[{minute:600,value:54000}]);
  assert.deepEqual(climateJournalPoints(entries,"climateOutsidePpfd"),[{minute:600,value:1000}]);
  assert.deepEqual(climateJournalPoints(entries,"outside_rh_percent"),[{minute:600,value:80}]);
});


test("shared journal points preserve local time, signed VPD and valid zero without invented values", () => {
  const entries = [
    {reading:{timestamp:"2026-12-15T16:30:00+03:30"},physics:{leaf_vpd_kpa:-0.2}},
    {reading:{timestamp:"2026-12-15T04:30:00+03:30"},physics:{leaf_vpd_kpa:0}},
    {reading:{timestamp:"invalid"},physics:{leaf_vpd_kpa:1}},
    {reading:{timestamp:"2026-12-15T05:30:00+03:30"},physics:{leaf_vpd_kpa:null}},
    {reading:{timestamp:"2026-12-15T06:30:00+03:30"}},
  ];
  assert.deepEqual(climateJournalPoints(entries,"leaf_vpd_kpa","physics"),[
    {minute:990,value:-0.2},{minute:270,value:0},
  ]);
});

test("VPD contours interpolate the actual engine thresholds and preserve the humidity limits", () => {
  const row = {air_temp_c:25,cells:[{vpd_kpa:3},{vpd_kpa:1.5},{vpd_kpa:0}]};
  const humidity = [0,50,100];
  assert.equal(vpdContourBoundary(row,humidity,3.5),0);
  assert.equal(vpdContourBoundary(row,humidity,1.5),50);
  assert.ok(Math.abs(vpdContourBoundary(row,humidity,1.2)-60)<1e-10);
  assert.equal(vpdContourBoundary(row,humidity,-.1),100);
});

test("VPD contours never bridge unavailable engine rows", () => {
  const row = (air_temp_c, values) => ({air_temp_c,cells:values.map(vpd_kpa=>({vpd_kpa}))});
  const rows = [row(10,[1,0]),row(12,[1.2,0]),row(14,[null,null]),row(16,[2,0]),row(18,[2.2,0])];
  assert.deepEqual(vpdContourRuns(rows,[0,100]),[rows.slice(0,2),rows.slice(3)]);
  assert.deepEqual(vpdContourRuns(rows,[20,80]),[]);
});

import {dashboardSeries} from "#frontend/app/climate/climate_approved_dashboard.js";

test("all four climate cards recover distinct indoor and outdoor measurements within one minute",()=>{
  const reading={timestamp:"2026-03-01T04:30:01+03:30",zone_id:"north",station_id:"P",
    air_temp_c:23,outside_temp_c:14,rh_percent:68,outside_rh_percent:50,
    co2_ppm:570,outside_co2_ppm:411,ppfd_umol_m2_s:0,outside_ppfd_umol_m2_s:10};
  const next={...reading,timestamp:"2026-03-01T04:30:51+03:30",air_temp_c:24};
  const data=dashboardSeries([{reading},{reading},{reading:next},
    {reading:{...reading,station_id:"B",timestamp:"2026-03-01T05:30"}},
    {reading:{...reading,zone_id:"south",timestamp:"2026-03-01T06:30"}},
    {reading:{...reading,timestamp:"2026-03-02T04:32"}}],reading,null);
  assert.deepEqual(Object.keys(data),["temp","rh","light","co2"]);
  for(const {a,b} of Object.values(data)){
    assert.equal(a.length,2);
    assert.equal(b.length,2);
    assert.ok(a[1].minute>a[0].minute);
  }
  assert.equal(data.temp.va,24);
  assert.equal(data.light.va,0);
  assert.equal(data.light.vb,10);
});

test("live reading replaces its timestamp without inventing missing outdoor values",()=>{
  const reading={timestamp:"2026-03-01T04:30",zone_id:"z",air_temp_c:22};
  const result=dashboardSeries([{reading}],reading,{reading:{...reading,air_temp_c:23}});
  assert.deepEqual(result.temp.a,[{minute:270,value:23}]);
  assert.deepEqual(result.temp.b,[]);
  assert.deepEqual(result.co2.a,[]);
});
