import {createAcidReportView,validAcidReport} from "./acid_report_view.js";
import {panelRequestStatus,receiptProbeControls} from "./industrial_receipt_view.js";
import {renderIndustrialVisuals} from "./industrial_visuals.js";
import {industrialReportActions} from "./industrial_report_actions.js";
import {readEquipmentProfiles} from "./equipment_profile_view.js";
import {diagnosticWarning} from "./industrial_display.js";
import {numberFormatter} from "../formatting.js";

function diagnostic(row,initial,panelOnly){
  return row?.schema_version===1&&row.session_id===initial.session_id&&
    row.equipment_profile_fingerprint===initial.profile_fingerprint&&
    row.hardware_command===false&&row.authorization==="not_authorized"&&
    row.live_measurement===false&&row.automatic_restart_allowed===false&&
    (panelOnly ? row.gateway_review!=null&&row.mode_review?.industrial_readiness?.execution_authorized===false :
    row.safety_review?.hardware_stop_verified===false&&
    row.safety_review.automatic_restart_allowed===false&&
    row.mode_review?.setpoint_review?.hardware_command===false)&&
    (!row.mode_review.industrial_readiness||row.mode_review.industrial_readiness.execution_authorized===false)&&
    Array.isArray(row.stop_reasons)&&typeof row.stop_required==="boolean"&&
    (!row.stop_reasons.length||row.stop_required);
}

// SessionPreviewSettings and SessionTraceSettings share the private volume API.
// Rendering a supplied receipt is never a request to probe a transport.
const neverExecutes=result=>result.authorization==="not_authorized"&&result.hardware_command===false&&
  result.live_measurement===false&&result.automatic_restart_allowed===false;
const validTrace=(result,initial,data)=>result.schema_version===1&&result.source==="bounded_software_simulation"&&
  result.session_id===initial.session_id&&typeof result.stop_latched==="boolean"&&neverExecutes(result)&&
  Array.isArray(result.history)&&result.history.length===(data.review.steps?.length??0)+1&&
  !(result.stop_latched&&result.pending_proposal!=null);
function matchingFeedback({feedback,data,initial,item,history,result}){
  if(!!feedback!==!!data.review.acid_feedback)return false;
  if(!feedback)return true;
  return Boolean(validAcidReport(feedback))&&feedback.session_id===initial.session_id&&
    feedback.equipment_profile_fingerprint===item.fingerprint&&feedback.rows.length===history.length&&
    feedback.stop_latched===result.stop_latched;
}
const acceptedGateway=latest=>latest.gateway_review?.accepted===true&&
  latest.gateway_review.device_authentication_verified===true&&!latest.stop_required;
const unsentPanel=panel=>panel?.status==="prepared_not_sent"&&panel.hardware_command===false&&
  panel.execution_authorized===false;
function preparedRequest({latest,panelRequest,request,item,initial,profile}){
  return acceptedGateway(latest)&&unsentPanel(panelRequest)&&request?.purpose==="diagnostic_request"&&
    request.hardware_command===false&&request.profile_fingerprint===item.fingerprint&&
    request.session_id===initial.session_id&&request.plc_id===profile.plc_id&&
    Number.isFinite(request.issued_at_s)&&Number.isFinite(request.expires_at_s);
}
export function sessionEvidence({api,i18n,textElement,getProfile}){
  const {t,getLocale}=i18n;
  const panel=document.createElement("details"),acid=createAcidReportView(textElement,t);
  const make=(tag,key)=>{
    const n=textElement(tag,t(key));n.dataset.i18n=key;return n;
  };
  const title=make("summary","industrial.traceTitle");
  const help=make("p","industrial.traceHelp");
  const input=document.createElement("textarea"),file=document.createElement("input");
  input.dir="ltr";input.maxLength=1000000;input.rows=8;
  help.id="industrialTraceHelp";
  file.type="file";file.accept="application/json,.json";
  for(const field of [input,file])field.setAttribute("aria-labelledby",help.id);
  const run=make("button","industrial.stock.injectionCalculate");
  run.type="button";run.className="btn btn--outline";
  const output=document.createElement("div");output.setAttribute("role","status");
  let generation=0,reportText=null;
  const actions=industrialReportActions({t,getLocale,title:()=>title.textContent,
    readText:()=>reportText,filename:"industrial-session-evidence"});
  function close(){
    generation++;run.disabled=false;output.replaceChildren();acid.update(null);
    reportText=null;actions.refresh();
  }
  function reject(){close();output.textContent=t("industrial.volume.failed");}
  input.oninput=close;
  file.onchange=async()=>{
    close();input.value="";
    const token=generation,src=file.files[0];
    if(!src)return;
    if(src.size>input.maxLength)return reject();
    run.disabled=true;
    try{const json=await src.text();if(token===generation)input.value=json;}
    catch{if(token===generation)reject();}
    finally{if(token===generation)run.disabled=false;}
  };
  run.onclick=async()=>{
    close();run.disabled=true;
    const token=generation;
    try{
      const data=JSON.parse(input.value),trace=!!data.review?.initial;
      const initial=trace?data.review.initial:data.review;
      const profile=getProfile();
      if(!profile||!initial?.session_id)throw Error();
      const item=readEquipmentProfiles().find(x=>x.profile.profile_id===profile.profile_id);
      if(!item||initial.profile_fingerprint!==item.fingerprint||initial.profile)throw Error();
      initial.profile=profile;
      const panelOnly=data.schema==="agrinest.industrial.panel.v1";
      if(panelOnly&&(trace||Object.keys(data).some(k=>!["schema","review"].includes(k))))throw Error();
      const result=panelOnly?await api.reviewPanel(initial,t("industrial.volume.failed")):
        await api.reviewVolume(data,t("industrial.volume.failed"));
      if(token!==generation)return;
      if(JSON.stringify(profile)!==JSON.stringify(getProfile()))return close();
      if(trace&&!validTrace(result,initial,data))throw Error();;
      const history=trace?result.history:[{index:0,report:result}];
      if(!history.every((entry,i)=>entry.index===i&&diagnostic(entry.report,initial,panelOnly)))throw Error();
      const feedback=result.acid_report;
      if(!matchingFeedback({feedback,data,initial,item,history,result}))throw Error();;
      const fmt=numberFormatter(getLocale(),{maximumFractionDigits:5});
      const display=value=>Number.isFinite(value)?fmt.format(value):"—";
      const lines=[t("industrial.stock.injectionDraft"),initial.session_id,
        ...(result.stop_latched?[t("industrial.sim.stopped")]:[])];
      const select=document.createElement("select"),visual=document.createElement("div");
      select.setAttribute("aria-label",title.textContent);
      function appendHistory(){
      for(const {index,report,acknowledgement} of history){
        const ec=report.mode_review.ec;
        lines.push("#"+index+" · "+display(report.evaluated_at_s)+" s · "+(acknowledgement??"—"));
        if(report.stop_required)lines.push(t("industrial.sim.stopped"));
        for(const reason of report.stop_reasons)lines.push(diagnosticWarning(t,reason));
        if(ec)lines.push("EC25 · "+t("common.target")+" "+display(ec.target_mS_cm)+" · "+
          t("industrial.observed")+" "+display(ec.measured_mS_cm)+" · Δ "+display(ec.difference_mS_cm)+" mS/cm"+
          (ec.review_required?" · "+t("industrial.stock.injectionStatus.review_required"):""));
        for(const n of panelRequestStatus(report,textElement,t))lines.push(n.textContent);
        select.append(new Option("#"+index,String(index)));
      }
      }
      appendHistory();
      select.selectedIndex=history.length-1;
      select.onchange=()=>{
        visual.replaceChildren();
        if(token===generation)renderIndustrialVisuals(visual,history[select.selectedIndex].report,t);
      };
      select.onchange();
      reportText=lines.join("\n");
      output.append(textElement("pre",reportText),select,visual);
      function offerReceiptProbe(){
      const latest=history.at(-1).report,panelRequest=latest.plc_panel_request,request=panelRequest?.request;
      if(panelOnly&&!trace&&preparedRequest({latest,panelRequest,request,item,initial,profile})){
        const current=()=>token===generation&&panel.open&&panel.isConnected&&
          request.issued_at_s<=Date.now()/1000&&Date.now()/1000<request.expires_at_s&&
          JSON.stringify(getProfile())===JSON.stringify(profile);
        const onOutcome=message=>{
          if(token!==generation||!reportText)return;
          reportText+="\n"+new Date().toISOString()+" · "+message;
          actions.refresh();
        };
        if(current())output.append(...receiptProbeControls({report:latest,profile,api,textElement,current,t,onOutcome}));
      }
      }
      offerReceiptProbe();
      acid.update(feedback??null);acid.panel.open=!!feedback;actions.refresh();
    }catch(error){if(token===generation){reject();output.title=error.message;}}
    finally{if(token===generation)run.disabled=false;}
  };
  panel.append(title,help,textElement("code","agrinest.industrial.panel.v1 · review → PanelSimulation"),file,input,run,output,actions.panel,acid.panel);
  return {panel,close};
}
