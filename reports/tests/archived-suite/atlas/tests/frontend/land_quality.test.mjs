import test from "node:test";
import assert from "node:assert/strict";
import { BAND_KEYS, RASTER_INDEX_KEYS, rasterIndex, validateRaster, evidenceQuality, rasterSeries, rasterDisplayRange } from "../../frontend/app/atlas/land_raster.js";

const encode=values=>globalThis.btoa(values.map(v=>String.fromCharCode(v&255,v>>8)).join(""));
function raster(scl,mask){
  const root="https://e84-earth-search-sentinel-data.s3.us-west-2.amazonaws.com/sentinel-2-c1-l2a/test/";
  const vals={green:2000,red:1000,rededge1:2500,nir:6000,nir08:5000,swir16:2500};
  const bands=Object.fromEntries(BAND_KEYS.map(key=>[key,{href:root+key+".tif",scale:key==="scl"?1:.0001,offset:0,nodata:0,raw:encode(key==="scl"?scl:scl.map(()=>vals[key]))}]));
  return {kind:"raster",box:[57.1,27.2,57.11,27.21],source:"https://earth-search.aws.element84.com/v1/collections/sentinel-2-c1-l2a/items/S2A_TEST_12345678",provider:"earth",scene:{id:"S2A_TEST_12345678",datetime:"2025-01-01T00:00:00Z"},retrieved:"2025-01-02T00:00:00Z",grid:{epsg:32640,width:scl.length,height:1,west:500000,north:3000000},bands,footprint:mask===undefined?undefined:encode(mask),resolution_m:20,cloud_masked:true};
}
test("field footprint excludes outside grid but retains cloud and nodata in denominator",()=>{
  const d=raster([4,4,9,0,0],[1,1,1,1,0]);
  const r=rasterIndex(d,"ndvi");
  assert.equal(r.count,2);assert.equal(r.field_count,4);assert.equal(r.valid_percent,50);
  assert.equal(r.quality,"limited");assert.equal(r.clear_percent,50);
  assert.throws(()=>validateRaster(raster([4],[0])));
  assert.throws(()=>validateRaster(raster([0],[2])));
});
test("minimum sample and clear coverage policy is explicit and legacy evidence is unknown",()=>{
  assert.equal(evidenceQuality(rasterIndex(raster(Array(9).fill(4),Array(9).fill(1)),"ndvi")),"adequate");
  assert.equal(rasterIndex(raster([4],[1]),"ndvi").quality,"limited");
  assert.equal(rasterIndex(raster([4]),"ndvi").quality,"unknown");
  assert.equal(rasterIndex(raster([0],[0]),"ndvi").mean,null);
});
test("separate surface and vegetation scopes preserve water for water detection",()=>{
  const d=raster([4,5,6,9],[1,1,1,1]);
  assert.equal(rasterIndex(d,"ndwi").count,3);
  assert.equal(rasterIndex(d,"ndvi","land").count,2);
  assert.equal(rasterIndex(d,"ndre","vegetation").count,1);
  assert.equal(rasterIndex(d,"ndre").vegetation_percent,100/3);
  assert.throws(()=>rasterIndex(d,"ndvi","invalid"));
});
test("all eleven index formulas agree with independent calibrated reflectance arithmetic",()=>{
  const d=raster([4],[1]);
  const expected={ndvi:5/7,ndmi:1/3,ndwi:-.5,ndre:1/3,savi:1.5*.5/1.2,msavi2:(2.2-Math.sqrt(2.2**2-4))/2,evi2:2.5*.5/1.84,gndvi:.5,msi:.5,mndwi:-.05/.45,cire:1};
  assert.equal(RASTER_INDEX_KEYS.length,11);
  for(const [key,value] of Object.entries(expected)){
    const r=rasterIndex(d,key);
    assert.equal(r.count,1,key);assert.ok(Math.abs(r.mean-value)<1e-12,key+": "+r.mean);
  }
});

test("actual acquisition history is chronological and deduplicates repeated downloads",()=>{
  const early=raster(Array(9).fill(4),Array(9).fill(1));
  const late={...early,scene:{...early.scene,datetime:"2025-01-03T00:00:00Z"}};
  const limited={...raster([4],[1]),scene:early.scene};
  const points=rasterSeries([late,limited,early],"ndvi");
  assert.equal(points.length,2);
  assert.equal(points[0].date,early.scene.datetime);
  assert.equal(points[0].quality,"adequate");
  assert.equal(points[1].date,late.scene.datetime);
  assert.deepEqual(rasterDisplayRange("msi"),[0,3]);
  assert.deepEqual(rasterDisplayRange("cire"),[-1,5]);
});
