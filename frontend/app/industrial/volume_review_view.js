import { planningModes as modes } from "./tank_channels.js";
import { numberFormatter } from "../formatting.js";
import { industrialReportActions } from "./industrial_report_actions.js";

// Independent numerical delivery review. It never writes a controller or a
// profile, and never starts a transport, including when a profile is selected.
function readChannelRow(row,{program,review,profile}){
      const {channel,dose,available,pressure,observed}=row;
      if(observed.value!==""){
        if(!dose.value||!Number.isFinite(observed.valueAsNumber)||observed.valueAsNumber<0)return false;
        review.observed_l_per_h[channel]=observed.valueAsNumber;
      }
      if(dose.value===""&&available.value===""&&pressure.value==="")return true;
      if(!(dose.valueAsNumber>0)||!Number.isFinite(dose.valueAsNumber))return false;
      program.doses[channel]=dose.valueAsNumber;
      if(available.value!==""){
        if(!Number.isFinite(available.valueAsNumber)||available.valueAsNumber<0)return false;
        program.available_liters[channel]=available.valueAsNumber;
      }
      if(pressure.value!==""){
        if(!profile?.pumps?.[channel]||!Number.isFinite(pressure.valueAsNumber)||pressure.valueAsNumber<0)return false;
        review.pumps[channel]={...profile.pumps[channel],operating_pressure_bar:pressure.valueAsNumber};
      }
  return true;
}
const near=(a,b)=>Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=1e-9*Math.max(1,Math.abs(a),Math.abs(b));
const positive=v=>Number.isFinite(v)&&v>0;
const textList=list=>Array.isArray(list)&&list.every(x=>typeof x==="string");
const validPlan=result=>result.planning_only===true&&result.authorization==="not_authorized"&&
  result.tank_limit===24&&!Object.prototype.hasOwnProperty.call(result,"controller_draft");
const validDraft=draft=>draft?.hardware_command===false&&draft.authorization==="not_authorized"&&
  draft.requires_operator_review===true;
const validHeader=(result,study)=>result?.schema_version===1&&result.hardware_command===false&&
  ["review_required","calculated_draft"].includes(result.status)&&
  (study?validPlan(result):validDraft(result.controller_draft));
function validFlows(result,review,total){
  return [result.final_flow_l_per_h,result.duration_h].every(positive)&&
    result.input_flow_basis===review.flow_basis&&near(result.input_flow_l_per_h,review.flow_l_per_h)&&
    near(result.duration_h*result.final_flow_l_per_h,total)&&
    near(review.flow_basis==="carrier"?result.carrier_flow_l_per_h:result.final_flow_l_per_h,review.flow_l_per_h)&&
    Number.isFinite(result.simultaneous_capacity?.total_target_flow_l_per_h)&&textList(result.findings);
}
const validAvailable=row=>row.available_liters==null||Number.isFinite(row.available_liters)&&row.available_liters>=0&&
  near(row.available_runtime_h*row.required_flow_l_per_h,row.available_liters);
const validChannel=(row,{result,ids,program})=>ids.includes(row.channel_id)&&positive(row.required_liters)&&
  positive(row.required_flow_l_per_h)&&near(row.required_liters,program.doses[row.channel_id])&&
  near(row.required_flow_l_per_h*result.duration_h,row.required_liters)&&validAvailable(row)&&textList(row.findings);
const validChannels=(result,ids,program)=>Array.isArray(result.channels)&&result.channels.length===ids.length&&
  new Set(result.channels.map(row=>row.channel_id)).size===ids.length&&
  result.channels.every(row=>validChannel(row,{result,ids,program}));
export function createVolumeReviewView({api,t,getLocale,getProfile}) {
  const panel=document.createElement("section");
  panel.id="industrialVolumeReview";
  panel.className="industrial-replay";
  const label=(tag,key)=>{
    const node=document.createElement(tag);node.dataset.i18n=key;node.textContent=t(key);return node;
  };
  const form=document.createElement("form");
  const field=(key,input,host=form)=>{
    const row=document.createElement("label");row.append(label("span",key),input);host.append(row);return row;
  };
  const numeric=(required=false)=>{
    const input=document.createElement("input");input.type="number";input.min="0";input.step="any";input.required=required;return input;
  };
  const choose=(values)=>{
    const select=document.createElement("select");
    for(const [value,key] of values){const option=label("option",key);option.value=value;select.append(option);}
    return select;
  };
  const topology=choose(Object.keys(modes).map(k=>[k,"industrial.execution."+k]));
  topology.value="twelve";
  field("industrial.execution.topology",topology);
  const carrier=numeric(true),carrierRow=field("industrial.volume.carrier",carrier);
  const basis=choose([["final","industrial.volume.final"],["carrier","industrial.volume.carrierFlow"]]);
  field("industrial.stock.injectionBasis",basis);
  const flow=numeric(true);field("industrial.stock.injectionFlow",flow);
  const limit=numeric();
  field("industrial.volume.limit",limit);
  const useProfile=document.createElement("input");useProfile.type="checkbox";
  field("industrial.volume.useProfile",useProfile);
  const channels=document.createElement("div");channels.className="industrial-execution-channels";form.append(channels);
  const run=label("button","industrial.stock.injectionCalculate");run.type="submit";run.className="btn btn--outline";form.append(run);
  const output=document.createElement("div");output.className="industrial-replay-table";output.setAttribute("role","status");
  let revision=0,rows=[],evidence=null;
  const format=value=>value==null?"—":numberFormatter(getLocale()).format(value);
  const findings=items=>items.map(code=>{
    const key="industrial.stock.injectionFinding."+code;
    const message=t(key,{}, {optional:true});
    return message===key ? t("industrial.unknownWarning",{code}) : message;
  }).join("; ");
  function constraints(){
    const capacity=evidence.simultaneous_capacity;
    const rows=evidence.channels;
    const results=[t("industrial.volume.total")+" · "+format(capacity.total_target_flow_l_per_h)+" L/h"];
    const limit=capacity.declared_max_flow_l_per_h;
    if(Number.isFinite(limit)) results.push(t("industrial.volume.reserve")+" · "+format(limit-capacity.total_target_flow_l_per_h)+" L/h");
    const known=rows.filter(row=>Number.isFinite(row.available_runtime_h));
    if(known.length===rows.length){
      const shortest=Math.min(...known.map(row=>row.available_runtime_h));
      const first=known.filter(row=>row.available_runtime_h===shortest).map(row=>row.channel_id);
      results.push(t("industrial.volume.first")+" · "+first.join(", ")+" · "+format(shortest)+" h");
    }else results.push(t("industrial.volume.incomplete")+" · "+rows.filter(row=>row.available_liters==null).map(row=>row.channel_id).join(", "));
    for(const row of known){
      const missing=row.required_liters-row.available_liters;
      if(missing>0)results.push(row.channel_id+" · "+t("industrial.volume.shortage")+" · "+format(missing)+" L");
    }
    return results;
  }
  const lines=()=>!evidence?null:[
    t("industrial.execution."+topology.value),t("industrial.stock.injectionDraft"), t("industrial.stock.injectionStatus."+evidence.status),
    t("industrial.stock.finalFlow")+": "+format(evidence.final_flow_l_per_h),
    t("industrial.stock.injectionCarrierFlow")+": "+format(evidence.carrier_flow_l_per_h),
    t("industrial.stock.duration")+": "+format(evidence.duration_h)+" h",
    t("industrial.volume.limit")+" · "+format(evidence.simultaneous_capacity.declared_max_flow_l_per_h),
    t("industrial.volume.range")+" · "+format(evidence.simultaneous_capacity.min_final_flow_l_per_h)+" – "+format(evidence.simultaneous_capacity.max_final_flow_l_per_h)+" L/h",
    ...constraints(),
    ...evidence.channels.flatMap(row=>{
      const actual=evidence.observed[row.channel_id];
      const target=row.required_flow_l_per_h;
      const lines=[row.channel_id+" | "+format(row.required_liters)+" L | "+format(target)+" L/h"];
      if(Number.isFinite(actual)) lines.push(t("industrial.volume.observed")+" · "+format(actual)+" | Δ "+format(actual-target)+" L/h");
      if(Number.isFinite(row.available_liters)) lines.push(t("industrial.volume.balance")+" · "+format(row.available_liters-row.required_liters)+" L | "+t("industrial.volume.runtime")+" · "+format(row.available_runtime_h)+" h");
      if(row.findings.length) lines.push(findings(row.findings));
      return lines;
    }),
    findings(evidence.findings)
  ].join("\n");
  const actions=industrialReportActions({t,getLocale,readText:lines,title:()=>t("industrial.stock.injectionTitle"),filename:"industrial-volume-review"});
  const invalidate=()=>{revision++;evidence=null;output.replaceChildren();run.disabled=false;actions.refresh();};
  function render(){
    const direct=topology.value==="direct";
    const study=topology.value==="expansion";
    useProfile.disabled=study;
    if(study)useProfile.checked=false;
    carrierRow.hidden=direct;carrier.disabled=direct;
    basis.options[1].disabled=direct;if(direct)basis.value="final";
    channels.replaceChildren();
    rows=modes[topology.value].map(channel=>{
      const group=document.createElement("fieldset");
      const legend=document.createElement("legend");legend.textContent=channel;group.append(legend);
      const dose=numeric(direct),available=numeric(),pressure=numeric();
      field("industrial.volume.dose",dose,group);
      field("industrial.stock.injectionAvailable",available,group);
      field("industrial.stock.injectionOperatingPressure",pressure,group).hidden=study;
      pressure.disabled=study;
      const observed=numeric();
      field("industrial.volume.observed",observed,group);
      channels.append(group);return {channel,dose,available,pressure,observed};
    });
  }
  topology.addEventListener("change",()=>{invalidate();render();});
  form.addEventListener("input",invalidate);
  form.addEventListener("change",invalidate);
  form.addEventListener("submit",async event=>{
    event.preventDefault();invalidate();const current=revision;
    const program={carrier_liters:topology.value==="direct"?0:carrier.valueAsNumber,doses:{},available_liters:{}};
    const review={flow_basis:basis.value,flow_l_per_h:flow.valueAsNumber,pumps:{}};
    const profile=useProfile.checked?getProfile():null;
    const reject=()=>{output.textContent=t("industrial.sim.invalid");};
    if(useProfile.checked&&!profile)return reject();
    if(profile)review.equipment_profile=profile;
    if(!Number.isFinite(program.carrier_liters)||!(review.flow_l_per_h>0)||!Number.isFinite(review.flow_l_per_h))return reject();
    review.observed_l_per_h={};
    if(limit.value!==""){
      if(!(limit.valueAsNumber>0)||!Number.isFinite(limit.valueAsNumber))return reject();
      review.simultaneous_max_flow_l_per_h=limit.valueAsNumber;
    }
    if(!rows.every(row=>readChannelRow(row,{program,review,profile})))return reject();
    const ids=Object.keys(program.doses);
    if(!ids.length)return reject();
    run.disabled=true;
    try{
      const study=topology.value==="expansion";
      const request=study?api.reviewExpansion:api.reviewVolume;
      const result=await request({program,review},t("industrial.volume.failed"));
      if(current!==revision)return;
      if(useProfile.checked&&JSON.stringify(getProfile())!==JSON.stringify(profile))return invalidate();
      const total=program.carrier_liters+Object.values(program.doses).reduce((a,b)=>a+b,0);
      const valid=validHeader(result,study)&&validFlows(result,review,total)&&validChannels(result,ids,program);
      if(!valid || !near(result.simultaneous_capacity.total_target_flow_l_per_h,
          result.channels.reduce((sum,row)=>sum+row.required_flow_l_per_h,0))
          ||result.channels.some(row=>Object.prototype.hasOwnProperty.call(program.available_liters,row.channel_id)
            && !near(row.available_liters,program.available_liters[row.channel_id])))
        throw Error("Invalid volume review");
      evidence={...result,observed:review.observed_l_per_h}; const report=document.createElement("pre");report.style.whiteSpace="pre-wrap";report.textContent=lines();output.append(report);actions.refresh();
    }catch{if(current===revision)output.textContent=t("industrial.volume.failed");}
    finally{if(current===revision)run.disabled=false;}
  });
  render();
  panel.append(label("h3","industrial.stock.injectionTitle"),label("p","industrial.stock.injectionDraft"),form,output,actions.panel);
  return {panel,close:invalidate};
}
