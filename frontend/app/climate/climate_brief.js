import { numberFormatter } from "../formatting.js";
import { formatRecordedTimestamp } from "../civil_day.js";
import { solarSeason } from "./photoperiod.js";

function queryTopics(query,summary){
  const soil=/خاک|ریشه|بستر|آبیاری|vwc|soil|root/.test(query);
  const light=/فتو|فوتو|نور|لوکس|تابش|جذب|ppfd|lux|dli|photosyn|light/.test(query);
  const season=/فصل|زمستان|زمستون|تابستان|تابستون|بهار|پاییز|طول روز|طول شب|season|winter|summer/.test(query);
  const humidity=/رطوبت|نم هوا|آر اچ|اچ آر|rh_percent|\b(?:rh|hr)\b|humidity/.test(query)&&(!soil||/هوا|داخل|بیرون|\brh\b/.test(query));
  const leaf=/برگ|وی ?پی ?دی|vpd|شبنم|میعان|تعرق|leaf|dew/.test(query);
  const heat=/دما|گرم|سرد|حرارت|temp/.test(query)&&(!soil||/هوای|داخل|بیرون/.test(query));
  const gas=/کربن|co[2₂]/.test(query);
  const outside=/بیرون|خارج|outside|outdoor/.test(query);
  const general=summary||!query||/توصیه|وضعیت|شرایط|رشد|چه کار|چیکار|چکار|خلاصه|summary/.test(query);
  return {soil,light,season,humidity,leaf,heat,gas,outside,general};
}

// This is a projection of validated climate results. No estimate becomes a measurement.
export function renderBrief({host,report,query,context,options,i18n,scenario,summary,day,bank}) {
  const locale=i18n.getLocale();
  const t=key=>i18n.t("science."+key), msg=key=>i18n.t("climate.ask."+key);
  const sun=key=>i18n.t("climateUi.sun."+key);
  const nf=numberFormatter(locale,{maximumFractionDigits:2});
  const number=v=>Number.isFinite(v)?nf.format(v):"—";
  const line=(...parts)=>{
    const text=parts.filter(Boolean).join(" · ");
    if(!text)return;
    const p=document.createElement("p");p.textContent=text;host.append(p);
  };
  const measure=(key,v,u)=>t(key)+" \u2066"+number(v)+" "+u+"\u2069";
  const r=report.reading,p=report.physics,expert=report.expert;
  const rows=expert?.diagnoses??[];
  const row=key=>rows.find(d=>d.metric===key);
  const band=d=>d?number(d.min)+"–"+number(d.max):"";
  const target=d=>d?msg("reference")+" \u2066"+band(d)+" "+d.unit+"\u2069":"";
  const {soil,light,season,humidity,leaf,heat,gas,outside,general}=queryTopics(query,summary);
  const risk=p.leaf_condensation_possible===true;
  const air=row("air_temp_c"),rh=row("rh_percent"),vpd=row("leaf_vpd_kpa");
  const conditional=report.vpd_chart?.conditional_target_rh;
  const conflict=expert?.constraint_conflict;
  const climate=general||humidity||heat||leaf;
  const heading=document.createElement("small");
  heading.textContent=scenario?msg("hypothesis"):[r.zone_id,r.station_id,formatRecordedTimestamp(r.timestamp,locale)].filter(Boolean).join(" · ");
  host.append(heading);
  if(risk)line(msg("wet"));
  function soilSection(){
  if(soil){
    const soilTarget=row("rootzone_vwc_percent");
    line(measure("rootzone_vwc_percent",r.rootzone_vwc_percent,"%"),target(soilTarget));
    if(Number.isFinite(r.rootzone_temp_c))line(measure("rootzone_temp_c",r.rootzone_temp_c,"°C"),target(row("rootzone_temp_c")));
    if(!Number.isFinite(r.rootzone_vwc_percent))line(msg("needVwc"));
    else if(!soilTarget)line(msg("soilRange"));
    else if(soilTarget.status!=="within")line(msg(soilTarget.status==="above"?"soilWet":"soilDry"));
  }
  }
  soilSection();
  function leafSection(){
  if(leaf||general){
    const estimate=context?.leaf_estimate;
    if(Number.isFinite(p.leaf_vpd_kpa)){
      line(measure("leaf_vpd_kpa",p.leaf_vpd_kpa,"kPa"),target(vpd),measure("leaf_temp_c",r.leaf_temp_c,"°C"));
    }else if(estimate){
      const [lo,mid,hi]=estimate.leaf_vpd_kpa;
      line(msg("leafEstimate")+" ≈ "+number(mid)+" kPa",number(lo)+"–"+number(hi)+" kPa", "n="+number(estimate.samples));
      line(t("leaf_temp_c")+" ≈ "+number(estimate.leaf_temp_c[1])+" °C",msg("estimateOnly"));
    }else if(!context.pending)line(msg("leaf_missing_hint"));
    line(measure("air_vpd_kpa",p.air_vpd_kpa,"kPa"),Number.isFinite(p.dewpoint_c)&&measure("dewpoint_c",p.dewpoint_c,"°C"));
  }
  }
  leafSection();
  function heatSection(){
  if(heat||general)line(measure("air_temp_c",r.air_temp_c,"°C"),air&&t(r.period==="night"?"expertNight":"expertDay"),target(air));
  if((heat||general)&&!air&&!bank?.field_profiles?.[r.crop]){
    const guide=bank?.crop_consultation?.[r.crop];
    line(guide?(locale==="fa"?guide.advice_fa:guide.advice_en):msg("selectCrop"));
  }
  }
  heatSection();
  function humiditySection(){
  if(humidity||general||leaf){
    line("RH "+number(r.rh_percent)+"%",target(rh),humidity&&measure("absolute_humidity_g_m3",p.absolute_humidity_g_m3,"g/m³"));
    if(conflict)line(msg("conflict"));
    else if(conditional&&vpd){
      const lo=Math.max(conditional.min_percent,rh?.min??0),hi=Math.min(conditional.max_percent,rh?.max??100);
      if(lo<=hi)line(msg("conditional"),number(lo)+"–"+number(hi)+"%");
    }else if(!rh&&humidity)line(msg("missingRange"));
  }
  }
  humiditySection();
  if(outside)line(measure("outside_temp_c",r.outside_temp_c,"°C"),measure("outside_rh_percent",r.outside_rh_percent,"%"));
  function adviceSection(){
  const delta=report.decision_support?.inside_minus_outside_kpa;
  const correction=expert?.actions?.find(a=>a.code==="vpd_rh_correction");
  if(risk||climate&&!conflict&&(vpd?correction?.adjustment<0:rh?.status==="above"))
    line(msg(!Number.isFinite(delta)?"outsideMissing":delta>0?"drier":"moist"));
  else if(climate&&!conflict&&(vpd?correction?.adjustment>0:rh?.status==="below"))line(msg("lowRh"));
  else if(climate&&air&&air.status!=="within")line(msg(air.status==="above"?"hot":"cold"));
  }
  adviceSection();
  function gasSection(){
  if(gas||light){
    const co2=r.co2_ppm;
    if(gas||Number.isFinite(co2))line("CO₂ "+number(co2)+" ppm",target(row("co2_ppm")),
      Number.isFinite(report.inside_minus_outside_co2_ppm)&&"Δ (in − out) "+number(report.inside_minus_outside_co2_ppm)+" ppm");
  }
  }
  gasSection();
  function lightSection(){
  if(light||general){
    const inside=report.light_snapshot?.inside;
    if(Number.isFinite(inside?.ppfd_umol_m2_s)){
      line((inside.method==="spectral_estimate"?"PPFD ≈ ":"PPFD ")+number(inside.ppfd_umol_m2_s)+" µmol m⁻² s⁻¹",
        inside.spectrum&&t("lightSpectrum_"+inside.spectrum));
    }else if(light)line(msg("lightRequired"));
    if(context?.leaf_response)line(msg("leafRate"),number(context.leaf_response.net_umol_co2_m2_s)+" µmol CO₂ m⁻² s⁻¹");
    else if(!context.pending&&!options.invalidCurve&&light&&Number.isFinite(inside?.ppfd_umol_m2_s))line(msg(r.crop==="pineapple"?"cam":"needCurve"));
    function dailyLight(){
    const currentDay=!scenario&&day?.day===r.timestamp.slice(0,10)&&day.entries?.length&&day.entries.every(({reading:x})=>
      x.zone_id===r.zone_id&&(x.station_id??null)===(r.station_id??null)&&Date.parse(x.timestamp)<=Date.parse(r.timestamp));
    if(currentDay&&Number.isFinite(day.dli_mol_m2_day)){
      const range=bank?.crop_dli?.[r.crop];
      line((day.estimatedLight?"DLI ≈ ":"DLI ")+number(day.dli_mol_m2_day)+" mol m⁻² d⁻¹",range&&msg("reference")+" "+band(range));
    }else if(light&&/dli|روزانه|تجمعی/.test(query))line(msg("needDay"));
    }
    dailyLight();
  }
  }
  lightSection();
  function seasonSection(){
  if(!scenario&&(season||light||general)){
    const solar=context?.solar;
    if(solar){
      line(sun(solarSeason(r.timestamp.slice(0,10),options.latitude)),msg("dayLength")+" "+number(solar.daylight_min/60)+" h",
        sun("weekly")+" "+(solar.week_delta_min>0?"+":"")+number(solar.week_delta_min)+" min");
      const range=bank?.crop_dli?.[r.crop];
      if(light&&range?.min>0&&solar.daylight_min>0){
        const mean=range.min*1e6/(60*solar.daylight_min);
        line(msg("meanLight"),number(mean)+" µmol m⁻² s⁻¹", "DLI "+number(range.min));
      }
      if(season)line(sun("short")+" "+number(solar.annual.short.minutes/60)+" h",sun("long")+" "+number(solar.annual.long.minutes/60)+" h");
      if(r.period&&solar.sunlit!=null&&solar.sunlit!==(r.period==="day"))line(msg("periodMismatch"));
    }else if(season&&!context.pending&&!options.invalidLocation&&!context.unavailable)line(msg("locationNeeded"));
  }
  }
  seasonSection();
  if(options.invalidCurve||options.invalidLocation)line(msg(options.invalidCurve?"curveInvalid":"locationNeeded"));
  if(context?.unavailable||context?.history_available===false)line(msg("contextFailed"));
  if(/باد|wind/.test(query))line(measure("wind_m_s",r.wind_m_s,"m/s"));
  else if(!general&&!soil&&!light&&!leaf&&!heat&&!humidity&&!gas&&!season&&!outside)line(msg("unknown"));
}
