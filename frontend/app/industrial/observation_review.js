import { readEquipmentProfiles } from "./equipment_profile_view.js";
import { industrialReportActions } from "./industrial_report_actions.js";
import { renderIndustrialVisuals } from "./industrial_visuals.js";
import { numberFormatter } from "../formatting.js";

// Manual meter evidence only. The active profile and fingerprint never come from pasted JSON.
const neverAuthorized=(result,review)=>result.authorization==="not_authorized"&&result.hardware_command===false&&
  result.live_measurement===false&&result.automatic_restart_allowed===false&&
  review?.industrial_readiness?.execution_authorized===false&&!Object.keys(review.pump_setpoints).length;
const consistentStops=result=>Array.isArray(result.stop_reasons)&&result.stop_required===(result.stop_reasons.length>0)&&
  result.stop_latched_preview===result.stop_required&&Array.isArray(result.comparisons);
const safeReviewResult=(result,mode,review)=>result?.mode===mode.mode&&neverAuthorized(result,review)&&consistentStops(result);
export function observationReview({api,i18n,getProfile}) {
  const {t,getLocale}=i18n;
  const panel=document.createElement("details");
  const add=(tag,key)=>{
    const node=document.createElement(tag);
    if(key){node.dataset.i18n=key;node.textContent=t(key);}
    panel.append(node);
    return node;
  };
  const title=add("summary","industrial.observation");
  const help=add("p","industrial.observationHelp");
  const input=add("textarea");
  input.dir="ltr";input.rows=8;input.maxLength=100000;
  help.id="industrialObservationHelp";input.setAttribute("aria-labelledby",help.id);
  const run=add("button","industrial.stock.injectionCalculate");
  run.type="button";run.className="btn btn--outline";
  const status=add("p");status.setAttribute("role","status");
  const chart=add("div");
  let revision=0, evidence=null;
  const actions=industrialReportActions({t,getLocale,title:()=>title.textContent,
    filename:"industrial-observations",readText:()=>evidence});
  panel.append(actions.panel);
  function close(){
    revision++;evidence=null;run.disabled=false;chart.replaceChildren();
    status.textContent="";actions.refresh();
  }
  input.oninput=close;
  run.onclick=async()=>{
    close();
    const token=revision;
    run.disabled=true;
    try{
      const profile=getProfile();
      if(profile?.transport!=="manual")throw Error();
      const item=readEquipmentProfiles().find(x=>x.profile.profile_id===profile.profile_id);
      const data=JSON.parse(input.value);
      const mode=data.mode_settings;
      if(!mode || mode.industrial_review!==true || data.profile || data.profile_fingerprint)throw Error();
      const result=await api.reviewObservations({...data,profile,profile_fingerprint:item.fingerprint},t("industrial.volume.failed"));
      if(token!==revision)return;
      if(JSON.stringify(profile)!==JSON.stringify(getProfile()))return close();
      const review=result?.mode_review;
      if(!safeReviewResult(result,mode,review))throw Error();
      const fmt=numberFormatter(getLocale(),{maximumFractionDigits:4});
      const lines=[t("industrial.stock.injectionDraft"),profile.profile_id+" · "+result.mode,
        ...result.stop_reasons.map(reason=>t("industrial.sim.stopped")+" · "+reason)];
      for(const [key,row] of Object.entries(review.process_observations)){
        lines.push(key+" · "+(row.status==="valid"&&Number.isFinite(row.value)?fmt.format(row.value)+" "+row.unit:"—")+" · "+row.status);
      }
      const measured=review.process_observations.ec;
      if(measured?.status==="valid"&&Number.isFinite(measured.value)&&Number.isFinite(mode.ec_target_mS_cm)){
        lines.push("EC25 · "+t("common.target")+" "+fmt.format(mode.ec_target_mS_cm)+" · Δ "+
          fmt.format(measured.value-mode.ec_target_mS_cm)+" mS/cm");
      }
      const channels=Object.fromEntries(result.comparisons.map(row=>{
        if(![row.target_l_per_h,row.actual_l_per_h].every(Number.isFinite))throw Error();
        lines.push(row.channel_id+" · "+fmt.format(row.target_l_per_h)+" → "+fmt.format(row.actual_l_per_h)+" L/h · "+row.status);
        return [row.channel_id,row];
      }));
      renderIndustrialVisuals(chart,{feedback:{channels}},t);
      evidence=lines.join("\n");status.style.whiteSpace="pre-wrap";status.textContent=evidence;actions.refresh();
    }catch{if(token===revision){close();status.textContent=t("industrial.volume.failed");}}
    finally{if(token===revision)run.disabled=false;}
  };
  return {panel,close};
}
