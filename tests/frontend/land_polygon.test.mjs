import test from "node:test";
import assert from "node:assert/strict";
import {polygonBounds,validatePolygon,polygonAreaHectares,pointInPolygon,areaHectares,fieldGeometryKey} from "../../frontend/app/atlas/land_core.js";
import {fieldRecord,reportRecord} from "../../frontend/app/atlas/land_layers.js";
const triangle=[[57.1,27.2],[57.11,27.2],[57.1,27.21]],box=polygonBounds(triangle);
test("triangle footprint excludes bounding rectangle exterior; area is near half",()=>{
  assert.equal(pointInPolygon([57.101,27.201],triangle),true);
  assert.equal(pointInPolygon([57.109,27.209],triangle),false);
  assert.equal(pointInPolygon(triangle[0],triangle),true);
  assert.ok(Math.abs(polygonAreaHectares(triangle)/areaHectares(box)-.5)<.001);
  assert.deepEqual(validatePolygon(triangle,box),triangle);
});
test("reject self-crossing, degenerate and mismatched polygon",()=>{
  assert.throws(()=>validatePolygon([[0,0],[.1,.1],[0,.1],[.1,0]]));
  assert.throws(()=>validatePolygon([[0,0],[.1,.1],[.2,.2]]));
  assert.throws(()=>validatePolygon(triangle,[57,27,57.11,27.21]));
});
test("archive persists real geometry and area, isolates geometry revisions",()=>{
  const field=fieldRecord({name:"A",use:"open",box,polygon:triangle,field_id:"field-123"});
  assert.deepEqual(reportRecord({id:"report",saved:"2025-01-01",field,data:null}).field,field);
  assert.equal(field.area_ha,polygonAreaHectares(triangle));
  assert.equal(fieldGeometryKey({...field,name:"B"}),fieldGeometryKey(field));
  assert.notEqual(fieldGeometryKey({...field,polygon:null}),fieldGeometryKey(field));
});

test("backtracking edges are rejected, ordinary collinear intermediate vertices are permitted",()=>{
  assert.throws(()=>validatePolygon([[0,0],[.1,0],[.05,0],[.1,.1],[0,.1]]));
  assert.doesNotThrow(()=>validatePolygon([[0,0],[.05,0],[.1,0],[.1,.1],[0,.1]]));
});
