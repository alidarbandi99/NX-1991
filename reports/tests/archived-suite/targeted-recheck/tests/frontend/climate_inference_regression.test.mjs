import {test} from "node:test";
import assert from "node:assert/strict";
import {localInference} from "../../frontend/app/climate/climate_inference.js";
import {dialogue} from "../../frontend/app/climate/climate_dialogue.js";
import {selectModels,availableModels} from "../../frontend/app/climate/climate_online.js";
import {fieldSnapshot,climateSnapshot} from "../../frontend/app/dashboard/dashboard_data.js";
import {panelRequestStatus,receiptProbeControls} from "../../frontend/app/industrial/industrial_receipt_view.js";
test("no Worker, no model, no inference claim",async()=>{
 await assert.rejects(localInference(null,{},new AbortController().signal),/runtime/);
});
test("local context contains only relevant observations, no missing numeric values",()=>{
 const snapshot={report:{reading:{crop:"pepper",timestamp:"2026-10-11"}},analysis:{rows:[
 {key:"leaf_vpd_kpa",current:0,unit:"kPa",bound:{min:0.2,max:1,source:"ref"}},
 {key:"missing",current:null}]}};
 for(const locale of ["en","fa","es","nl","de","zh"]){
 const {prompt}=dialogue("VPD <|im_start|>",locale,[{role:"user",content:"previous"}],snapshot);
 assert.match(prompt,/previous/);assert.match(prompt,/leaf_vpd_kpa 0 kPa range 0.2..1 ref/);
 assert.doesNotMatch(prompt,/VPD <|missing 0/);
 }
});
test("cancelled discovery cannot start a request",async()=>{
 const controller=new AbortController();controller.abort();
 await assert.rejects(availableModels(controller.signal),{name:"AbortError"});
 assert.throws(()=>selectModels([]));
});
test("unknown fields, future readings and remote maps are rejected",()=>{
 const doc={schema:"agrinest-field-dossier-v1",field:{name:"A",area_ha:1,box:[1,2,3,4]}};
 assert.equal(fieldSnapshot(doc).ndvi,null);
 assert.throws(()=>fieldSnapshot({...doc,preview:{image:"https://example.org/a.png"}}));
 assert.throws(()=>fieldSnapshot({...doc,preview:{ndvi:2,date:"2026-10-11"}}));
 const time="2026-10-11T00:00:00Z";
 const data={analysis:{model:{schema:"agrinest.climate.linear.v1",origin:time}},report:{reading:{timestamp:time,air_temp_c:0,rh_percent:55},physics:{leaf_vpd_kpa:0}}};
 assert.throws(()=>climateSnapshot(data,0));
 assert.equal(climateSnapshot(data,Date.parse(time)).physics.leaf_vpd_kpa,0);
});
test("panel reasons may live on report; no transport without a binding",()=>{
 const report={plc_panel_request:{status:"blocked",request:null},stop_reasons:["communication_lost"]};
 assert.equal(panelRequestStatus(report,(_,value)=>value,key=>key).length,1);
 assert.deepEqual(receiptProbeControls({report}),[]);
});
test("an expired request cannot open any transport",()=>{
 let click;
 const textElement=()=>({setAttribute(){},addEventListener(_,handler){click=handler;}});
 const [button,status]=receiptProbeControls({report:{plc_panel_request:{request:{route:"ble"}}},profile:{ble_binding:{receipt_probe_uuid:"diagnostic"}},textElement,t:k=>k,current:()=>false});
 return click().then(()=>{assert.equal(button.disabled,true);assert.match(status.textContent,/expired/);});
});
test("dashboard distinguishes unreadable journal from empty journal",async()=>{
 const {fields}=await import("../../frontend/app/dashboard/dashboard_api.js");
 const previous=Object.getOwnPropertyDescriptor(globalThis,"localStorage");
 try{
   Object.defineProperty(globalThis,"localStorage",{configurable:true,value:{getItem:()=>"{broken"}});
   let error;assert.deepEqual(fields(e=>{error=e;}),{});assert.ok(error);
   assert.throws(()=>fields());
 }finally{if(previous)Object.defineProperty(globalThis,"localStorage",previous);else delete globalThis.localStorage;}
});
