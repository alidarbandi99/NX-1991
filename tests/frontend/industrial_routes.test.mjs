import assert from "node:assert/strict";
import test from "node:test";
import { industrialRoutes } from "../../frontend/app/industrial/industrial_routes.js";
import { batchVolumeControlId, destinations, preferenceIds, preferencePages } from "../../frontend/app/settings/settings_routes.js";

test("settings and industrial overview share canonical navigation anchors without altering command scope", () => {
  for (const [key, route] of Object.entries({"ecalert":"safety","pumpalert":"safety","calibration":"equipment","equipment":"equipment","equipmentio":"equipment","sensors":"equipment","plc":"plc","probe":"plc","gateway":"ble","monitor":"monitor","tanks":"tanks","safety":"safety"})) {
    assert.deepEqual(destinations[key], ["stocks", industrialRoutes[route]]);
  }
  assert.equal(industrialRoutes.automatic, industrialRoutes.safety);
  assert.equal(industrialRoutes.manual, "stockObservationForm");
  assert.equal(destinations.injection[1], "stockInjectionPanel");
  assert.equal(industrialRoutes.session, "stockSessionPreview");
  assert.equal(preferencePages.batch[1], batchVolumeControlId);
  assert.ok(!Object.values(preferenceIds).includes(batchVolumeControlId));
});
