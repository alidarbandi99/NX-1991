import {distance} from "./climate_window.js";
import {manualReadingContext} from "./climate_shared_context.js";

// Additional calibrated capacity available ABOVE the baseline. Cooling and
// shading are net sensible heat removed. Lighting and shade require measured
// canopy photon deltas. Each option is evaluated independently, never dispatched.
export const equipment={
  heat:["net_sensible_gain_kw",1,"kW"],cool:["net_sensible_gain_kw",-1,"kW"],
  vent:["airflow_m3_h",1,"m³/h"],mist:["net_water_vapor_kg_h",1,"kg/h"],
  shade:["net_sensible_gain_kw",-1,"kW",-1],light:["net_sensible_gain_kw",1,"kW",1]
};
export async function compare(api,report,dynamic,limits,capacity,active){
  const r=report.reading,base=dynamic?.inputs;
  if(!base||JSON.stringify(manualReadingContext(r))!==JSON.stringify(dynamic.imported_reading_context)||
    base.indoor_temp_c!==r.air_temp_c||base.indoor_rh_percent!==r.rh_percent||
    !base.steps.length||!limits.air_temp_c||!limits.rh_percent)throw Error("baseline");
  const step={...base.steps[0],duration_minutes:Math.min(60,base.steps[0].duration_minutes)};
  const keys=["air_temp_c","rh_percent"];
  if(Number.isFinite(base.leaf_air_offset_c)&&limits.leaf_vpd_kpa)keys.push("leaf_vpd_kpa");
  const rows=[];
  async function run(name,fraction,changes,delta=0){
    if(!active())return;
    const response=await api.postJson("/climate/scenario",{...base,steps:[{...step,...changes}]},"scenario");
    const last=response.series?.at(-1);
    const valid=!response.termination&&last?.minute===step.duration_minutes&&keys.every(k=>Number.isFinite(last[k]));
    const gaps=valid?keys.map(k=>distance(last[k],limits[k])):null;
    rows.push({name,fraction,minutes:step.duration_minutes,last:valid?last:null,gaps,
      condensation:valid&&response.series.some(row=>row.leaf_condensation_possible===true),
      photonDelta:delta*60*step.duration_minutes/1e6});
  }
  await run("baseline",0,{});
  for(const [name,{max,ppfd}] of Object.entries(capacity)){
    const [key,sign,,light]=equipment[name];
    if(light&&(!Number.isFinite(r.ppfd_umol_m2_s)||r.ppfd_umol_m2_s+light*ppfd<0))throw Error("light");
    for(const fraction of [0.5,1]){
      await run(name,fraction,{[key]:step[key]+sign*max*fraction},light?light*ppfd*fraction:0);
    }
  }
  // Retain non-dominated improvements only. Mixed units are never summed.
  const better=(a,b)=>a.gaps&&b.gaps&&a.gaps.every((x,i)=>x<=b.gaps[i])&&a.gaps.some((x,i)=>x<b.gaps[i]);
  const feasible=rows.filter(row=>row.gaps&&!row.condensation);
  for(const row of feasible)row.preferred=better(row,rows[0])&&!feasible.some(other=>better(other,row));
  return rows;
}
