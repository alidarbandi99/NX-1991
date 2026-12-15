import test from "node:test";
import assert from "node:assert/strict";
import { manualEngineeringValues, manualReadingContext, collectClimateReports } from "../../frontend/app/climate/climate_shared_context.js";

test("manual transfer preserves zero, ignores unknowns and does not invent scenario or light inputs", () => {
  const reading = {air_temp_c:25,rh_percent:0,outside_temp_c:0,outside_rh_percent:null,wind_m_s:0,
    leaf_temp_c:23,ppfd_umol_m2_s:500,zone_id:"A",timestamp:"2026-12-15T10:00:00+03:30"};
  assert.deepEqual(manualEngineeringValues(reading), {
    indoor_temp_c:25,indoor_rh_percent:0,outdoor_temp_c:0,leaf_temp_c:23,wind_m_s:0,leaf_air_offset_c:-2,
  });
  assert.deepEqual(manualEngineeringValues(null), {});
  assert.deepEqual(manualReadingContext(reading), {
    zone_id:"A",station_id:null,timestamp:reading.timestamp,crop:null,period:null,
  });
});

test("session bundle keeps independent results and excludes invalidated or missing reports", () => {
  const light={inputs:{crop:"pepper"},dli_mol_m2_day:12};
  const vent={inputs:{volume_m3:500},feasible:false};
  assert.equal(collectClimateReports({manual:null,light:null}),null);
  assert.deepEqual(collectClimateReports({light,vent,manual:null}),{
    schema_version:1,scope:"independent_session_reports",reports:{light,vent},automatic_actuator_commands:[],
  });
});

test("missing leaf data never invents a simulated leaf offset; zero remains valid", () => {
  assert.deepEqual(manualEngineeringValues({air_temp_c:25,rh_percent:0}),{indoor_temp_c:25,indoor_rh_percent:0});
  assert.equal(manualEngineeringValues({air_temp_c:25,leaf_temp_c:25}).leaf_air_offset_c,0);
  assert.equal(manualEngineeringValues({outside_co2_ppm:420}).outdoor_co2_ppm,420);
});
