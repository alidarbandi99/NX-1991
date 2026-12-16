import test from "node:test";
import assert from "node:assert/strict";
import { EARTH,COLLECTION } from "../../frontend/app/atlas/land_core.js";
import { rasterIndex,scoutingBands,RASTER_INDEX_KEYS } from "../../frontend/app/atlas/land_raster.js";
import { fieldWalk } from "../../frontend/app/atlas/atlas_scouting.js";
import { walkText } from "../../frontend/app/atlas/atlas_walk_text.js";
import { latestAtlasRaster } from "../../frontend/app/atlas/mobile_atlas.js";

const id="S2A_SCOUTING_TEST";
const packed=values=>globalThis.btoa(values.map(v=>String.fromCharCode(v&255,v>>8)).join(""));
function scene(change=()=>({})){
  const base={green:1200,red:1000,rededge1:2000,nir:5000,nir08:5000,swir16:2000,scl:4};
  const pixels=Array.from({length:144},(_,i)=>({...base,...change(i%12,Math.floor(i/12))}));
  const bands={};
  for(const key of Object.keys(base)){
    bands[key]={href:"https://e84-earth-search-sentinel-data.s3.us-west-2.amazonaws.com/sentinel-2-c1-l2a/"+key+".tif",
      nodata:0,scale:key==="scl"?1:.0001,offset:0,raw:packed(pixels.map(p=>p[key]))};
  }
  return {kind:"raster",box:[57,27,57.003,27.003],provider:"earth",source:EARTH+"/collections/"+COLLECTION+"/items/"+id,
    scene:{id,datetime:"2026-04-15T00:00:00Z"},retrieved:"2026-04-16T00:00:00Z",grid:{width:12,height:12,west:500000,north:3000000,epsg:32640},
    resolution_m:20,cloud_masked:true,bands,footprint:packed(pixels.map(()=>1))};
}
const expected={ndvi:2/3,ndmi:3/7,ndwi:-.38/.62,ndre:3/7,savi:.6/1.1,msavi2:(2-Math.sqrt(.8))/2,
  evi2:1/1.74,gndvi:.38/.62,msi:.4,mndwi:-.08/.32,cire:1.5};
for(const key of RASTER_INDEX_KEYS)test("calibrated "+key,()=>{
  const d=scene();
  const stat=scoutingBands(d).indices[key];
  assert.ok(Math.abs(stat.mean-expected[key])<1e-10);
  assert.deepEqual(stat,rasterIndex(d,key,stat.scope));
});
test("points to drier northwest and wetter southeast without treating MSI as independent",()=>{
  const d=scene((x,y)=>({swir16:x<6&&y<6?4000:x>=6&&y>=6?1000:2000}));
  const result=fieldWalk(d,"open");
  assert.deepEqual(result.zones.map(z=>z.flags),[["dry"],[],[],["moist"]]);
  assert.equal(fieldWalk(d,"greenhouse").state,"roof");
});
test("clouds, soil and missing footprint never become dry foliage",()=>{
  for(const scl of [5,8,9,10])assert.equal(fieldWalk(scene(()=>({scl})),"open").state,"limited");
  const d=scene();delete d.footprint;
  assert.equal(fieldWalk(d,"open").state,"limited");
  assert.equal(fieldWalk(scene(),"open").state,"even");
});
test("surface water requires water classification as well as both spectral signals",()=>{
  const water=scl=>scene((x,y)=>x>=6&&y<6?{scl,green:4500,nir:300,swir16:200}:{});
  assert.deepEqual(fieldWalk(water(6),"open").zones[1].flags,["pond"]);
  assert.ok(!fieldWalk(water(5),"open").zones[1].flags.includes("pond"));
});
test("lower cover and pigment screen correctly, translated instructions exist",()=>{
  const d=scene((x,y)=>x<6&&y>=6?{nir:3200,nir08:3200}:{});
  assert.deepEqual(fieldWalk(d,"open").zones[2].flags,["thin","pale"]);
  for(const locale of ["fa","en","zh","de","nl","es"])for(const key of ["pond","dry","moist","thin","pale"]){
    assert.ok(walkText(locale)(key+"Do").length>8);
  }
});
test("report prefers acquisition time over save time or a newer base map",()=>{
  const record={data:scene(),saved:"2026-04-16"};
  assert.equal(latestAtlasRaster([{data:{kind:"worldcover"},saved:"2026-04-18"},record,
    {data:{kind:"raster",scene:{datetime:"2026-03-01"}},saved:"2026-04-17"}]),record);
});
test("excluded footprint and sparse evidence cannot generate a quadrant diagnosis",()=>{
  const d=scene((x,y)=>x<6&&y<6?{scl:0,swir16:4200}:{});
  d.footprint=packed(Array.from({length:144},(_,i)=>i%12<6&&i<72?0:1));
  assert.deepEqual(fieldWalk(d,"open").zones[0].flags,[]);
  const sparse=scene((x,y)=>x<6&&y<6?{scl:y<4?9:4,swir16:4200}:{});
  assert.deepEqual(fieldWalk(sparse,"open").zones[0].flags,[]);
  assert.equal(fieldWalk(sparse,"fallow").state,"limited");
});
