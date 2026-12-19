import test from "node:test";
import assert from "node:assert/strict";
import messages from "../../frontend/i18n/climate/climate_engineering_messages.js";
import climateMessages from "../../frontend/i18n/climate/climate_messages.js";
import { climateMeasurementFields } from "../../frontend/app/climate/climate_shared_context.js";

test("engineering labels and results are centralized in all six locales", () => {
  const keys=Object.keys(messages.en);
  assert.ok(keys.length>=88);
  for (const locale of ["en","fa","de","es","nl","zh"]) {
    assert.deepEqual(Object.keys(messages[locale]),keys);
    for(const key of keys) {
      assert.ok(messages[locale][key].trim(),locale+" "+key);
      assert.equal(climateMessages[locale][key],messages[locale][key]);
    }
  }
  for(const locale of ["fa","de","es","nl","zh"]) {
    assert.notEqual(messages[locale]["science.engField_indoor_temp_c"],messages.en["science.engField_indoor_temp_c"]);
  }
});

test("shared measurement contract includes each real observation once", () => {
  const keys=climateMeasurementFields.map(([key])=>key);
  assert.equal(keys.length,new Set(keys).size);
  assert.deepEqual(keys.slice(0,2),["air_temp_c","rh_percent"]);
  for(const key of ["leaf_temp_c","rootzone_temp_c","rootzone_vwc_percent","outside_temp_c","outside_rh_percent","illuminance_lux","outside_illuminance_lux","outside_radiation_w_m2","ppfd_umol_m2_s","co2_ppm","outside_co2_ppm","wind_m_s"]) assert.ok(keys.includes(key),key);
});
