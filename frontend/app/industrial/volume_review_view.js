import { numberFormatter } from "../formatting.js";
import { industrialReportActions } from "./industrial_report_actions.js";

// Independent numerical delivery review. It never writes a controller or a
// profile, and never starts a transport, including when a profile is selected.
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
  const modes={direct:["direct"],ab:["A","B"],twelve:Array.from({length:12},(_,i)=>String.fromCharCode(65+i))};
  const topology=choose(Object.keys(modes).map(k=>[k,"industrial.execution."+k]));
  topology.value="ab";
  field("industrial.execution.topology",topology);
  const carrier=numeric(true),carrierRow=field("industrial.volume.carrier",carrier);
  const basis=choose([["final","industrial.volume.final"],["carrier","industrial.volume.carrierFlow"]]);
  field("industrial.stock.injectionBasis",basis);
  const flow=numeric(true);field("industrial.stock.injectionFlow",flow);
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
  const lines=()=>!evidence?null:[
    t("industrial.stock.injectionDraft"), t("industrial.stock.injectionStatus."+evidence.status),
    t("industrial.stock.finalFlow")+": "+format(evidence.final_flow_l_per_h),
    t("industrial.stock.injectionCarrierFlow")+": "+format(evidence.carrier_flow_l_per_h),
    t("industrial.stock.duration")+": "+format(evidence.duration_h)+" h",
    ...evidence.channels.map(row=>[row.channel_id,format(row.required_liters)+" L",format(row.required_flow_l_per_h)+" L/h",findings(row.findings)].join(" | ")),
    findings(evidence.findings)
  ].join("\n");
  const actions=industrialReportActions({t,getLocale,readText:lines,title:()=>t("industrial.stock.injectionTitle"),filename:"industrial-volume-review"});
  const invalidate=()=>{revision++;evidence=null;output.replaceChildren();run.disabled=false;actions.refresh();};
  function render(){
    const direct=topology.value==="direct";
    carrierRow.hidden=direct;carrier.disabled=direct;
    basis.options[1].disabled=direct;if(direct)basis.value="final";
    channels.replaceChildren();
    rows=modes[topology.value].map(channel=>{
      const group=document.createElement("fieldset");
      const legend=document.createElement("legend");legend.textContent=channel;group.append(legend);
      const dose=numeric(direct),available=numeric(),pressure=numeric();
      field("industrial.volume.dose",dose,group);
      field("industrial.stock.injectionAvailable",available,group);
      field("industrial.stock.injectionOperatingPressure",pressure,group);
      channels.append(group);return {channel,dose,available,pressure};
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
    for(const row of rows){
      const {channel,dose,available,pressure}=row;
      if(dose.value===""&&available.value===""&&pressure.value==="")continue;
      if(!(dose.valueAsNumber>0)||!Number.isFinite(dose.valueAsNumber))return reject();
      program.doses[channel]=dose.valueAsNumber;
      if(available.value!==""){
        if(!Number.isFinite(available.valueAsNumber)||available.valueAsNumber<0)return reject();
        program.available_liters[channel]=available.valueAsNumber;
      }
      if(pressure.value!==""){
        if(!profile?.pumps?.[channel]||!Number.isFinite(pressure.valueAsNumber)||pressure.valueAsNumber<0)return reject();
        review.pumps[channel]={...profile.pumps[channel],operating_pressure_bar:pressure.valueAsNumber};
      }
    }
    const ids=Object.keys(program.doses);
    if(!ids.length)return reject();
    run.disabled=true;
    try{
      const result=await api.reviewVolume({program,review},t("industrial.volume.failed"));
      if(current!==revision)return;
      if(useProfile.checked&&JSON.stringify(getProfile())!==JSON.stringify(profile))return invalidate();
      const valid=result?.schema_version===1&&result.hardware_command===false
        &&["review_required","calculated_draft"].includes(result.status)
        &&result.controller_draft?.hardware_command===false
        &&result.controller_draft.authorization==="not_authorized"
        &&result.controller_draft.requires_operator_review===true
        &&[result.final_flow_l_per_h,result.duration_h].every(v=>Number.isFinite(v)&&v>0)
        &&Array.isArray(result.findings)&&result.findings.every(x=>typeof x==="string")
        &&Array.isArray(result.channels)&&result.channels.length===ids.length
        &&new Set(result.channels.map(row=>row.channel_id)).size===ids.length
        &&result.channels.every(row=>ids.includes(row.channel_id)&&Number.isFinite(row.required_liters)&&row.required_liters>0
          &&Number.isFinite(row.required_flow_l_per_h)&&row.required_flow_l_per_h>0
          &&Array.isArray(row.findings)&&row.findings.every(x=>typeof x==="string"));
      if(!valid)throw Error("Invalid volume review");
      evidence=result; const report=document.createElement("pre");report.style.whiteSpace="pre-wrap";report.textContent=lines();output.append(report);actions.refresh();
    }catch{if(current===revision)output.textContent=t("industrial.volume.failed");}
    finally{if(current===revision)run.disabled=false;}
  });
  render();
  panel.append(label("h3","industrial.stock.injectionTitle"),label("p","industrial.stock.injectionDraft"),form,output,actions.panel);
  return {panel,close:invalidate};
}
