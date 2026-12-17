import test from "node:test";
import assert from "node:assert/strict";
import { terrariumHeight, terrainTileAt, terrainMeshLocations, projectTerrain } from "../../frontend/app/atlas/land_terrain.js";
test("Terrarium documented height decoding preserves negative, zero and fractional elevations",()=>{
  assert.equal(terrariumHeight(128,0,0),0);
  assert.equal(terrariumHeight(127,255,128),-.5);
  assert.equal(terrariumHeight(137,219,68),2523.265625);
  assert.throws(()=>terrariumHeight(256,0,0));
});
test("terrain tile coordinates use bounded real Web Mercator endpoint",()=>{
  const tile=terrainTileAt(0,0,0);
  assert.equal(tile.url,"https://elevation-tiles-prod.s3.amazonaws.com/terrarium/0/0/0.png");
  assert.deepEqual([tile.x,tile.y],[128,128]);
  assert.throws(()=>terrainTileAt(181,0));
});
test("mesh covers image's actual UTM extent and uses real heights in oblique projection",()=>{
  const grid={epsg:32640,west:500000,north:3000000,width:6,height:6};
  const calls=[];
  const mesh=terrainMeshLocations(grid,(_from,_to,point)=>{calls.push(point);return [57+(point[0]-500000)/100000,27+(point[1]-3000000)/100000];});
  assert.equal(mesh.points.length,9);
  assert.deepEqual(calls[0],[500000,3000000]);
  assert.deepEqual(calls.at(-1),[500060,2999940]);
  const points=mesh.points.map(p=>({...p,z:p.u*20}));
  const projected=projectTerrain({...mesh,points,min:0,max:20},0,50,768,512);
  assert.equal(projected.length,9);
  assert.ok(projected.every(p=>Number.isFinite(p.sx)&&Number.isFinite(p.sy)&&Number.isFinite(p.depth)));
  assert.notEqual(projected[0].sy,projected[2].sy);
});
