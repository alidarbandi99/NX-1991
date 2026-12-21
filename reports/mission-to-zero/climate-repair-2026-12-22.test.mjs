import test from "node:test";
import assert from "node:assert/strict";
import {createReadingForm} from "../../frontend/app/climate/climate_reading_form.js";
import {localReply} from "../../frontend/app/climate/climate_dialogue.js";
import {onlineClimateContext,onlineContext} from "../../frontend/app/climate/climate_online.js";
import {snapshotWindow} from "../../frontend/app/climate/climate_window.js";
import {climateJournalPoints} from "../../frontend/app/climate/climate_visuals.js";
import {lightPairs} from "../../frontend/app/climate/climate_shared_context.js";
const field=value=>({value:String(value),setAttribute(){},removeAttribute(){}});
test("invalid optional light cannot blank valid VPD inputs, explicit save rejects it",()=>{
 const fields={climateTimestamp:field("2026-12-22T09:00"),climateZone:field("A"),climateStation:field(""),climateExpertCrop:field("pepper"),climateExpertPeriod:field("day"),climateTargetReference:field("Reference test document")};
 const inputs=new Map(Object.entries({air_temp_c:28,rh_percent:75,leaf_temp_c:27,ppfd_umol_m2_s:40000,leaf_vpd_target_min_kpa:.5,leaf_vpd_target_max_kpa:1.2}).map(([k,v])=>[k,{input:field(v)}]));
 const spectra=new Map(lightPairs.map(x=>[x[3],{select:field("")}]));
 const {payload}=createReadingForm({q:id=>fields[id],t:k=>k,inputs,spectra,substrate:field(""),rangeInputs:new Map(),getSettings:()=>({excluded:()=>false}),getEquipment:()=>({payload:()=>({ventilation_on:true})}),getBank:()=>({})});
 const issues=[],data=payload({preview:true,issues});
 assert.equal(data.air_temp_c,28);assert.equal(data.rh_percent,75);assert.equal(data.leaf_vpd_target_min_kpa,.5);
 assert.equal(data.ppfd_umol_m2_s,undefined);assert.equal(data.ventilation_on,true);assert.match(issues.join(" "),/10000/);
 assert.throws(()=>payload(),/10000/);
});
test("local hello, thanks, real values, follow-up, and missing reading",()=>{
 const report={reading:{crop:"pepper",air_temp_c:28,rh_percent:75,zone_id:"SECRET",station_id:"PRIVATE",period:"day"},physics:{air_vpd_kpa:.945},light_snapshot:{inside:{ppfd_umol_m2_s:540}}};
 const snap={report,analysis:snapshotWindow(report,{greenhouse_climate_profiles:{pepper:{rh_percent:{min:50,max:70},source:"source"}}},"general")};
 assert.match(localReply("سلام","fa",[],null).answer,/سلام/);
 assert.match(localReply("ممنون","fa",[],null).answer,/خواهش/);
 assert.match(localReply("رطوبت","fa",[],snap).answer,/بالاتر/);
 assert.match(localReply("چرا","fa",[{role:"user",content:"رطوبت"}],snap).answer,/بالاتر/);
 assert.match(localReply("دمای گلخانه چقدر است؟","fa",[],null).answer,/تنظیمات/);
 assert.equal(snap.analysis.rows.find(x=>x.key==="ppfd_umol_m2_s").current,540);
 const remote=onlineClimateContext(snap);
 assert.match(remote,/air_temp_c:28/);assert.match(remote,/rh_percent:75/);assert.match(remote,/ppfd_umol_m2_s:540/);
 assert.doesNotMatch(remote,/SECRET|PRIVATE|zone_id|station_id/);
 assert.deepEqual(onlineContext([],"hello",remote.length),[]);
});
test("actual two-sided journal series use measured or normalized light, not synthetic samples",()=>{
 const row=(timestamp,a,b)=>({reading:{timestamp,air_temp_c:a,outside_temp_c:b,rh_percent:70,outside_rh_percent:60,co2_ppm:700,outside_co2_ppm:420},light_snapshot:{inside:{ppfd_umol_m2_s:a*10},outside:{ppfd_umol_m2_s:b*20}}});
 const entries=[row("2026-12-22T09:00:00+03:30",25,20),row("2026-12-22T12:00:00+03:30",28,23)];
 for(const key of ["air_temp_c","outside_temp_c","rh_percent","outside_rh_percent","co2_ppm","outside_co2_ppm","ppfd_umol_m2_s","climateOutsidePpfd"])assert.equal(climateJournalPoints(entries,key).length,2);
 assert.equal(climateJournalPoints(entries.slice(0,1),"air_temp_c").length,1);
});
