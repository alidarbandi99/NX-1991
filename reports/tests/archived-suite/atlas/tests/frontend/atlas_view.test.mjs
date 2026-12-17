import test from "node:test";
import assert from "node:assert/strict";
import { readAtlasView, rememberAtlasView, matchesView, viewportRequest } from "../../frontend/app/atlas/atlas_view.js";

test("Atlas restores the camera only for the matching geometry and rejects invalid zoom",()=>{
  const storage = new Map();
  const record={id:"r1",field:{field_id:"field1",box:[57,27,57.01,27.01]}};
  const camera={center:[.62,.41],level:16};
  const original=Object.getOwnPropertyDescriptor(globalThis,"localStorage");
  try {
    Object.defineProperty(globalThis,"localStorage",{configurable:true,value:{
      getItem:key=>storage.get(key),setItem:(key,value)=>storage.set(key,value)
    }});
    for (const layer of ["road","tcc","map","fcc"]) {
      assert.equal(rememberAtlasView(record,layer,camera,true),true);
      const recovered=readAtlasView();
      assert.equal(matchesView(recovered,{...record,id:"newer-report"}),true);
      assert.equal(matchesView(recovered,{...record,field:{...record.field,box:[57,27,57.02,27.01]}}),false);
      assert.equal(recovered.layer,layer);
      assert.deepEqual(recovered.center,camera.center);
      assert.equal(recovered.level,camera.level);
      assert.equal(recovered.resume,true);
    }
    assert.equal(rememberAtlasView(record,"bad",camera,true),false);
    rememberAtlasView(record,"map",{...camera,level:99},true);
    assert.equal(readAtlasView().center,undefined);
    rememberAtlasView(record,"map",{...camera,center:[-1,1]},true);
    assert.equal(readAtlasView().resume,undefined);
    storage.set([...storage.keys()][0],"broken");
    assert.equal(readAtlasView(),null);
  } finally {
    if (original) Object.defineProperty(globalThis,"localStorage",original);
    else delete globalThis.localStorage;
  }
});

test("WMS uses the correct 1080p axes and the same Web Mercator centre and pixel aspect",()=>{
  const world=2*Math.PI*6378137;
  for (const layer of ["map","tcc","fcc"]) {
    for (const [width,height] of [[320,480],[430,300],[1366,768],[1080,1920]]) {
      const {url,w,h}=viewportRequest(layer,[.65,.41],16,width,height);
      const params=new URL(url).searchParams;
      assert.equal(params.get("CRS"),"EPSG:3857");
      assert.equal(params.get("WIDTH"),String(w));
      assert.equal(params.get("HEIGHT"),String(h));
      assert.equal(params.get("LAYERS").endsWith("_"+layer),true);
      assert.deepEqual([w,h],width>=height?[1920,1080]:[1080,1920]);
      const [west,south,east,north]=params.get("BBOX").split(",").map(Number);
      assert.ok(Math.abs((west+east)/(2*world)-.15)<1e-10);
      assert.ok(Math.abs((south+north)/(2*world)-.09)<1e-10);
      assert.ok(Math.abs((east-west)/(north-south)-w/h)<1e-8);
    }
  }
  assert.equal(viewportRequest("road",[.5,.5],16,360,500),null);
  assert.equal(viewportRequest("tcc",[0,.5],10,360,500),null);
});
