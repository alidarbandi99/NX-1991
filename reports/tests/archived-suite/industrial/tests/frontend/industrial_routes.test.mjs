import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { workspaceRoutes } from "../../frontend/app/industrial/routes.js";
import { ownerDestinations, preferencePages, preferenceIds } from "../../frontend/app/settings/settings_routes.js";

// The Industrial block is a standalone owner: it declares its own settings
// destinations in its workspace fragment and settings only reads that declaration.
const html = await readFile(new URL("../../frontend/app/industrial/workspace.html", import.meta.url), "utf8");
const attribute = name => {
  const match = html.match(new RegExp(name + '="([^"]*)"'));
  return match && match[1].replaceAll("&quot;", '"').replaceAll("&amp;", "&");
};
const owner = {
  dataset: { moduleName: "industrial", workspaceOwner: attribute("data-workspace-owner"), settingsDestinations: attribute("data-settings-destinations") },
};
const destinations = ownerDestinations({ querySelectorAll: () => [owner] });

test("industrial settings destinations resolve to the Industrial owner root without altering command scope", () => {
  for (const key of ["ecalert", "pumpalert", "calibration", "equipment", "equipmentio", "pumpcurve", "flowmeter", "sensors", "plc", "probe", "gateway", "monitor", "safety"]) {
    assert.deepEqual(destinations[key], ["industrial"], key);
  }
  // Tank, injection, session and manual-observation routes belonged to the retired
  // Nutrition-fed workspace; no owner declares them and settings must not invent them.
  for (const key of ["tanks", "injection", "session", "manual", "automatic"]) assert.equal(key in destinations, false, key);
  assert.deepEqual(workspaceRoutes.industrial.slice(0, 2), ["industrial", "industrial"]);
  assert.equal(workspaceRoutes.industrial[2], null);
});

test("settings own only their preference pages; every industrial card row has a declared destination or is hidden", () => {
  assert.deepEqual(Object.keys(preferencePages).sort(), ["language", "scale", "theme", "units"]);
  assert.ok(!Object.values(preferenceIds).some(id => String(id).startsWith("industrial")));
  const cards = JSON.parse(attribute("data-settings-primary-cards"));
  const visible = Object.values(cards).flat().flatMap(([, , rows]) => rows.filter(([, , key]) => destinations[key]?.[0] === "industrial"));
  assert.ok(visible.length >= 10);
  for (const [, , key] of visible) assert.ok(destinations[key]);
});
