import assert from "node:assert/strict";
import test from "node:test";
const {createInjectionExecutionView} = await import("../../frontend/app/industrial/injection_execution_view.js");
const {createManualAcidSimulation} = await import("../../frontend/app/industrial/manual_acid_simulation.js");
class El {
  constructor(tag){this.tagName=tag;this.children=[];this.dataset={};this.events={};this.attrs={};this.classList={add(){}};this.value="";this.textContent="";this.disabled=false;}
  append(...children){for(const c of children){if(typeof c==="object")c.parentElement=this;this.children.push(c);}}
  insertBefore(child, reference){const i=this.children.indexOf(reference);if(i<0)throw Error("Unknown reference");child.parentElement=this;this.children.splice(i,0,child);}
  createTHead(){const n=new El("thead");this.append(n);return n;}
  createTBody(){const n=new El("tbody");this.append(n);return n;}
  get selectedIndex(){return this.children.length?0:-1;}
  replaceChildren(...children){this.children=[];this.textContent="";this.append(...children);}
  addEventListener(name,fn){this.events[name]=fn;}
  setAttribute(name,val){this.attrs[name]=val;}
  insertRow(){const n=new El("tr");this.append(n);return n;}
  insertCell(){const n=new El("td");this.append(n);return n;}
  get valueAsNumber(){return this.value===""?NaN:Number(this.value);}
}
globalThis.Option = class extends El {constructor(text,value){super("option");this.textContent=text;this.value=String(value);}};
globalThis.document = {createElement: tag=>new El(tag),createElementNS:(ns,tag)=>{const n=new El(tag);n.namespaceURI=ns;return n;}};
const all=(root,tag)=>[...(root.tagName===tag?[root]:[]),...root.children.flatMap(n=>typeof n==="object"?all(n,tag):[])];
const byKey=(root,key)=>all(root,"button").find(n=>n.dataset.i18n===key);
function result(payload){const setpoints=payload.steps[0].setpoints, channels=Object.keys(setpoints).sort(), zero=Object.fromEntries(channels.map(c=>[c,0]));return {mode:"simulation",physical_actuation:false,stopped:true,channels,receipts:[setpoints,zero].map((s,i)=>({sequence:i+1,acknowledged:true,setpoints:s,readback_registers:channels.map(c=>Math.round(s[c]*100))}))};}
const submit=form=>form.events.submit({preventDefault(){}});
test("private UI exposes direct, A/B and all 12 individual channels and exports only valid receipts",async()=>{
 const payloads=[]; const {panel}=createInjectionExecutionView({api:{rehearseInjection:async p=>{payloads.push(p);return result(p)}},t:k=>k,getLocale:()=>"en"});
 const mode=all(panel,"select")[0], form=all(panel,"form")[0], pdf=byKey(panel,"industrial.report.pdf");
 assert.equal(pdf.disabled,true);
 for(const [topology,channels] of [["direct",["direct"]],["ab",["A","B"]],["twelve",[..."ABCDEFGHIJKL"]]]){
   mode.value=topology;mode.events.change();
   const fields=all(form,"input");assert.equal(fields.length,channels.length);
   for(let i=0;i<fields.length;i++)fields[i].value=String(i+.25);
   await submit(form);
   assert.deepEqual(Object.keys(payloads.at(-1).steps[0].setpoints),channels);
   assert.equal(pdf.disabled,false);
   fields[0].value="50";fields[0].events.input();
   assert.equal(pdf.disabled,true);
 }
});
test("late receipt after topology change cannot publish or enable report",async()=>{
 let resolve;
 const {panel}=createInjectionExecutionView({api:{rehearseInjection:p=>new Promise(r=>resolve=()=>r(result(p)))},t:k=>k,getLocale:()=>"en"});
 const form=all(panel,"form")[0], mode=all(panel,"select")[0], pdf=byKey(panel,"industrial.report.pdf");
 const pending=submit(form);mode.value="twelve";mode.events.change();resolve();await pending;
 assert.equal(pdf.disabled,true);assert.equal(all(panel,"table").length,0);
});
test("wrong readback, missing acknowledgement and authorization never become exportable",async()=>{
 for(const mutate of [r=>r.receipts[0].readback_registers[0]=1,r=>r.receipts[0].acknowledged=false,r=>r.physical_actuation=true]){
  const {panel}=createInjectionExecutionView({api:{rehearseInjection:async p=>{const r=result(p);mutate(r);return r}},t:k=>k,getLocale:()=>"en"});
  await submit(all(panel,"form")[0]); assert.equal(byKey(panel,"industrial.report.pdf").disabled,true);assert.equal(all(panel,"table").length,0);
 }
});
test("manual acid simulation rejects inconsistent response and stops on operator action",async()=>{
 const replay=async p=>({session_trace:{session_id:p.session_id,source:"bounded_software_simulation",hardware_command:false,execution_authorized:false,calibration_verified:false,stop_latched:false,target_ph:p.target_ph,processed_count:p.steps.length,unprocessed_count:0,rows:p.steps.map(s=>({...s,ph_error:s.ph-p.target_ph,accepted:true,stop_reason:null}))}});
 const {panel}=createManualAcidSimulation({api:{replayAcidSimulation:replay},t:k=>k,getLocale:()=>"en"});
 const inputs=all(panel,"input");inputs[0].value="6";inputs[1].value="3";inputs[2].value="0";inputs[3].value="7";
 byKey(panel,"industrial.sim.start").onclick(); await byKey(panel,"industrial.sim.next").onclick(); 
 assert.equal(byKey(panel,"industrial.report.pdf").disabled,false);
 byKey(panel,"industrial.sim.stop").onclick();
 assert.equal(byKey(panel,"industrial.sim.next").disabled,true);
 assert.ok(all(panel,"p").some(p=>p.textContent.includes("industrial.sim.stopped")));
});
test("manual acid rejects a response not matching the submitted observation",async()=>{
 const {panel}=createManualAcidSimulation({api:{replayAcidSimulation:async p=>({session_trace:{session_id:p.session_id,source:"bounded_software_simulation",hardware_command:false,execution_authorized:false,calibration_verified:false,stop_latched:false,target_ph:p.target_ph,processed_count:1,unprocessed_count:0,rows:[{elapsed_s:0,ph:5,ph_error:-1,communication_ok:true,accepted:true,stop_reason:null}]}})},t:k=>k,getLocale:()=>"en"});
 const inputs=all(panel,"input");inputs[0].value="6";inputs[1].value="3";inputs[2].value="0";inputs[3].value="7";byKey(panel,"industrial.sim.start").onclick();await byKey(panel,"industrial.sim.next").onclick();
 assert.equal(byKey(panel,"industrial.report.pdf").disabled,true);assert.equal(byKey(panel,"industrial.sim.next").disabled,true);
});
function traceFor(p) {return {session_trace:{session_id:p.session_id,source:"bounded_software_simulation",hardware_command:false,execution_authorized:false,calibration_verified:false,stop_latched:false,target_ph:p.target_ph,processed_count:p.steps.length,unprocessed_count:0,rows:p.steps.map(s=>({...s,ph_error:s.ph-p.target_ph,accepted:true,stop_reason:null}))}};}
test("manual replay discards pending response after edited observation and permits a fresh request",async()=>{
 let resolve, payload; const {panel}=createManualAcidSimulation({api:{replayAcidSimulation:p=>{payload=p;return new Promise(r=>resolve=r)}},t:k=>k,getLocale:()=>"en"});
 const inputs=all(panel,"input");inputs[0].value="6";inputs[1].value="5";inputs[2].value="0";inputs[3].value="7";
 const start=byKey(panel,"industrial.sim.start"),next=byKey(panel,"industrial.sim.next"),pdf=byKey(panel,"industrial.report.pdf");
 start.onclick();const pending=next.onclick();const old=payload;inputs[3].value="6.8";inputs[3].events.input();
 assert.equal(next.disabled,false);resolve(traceFor(old));await pending;assert.equal(pdf.disabled,true);
 const fresh=next.onclick();assert.equal(payload.steps[0].ph,6.8);resolve(traceFor(payload));await fresh;assert.equal(pdf.disabled,false);
});
test("manual operator stop cancels in-flight reply and a restart creates a distinct session",async()=>{
 let resolve,payload;const {panel}=createManualAcidSimulation({api:{replayAcidSimulation:p=>{payload=p;return new Promise(r=>resolve=r)}},t:k=>k,getLocale:()=>"en"});
 const inputs=all(panel,"input");inputs[0].value="6";inputs[1].value="5";inputs[2].value="0";inputs[3].value="7";
 const start=byKey(panel,"industrial.sim.start"),next=byKey(panel,"industrial.sim.next"),stop=byKey(panel,"industrial.sim.stop"),pdf=byKey(panel,"industrial.report.pdf");
 start.onclick();const pending=next.onclick(), first=payload;stop.onclick();resolve(traceFor(first));await pending;assert.equal(next.disabled,true);assert.equal(pdf.disabled,true);
 start.onclick();const fresh=next.onclick();assert.notEqual(payload.session_id,first.session_id);resolve(traceFor(payload));await fresh;assert.equal(pdf.disabled,false);
});
