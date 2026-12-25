function addCondensation({add,get,p,field}){
  if(p.leaf_condensation_possible===true){
    add(1,field?"wetField":"wetHouse","leaf_temp_c","dewpoint_c","rh_percent");
  }else if(Number.isFinite(get("leaf_temp_c").trend.estimate)&&Number.isFinite(get("dewpoint_c").trend.estimate)&&
    get("leaf_temp_c").trend.horizon===get("dewpoint_c").trend.horizon&&
    get("leaf_temp_c").trend.estimate<=get("dewpoint_c").trend.estimate){
    add(1,"dewRisk","leaf_temp_c","dewpoint_c");
  }
}
function addHouseAir({add,temperature,rh,r,p,demand,water}){
    if(temperature.current<temperature.bound.min){
      add(1,r.heating_on?"heatLoss":"cold","air_temp_c","outside_temp_c","rootzone_temp_c","leaf_temp_c","dewpoint_c");
    }else if(temperature.current>temperature.bound.max){
      add(1,"hot","air_temp_c","leaf_temp_c","outside_temp_c","outside_radiation_w_m2",demand.key);
    }
    if(rh.current>rh.bound?.max&&p.leaf_condensation_possible!==true)
      add(2,"humid","rh_percent","leaf_temp_c","dewpoint_c","outside_rh_percent");
    if(rh.current<rh.bound?.min)add(2,"dryAir","rh_percent",demand.key,water.key);
  }
function addEquipment(add,r){
    if(r.heating_on&&r.cooling_on)add(2,"overlap","air_temp_c","rh_percent");
    if(r.ventilation_on&&r.co2_ppm>r.outside_co2_ppm&&Number.isFinite(r.outside_co2_ppm))
      add(3,"gas","co2_ppm","outside_co2_ppm");
    if(r.ventilation_on&&r.outside_temp_c>=r.air_temp_c&&Number.isFinite(r.outside_temp_c))
      add(3,"warmVent","air_temp_c","outside_temp_c");
  }
// Hypotheses are paired with a verification step. No disease diagnosis or dosing.
export function explain(report,analysis){
  const {reading:r,physics:p}=report;
  const rows=new Map(analysis.rows.map(row=>[row.key,row]));
  const get=k=>rows.get(k);
  const field=r.crop?.startsWith("field_");
  const cases=[];
  function add(priority,key,...metrics){
    cases.push({priority,key,metrics:metrics.map(get).filter(Boolean)});
  }
  const water=get("rootzone_vwc_percent"),vpd=get("leaf_vpd_kpa"),air=get("air_vpd_kpa");
  const demand=Number.isFinite(vpd.current)?vpd:air;
  const rising=demand.trend.rate>0;
  const drying=water.trend.rate<0;
  const low=Number.isFinite(water.current)&&water.current<water.bound?.min;
  const wet=Number.isFinite(water.current)&&water.current>water.bound?.max;
  addCondensation({add,get,p,field});
  const temperature=get("air_temp_c"),rh=get("rh_percent"),root=get("rootzone_temp_c");
  if(!field&&temperature.bound)addHouseAir({add,temperature,rh,r,p,demand,water});
  if(Number.isFinite(root.current)&&root.current<root.bound?.min)add(2,"coldRoot",root.key,water.key,"air_temp_c");
  if(wet)add(2,"wetRoot",water.key,demand.key,"rootzone_temp_c");
  else if((rising&&drying)||low)add(2,"drawdown",water.key,demand.key,"outside_radiation_w_m2");
  else if(rising)add(3,"demand",demand.key,water.key,"wind_m_s");
  if(Number.isFinite(r.leaf_temp_c)&&r.leaf_temp_c>r.air_temp_c&&r.outside_radiation_w_m2>0)
    add(2,"radiant","leaf_temp_c","air_temp_c","outside_radiation_w_m2",water.key);
  if(!field)addEquipment(add,r);
  if(!cases.length)add(3,"collect","air_temp_c","rh_percent","leaf_temp_c",water.key);
  return cases.sort((a,b)=>a.priority-b.priority);
}

// FAO-56 Table 12 planning ranges. Linear segments follow the single-Kc curve.
// ETo and rainfall must refer to the same day. No applied irrigation is inferred.
export function waterDemand(profile,stage,progress,eto,rain){
  const between=(a,b)=>a.map((v,i)=>v+(b[i]-v)*progress/100);
  if(["development","late"].includes(stage)&&(!Number.isFinite(progress)||progress<0||progress>100))return null;
  const kc=stage==="development"?between(profile.initial,profile.mid):
    stage==="late"?between(profile.mid,profile.end):profile[stage];
  if(!kc)return null;
  const etc=Number.isFinite(eto)&&eto>=0?kc.map(v=>v*eto):null;
  const balance=etc&&Number.isFinite(rain)&&rain>=0?etc.map(v=>v-rain):null;
  return {kc,etc,balance};
}
