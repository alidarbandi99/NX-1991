import {learnClimate} from "./climate_learning.js";
import {readClimateDayV1,physicsFields,reportFields} from "./climate_shared_context.js";
import {outlook} from "./climate_insights.js";

const source="https://www.alberta.ca/production-of-sweet-bell-peppers";
const days=86400000, minute=60000;
export const metrics=new Map([...physicsFields.slice(0,3),...reportFields]);
const finite=Number.isFinite;
const range=(min,max)=>({min,max,source});
export const stages={
  germination:{air_temp_c:range(25,26),rh_percent:range(75,80)},
  week1:{air_temp_c:range(20,21),rh_percent:range(70,80),co2_ppm:range(800,1000)},
  week2:{day:range(21,21),night:range(16,17)}
};
export function targets(r,bank,stage){
  const profile=bank?.greenhouse_climate_profiles?.[r.crop];
  const specific=r.crop==="pepper"&&stages[stage];
  const entries=specific?{
    air_temp_c:specific.air_temp_c??specific[r.period],rh_percent:specific.rh_percent,co2_ppm:specific.co2_ppm
  }:{
    air_temp_c:{...profile?.[r.period+"_air_temp_c"],source:profile?.source},
    rh_percent:{...profile?.rh_percent,source:profile?.source},
    rootzone_temp_c:bank?.rootzone_temperature_profiles?.[r.crop],
    dli:bank?.crop_dli?.[r.crop]
  };
  return Object.fromEntries(Object.entries({...entries,...r.reference_limits,
    leaf_vpd_kpa:{min:r.leaf_vpd_target_min_kpa,max:r.leaf_vpd_target_max_kpa,reference:r.leaf_vpd_target_reference}
  }).filter(([,v])=>finite(v?.min)&&finite(v.max)&&v.min<=v.max&&(v.source||v.reference)));
}
export const distance=(v,b)=>Math.max(0,b.min-v,v-b.max);
const value=(row,key)=>key==="ppfd_umol_m2_s"?row.light_snapshot?.inside?.ppfd_umol_m2_s??row.reading[key]:key==="outside_ppfd_umol_m2_s"?row.light_snapshot?.outside?.ppfd_umol_m2_s??row.reading[key]:row.physics?.[key]??row.reading[key];
export function snapshotWindow(report,bank,stage){
  const limits=targets(report.reading,bank,stage);
  const rows=[...metrics].map(([key,unit])=>({key,unit,current:value(report,key),bound:limits[key],trend:{}}));
  return {rows,limits,model:{stage}};
}
export async function analyzeWindow(api,report,bank,stage){
  const r=report.reading,end=Date.parse(r.timestamp), start=end-days;
  const civil=Date.parse(r.timestamp.slice(0,10)+"T00:00:00Z");
  const samples=new Map();
  let incomplete=false;
  await Promise.all([civil-days,civil].map(async date=>{
    try{
      const {entries}=await readClimateDayV1(api,{day:new Date(date).toISOString().slice(0,10),
        zone:r.zone_id,station:r.station_id??""},"journal");
      for(const row of entries){
        const at=Date.parse(row.reading.timestamp);
        if(at<start||at>=end||row.reading.crop!==r.crop)continue;
        samples.set(at,samples.has(at)?null:row);
      }
    }catch{incomplete=true;}
  }));
  samples.set(end,report);
  const points=[...samples].sort(([a],[b])=>a-b);
  const limits=targets(r,bank,stage);
  const ranges=points.map(([,row])=>row?targets(row.reading,bank,stage):{});
  const rows=[],models=[];
  let photons=0,lightMinutes=0;
  for(const [key,unit] of metrics){
    const series=[],bound=limits[key];
    let covered=0,stress=0,assessed=0;
    for(let i=0;i<points.length;i++){
      const [time,row]=points[i],prev=points[i-1];
      const v=row&&value(row,key);
      if(!finite(v)){series.length=0;continue;}
      series.push([time,v]);
      if(!prev?.[1])continue;
      const dt=(time-prev[0])/minute, a=value(prev[1],key);
      if(!finite(a)||dt>30||dt<=0)continue;
      covered+=dt;
      if(key==="ppfd_umol_m2_s"){
        photons+=(v+a)/2*dt*60/1e6;lightMinutes+=dt;
      }
      // Interpolate only across short intervals with the same documented limits.
      if(!bound)continue;
      const left=ranges[i-1][key],right=ranges[i][key];
      if(!left||!right||left.min!==right.min||left.max!==right.max||
        (left.source??left.reference)!==(right.source??right.reference))continue;
      assessed+=dt;
      const low=Math.min(v,a),high=Math.max(v,a);
      const inside=high===low?Number(!distance(v,left)):
        Math.max(0,Math.min(high,left.max)-Math.max(low,left.min))/(high-low);
      stress+=dt*(1-inside);
    }
    const current=value(report,key);
    const trend=finite(current)?outlook(series,key):{};
    if(finite(trend.estimate)&&key.endsWith("_c")&&(trend.estimate< -60||trend.estimate>80))trend.estimate=null;
    const learned=learnClimate(points,key);
    if(learned){
      models.push({...learned,unit});
      Object.assign(trend,{kind:learned.kind,mae:learned.mae,base:learned.persistenceMae,
        horizon:learned.horizonMinutes,estimate:learned.estimate});
    }else if(finite(trend.estimate))models.push({kind:"median-slope-v1",metric:key,unit,intercept:current,slopePerHour:trend.rate,
      horizonMinutes:trend.horizon,mae:trend.mae,persistenceMae:trend.base});
    rows.push({key,unit,current,covered,assessed,stress:assessed?stress:null,bound,trend});
  }
  return {rows,limits,photons:lightMinutes?photons:null,lightMinutes,incomplete,
    model:{schema:"agrinest.climate.linear.v1",origin:r.timestamp,zone:r.zone_id,station:r.station_id,
      crop:r.crop,stage,models}};
}
