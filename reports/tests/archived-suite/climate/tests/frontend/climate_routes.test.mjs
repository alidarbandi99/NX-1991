import test from "node:test";
import assert from "node:assert/strict";
import { climateDetailKeys, detailRoutes, measurementActions, setClimateModuleView } from "../../frontend/app/climate/climate_routes.js";

test("the climate module owns all shell detail routes without duplicate registrations", () => {
  assert.deepEqual(new Set(climateDetailKeys),new Set([...Object.keys(detailRoutes),...measurementActions]));
  assert.equal(new Set(climateDetailKeys).size,climateDetailKeys.length);
  for (const key of ["readings","engineering","ventilation","thermal","scenario","online","history","report"]) {
    assert.ok(climateDetailKeys.includes(key),key);
  }
});

test("one module root owns overview and detail visibility", () => {
  const root = {hidden:true};
  const overview = {hidden:false,classList:{toggle(name,value){assert.equal(name,"is-hidden");overview.inactive=value;}}};
  const detail = {hidden:true};
  const nodes = {climateModule:root,climateV4:overview,climateDetailPanel:detail};
  const doc = {getElementById:id=>nodes[id]};
  setClimateModuleView(doc,"climate","overview");
  assert.deepEqual([root.hidden,overview.hidden,detail.hidden,overview.inactive],[false,false,true,false]);
  setClimateModuleView(doc,"climate","readings");
  assert.deepEqual([root.hidden,overview.hidden,detail.hidden],[false,true,false]);
  setClimateModuleView(doc,"dashboard",null);
  assert.deepEqual([root.hidden,detail.hidden,overview.inactive],[true,true,true]);
});
