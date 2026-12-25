import { observationPlot } from "./climate_visuals.js";
import { solarDateParts, parseCalendarDay } from "../solar_calendar.js";
import { dateFormatter, formatRecordedTime, formatRecordedTimestamp } from "../civil_day.js";
import { createElement as el } from "../dom.js";
import { parseAssayInput, numberFormatter } from "../formatting.js";
import { reportDial, reportVisuals } from "./climate_visuals.js";
import { printFarmerReport } from "./climate_reports.js";

export function journalDate(raw) {
  return parseCalendarDay(raw, { gregorian: [1900, 2100], persian: [1278, 1479] });
}

export function solarSeason(iso, latitude) {
  const month = solarDateParts(new Date(iso)).month;
  return ["spring","summer","autumn","winter"][(Math.floor((month-1)/3)+(latitude<0?2:0))%4];
}

function clock(minute, locale) {
  if (!Number.isFinite(minute)) return "—";
  const digits = numberFormatter(locale, { minimumIntegerDigits: 2, maximumFractionDigits: 0, useGrouping: false });
  return [Math.floor(minute/60),minute%60].map(v=>digits.format(v)).join(":");
}

export function mountPhotoperiod({api,i18n,q,formatNumber,exportReport}) {
  const root=q("climatePhotoperiod"), labels=[];
  const text=key=>i18n.t("climateUi.sun."+key);
  function label(tag,key) {
    const item=el(tag,"",text(key));
    labels.push([item,key]);
    return item;
  }
  function field(parent,key,type="text") {
    const wrap=el("label"), input=el("input");
    input.type=type;
    if(["lat","lon","offset","alpha","gross","dark","dryGain"].includes(key))input.inputMode="decimal";
    input.dir="ltr";
    wrap.append(label("span",key),input);
    parent.append(wrap);
    return input;
  }
  const position=el("div","climate-grid");
  const lat=field(position,"lat"), lon=field(position,"lon"), offset=field(position,"offset");
  offset.value=String(-new Date().getTimezoneOffset()/60);
  const offsetMode=el("input");offsetMode.type="hidden";offsetMode.value="auto";
  root.append(label("h3","title"),label("p","help"));
  const location=el("section","cs-solar-location"),locationActions=el("div","cs-solar-actions");
  const gps=label("button","gps"),deviceTime=label("button","deviceTime"),locationStatus=el("p");
  gps.type=deviceTime.type="button";locationStatus.setAttribute("role","status");
  locationActions.append(gps,deviceTime);
  location.append(label("p","locationHelp"),locationActions,position,offsetMode,locationStatus);
  root.append(location);
  const rows=Array.from({length:4},(_,index)=>{
    const grid=el("div","climate-grid");
    const date=field(grid,"date","date"), rise=field(grid,"rise","time"), set=field(grid,"set","time");
    date.id=`climatePhotoperiodDate${index+1}`;
    if(index===0) date.value=q("climateHistoryDate").value;
    if(index===0) root.append(grid);
    return {grid,date,rise,set};
  });
  const more=el("details");
  more.append(label("summary","more"),...rows.slice(1).map(row=>row.grid));
  const calibration=el("section"), curveGrid=el("div","climate-grid");
  const alpha=field(curveGrid,"alpha"), gross=field(curveGrid,"gross"), dark=field(curveGrid,"dark"), source=field(curveGrid,"source");
  source.dir="auto";
  for(const [input,key] of [[alpha,"alphaHelp"],[gross,"grossHelp"],[dark,"darkHelp"],[source,"sourceHelp"]])
    input.closest("label").append(label("small",key));
  calibration.append(label("h4","curve"),label("p","limits"),curveGrid);
  const advanced=el("section","cs-solar-advanced"),advancedButton=label("button","advanced"),advancedContent=el("div","cs-solar-advanced-content");
  advancedButton.type="button";advancedContent.id="climateSolarAdvancedContent";advancedContent.hidden=true;
  advancedButton.setAttribute("aria-controls",advancedContent.id);advancedButton.setAttribute("aria-expanded","false");
  advancedButton.onclick=()=>{advancedContent.hidden=!advancedContent.hidden;advancedButton.setAttribute("aria-expanded",String(!advancedContent.hidden));};
  advancedContent.append(calibration);advanced.append(advancedButton,advancedContent);
  const settings=el("section","climate-card cs-solar-card");
  settings.append(label("h3","title"));
  q("climateExtraFields").append(settings);
  const fields={solarLatitude:lat,solarLongitude:lon,solarUtcOffset:offset,solarUtcMode:offsetMode,solarAlpha:alpha,solarGross:gross,solarDark:dark,solarReference:source};
  const cropId=el("input");
  cropId.type="hidden";
  calibration.append(cropId);
  fields.solarCrop=cropId;
  const curveInputs=[alpha,gross,dark,source];
  const crop=()=>q("climateExpertCrop").value;
  const resetCurve=()=>{for(const input of curveInputs)input.value="";cropId.value="";};
  calibration.addEventListener("input",()=>{
    if(cropId.value&&cropId.value!==crop())resetCurve();
    cropId.value=crop();
  });
  q("climateExpertCrop").addEventListener("change",resetCurve);
  function curveFor(selected){
    if(!curveInputs.some(input=>input.value.trim()))return null;
    if(!selected||selected!==cropId.value||selected==="pineapple")throw new RangeError("crop");
    const a=number(alpha),g=number(gross),d=number(dark);
    if(!(a>0&&a<=1&&g>0&&g<=1000&&Number.isFinite(d)&&d>=0&&d<g&&source.value.trim()&&source.value.trim().length<=300))
      throw new RangeError("curve");
    return {alpha:a,gross_max:g,dark_respiration:d,reference:source.value.trim()};
  }
  function context(selected) {
    const options={};
    const latitude=parseAssayInput(lat.value),longitude=parseAssayInput(lon.value);
    if(latitude!=null||longitude!=null){
      if(Number.isFinite(latitude)&&Math.abs(latitude)<90&&(longitude===null||Number.isFinite(longitude)&&Math.abs(longitude)<=180)){
        options.latitude=latitude;options.longitude=longitude;
      }else options.invalidLocation=true;
    }
    try{if(selected)options.curve=curveFor(selected);}catch{options.invalidCurve=true;}
    return options;
  }
  function place(action){
    if(offsetMode.value==="auto")offset.value=String(deviceOffset());
    settings.hidden=!["readings","calculate"].includes(action);
    if(["readings","calculate"].includes(action)){
      settings.append(location,advanced);
    }else if(action==="history"){
      rows[0].grid.before(location);
      actions.before(advanced);
    }
  }
  const run=label("button","run"), print=label("button","print"), save=label("button","save");
  const output=el("div","cl-tool-results"), status=el("p"), actions=el("div","cl-tool-actions");
  status.setAttribute("role","status");
  for(const button of [run,print,save])button.type="button";
  actions.append(run,print,save);
  const productivity=el("section");
  productivity.append(label("h4","efficiency"),label("p","massHelp"));
  const gain=field(productivity,"dryGain");
  for(const row of rows)row.date.addEventListener("change",()=>{gain.value="";if(offsetMode.value==="auto")offset.value=String(deviceOffset());});
  advancedContent.append(productivity);root.append(more,advanced,actions,status,output);
  // Device offset is evaluated for the requested civil date (DST may differ).
  function deviceOffset(){
    let day;
    try{day=journalDate(q("climateDetailPanel").dataset.navigationKey==="history"?rows[0].date.value:q("climateTimestamp").value.slice(0,10));}catch{day=null;}
    const date=day?new Date(day+"T12:00:00"):new Date();
    return -date.getTimezoneOffset()/60;
  }
  let settingAutomaticOffset=false;
  offset.addEventListener("input",()=>{if(!settingAutomaticOffset)offsetMode.value="manual";});
  function useDeviceOffset(){
    offsetMode.value="auto";settingAutomaticOffset=true;
    try{updateField(offset,deviceOffset());}finally{settingAutomaticOffset=false;}
  }
  function updateField(input,value){
    input.value=String(value);input.dispatchEvent(new Event("input",{bubbles:true}));
    input.dispatchEvent(new Event("change",{bubbles:true}));
  }
  let locationTicket=0;
  for(const input of [lat,lon])input.addEventListener("input",()=>{locationTicket++;gps.disabled=false;locationStatus.textContent="";});
  deviceTime.onclick=()=>{useDeviceOffset();locationStatus.textContent=text("deviceTimeSet");};
  gps.onclick=async()=>{
    if(!globalThis.navigator?.geolocation){locationStatus.textContent=text("gpsUnavailable");return;}
    const ticket=++locationTicket;gps.disabled=true;locationStatus.textContent=text("gpsWaiting");
    const fail=()=>{if(ticket===locationTicket){gps.disabled=false;locationStatus.textContent=text("gpsUnavailable");}};
    try{
      const native=globalThis.window?.Capacitor;
      const bridge=native?.Plugins?.AgrinestLocation;
      if(native?.getPlatform?.()==="android"&&bridge?.ensureEnabled){
        const result=await bridge.ensureEnabled();
        if(ticket!==locationTicket)return;
        if(!result?.enabled){fail();return;}
      }
      navigator.geolocation.getCurrentPosition(({coords})=>{
      if(ticket!==locationTicket)return;
      const {latitude,longitude}=coords;
      if(!Number.isFinite(latitude)||Math.abs(latitude)>=90||!Number.isFinite(longitude)||Math.abs(longitude)>180){fail();return;}
      updateField(lat,Number(latitude.toFixed(5)));updateField(lon,Number(longitude.toFixed(5)));
      useDeviceOffset();gps.disabled=false;locationStatus.textContent=text("gpsSet");
    },fail,{enableHighAccuracy:true,timeout:15000,maximumAge:0});}catch{fail();}
  };
  // Mount the same real controls in settings; Reports reuses them without copies.
  place("readings");
  let report=null, revision=0;
  function clear() {
    revision++;
    report=null;
    output.replaceChildren();
    status.textContent="";
    save.disabled=print.disabled=true;
    run.disabled=false;
  }
  function render() {
    output.replaceChildren();
    if(!report)return;
    const fmt=value=>formatNumber(value,2);
    output.append(el("h3","",text("title")),el("p","",[report.inputs.zone,report.inputs.station,q("climateExpertCrop").selectedOptions[0]?.textContent].filter(Boolean).join(" · ")));
    const line=(key,value)=>output.append(el("p","",text(key)+" · "+value));
    const dateLabel=iso=>dateFormatter(i18n.getLocale(),{timeZone:"UTC",dateStyle:"medium"}).format(new Date(iso));
    for(const day of report.days) {
      const {annual,light,points}=day;
      const estimated=points.filter(p=>p.method==="spectral_estimate").length;
      const season=Number.isFinite(report.inputs.latitude)?solarSeason(day.day,report.inputs.latitude):null;
      output.append(el("h4","",dateLabel(day.day)+(season?" · "+text(season):"")));
      line(day.source,clock(day.sunrise_min,i18n.getLocale())+" – "+clock(day.sunset_min,i18n.getLocale())+" · "+fmt(Number.isFinite(day.daylight_min) ? day.daylight_min/60 : null)+" h");
      line("nightHours",fmt(day.night_minutes/60)+" h");
      if(estimated)line("estimated",fmt(estimated)+" / "+fmt(points.length));
      if(Number.isFinite(day.week_delta_minutes)) line("weekly",(day.week_delta_minutes>0?"+":"")+fmt(day.week_delta_minutes)+" min");
      function addPhaseSummaries(){
      for(const phase of ["day","night"]){
        const data=day.phase_summary?.[phase];
        if(!data)continue;
        const metrics=[["air_temp_c","°C"],["rh_percent","%"],["air_vpd_kpa","kPa"],["leaf_vpd_kpa","kPa"],
          ["leaf_dewpoint_margin_c","°C"],["rootzone_temp_c","°C"],["rootzone_vwc_percent","%"],["co2_ppm","ppm"],["ppfd_umol_m2_s","µmol m⁻² s⁻¹"]];
        if(!metrics.some(([key])=>data[key]))continue;
        output.append(el("h4","",text(phase+"Mean")));
        for(const [key,unit] of metrics)if(data[key])
          output.append(el("p","",i18n.t("science."+key)+" · "+fmt(data[key].mean)+" "+unit+" · "+fmt(data[key].minutes)+" min"));
        if(Number.isFinite(data.photons_mol_m2))line("photons",fmt(data.photons_mol_m2)+" mol m⁻²");
        if(Number.isFinite(data.leaf_net_mol_co2_m2))
          line("carbon",fmt(data.leaf_net_mol_co2_m2)+" mol CO₂ m⁻² · "+fmt(data.net_umol_co2_m2_s.minutes)+" min");
      }
      }
      addPhaseSummaries();
      const charts=[];
      if(annual) {
        const low=annual.short.minutes/60, high=annual.long.minutes/60;
        line("short",dateLabel(annual.short.date)+" · "+fmt(low)+" h");
        line("long",dateLabel(annual.long.date)+" · "+fmt(high)+" h");
        if(high>low) charts.push(reportDial({label:text("annual"),value:day.daylight_min/60,unit:"h",low,high,format:fmt,
          bands:[{upper:low+(high-low)/3,status:"cool"},{upper:low+2*(high-low)/3,status:"green"},{upper:high,status:"warm"}]}));
      }
      for(const [key,row,count] of [["max",day.day_max,day.counts.day],["min",day.night_min,day.counts.night]]) {
        line(key,row?fmt(row[0])+" °C · "+formatRecordedTime(row[1],i18n.getLocale())+" · n="+fmt(count):"—");
      }
      if(day.daylight_delta_from_longest_min!=null) line("deltaLongest",fmt(day.daylight_delta_from_longest_min/60)+" h");
      if(Number.isFinite(day.dli_below_min_mol_m2))line("deficit",fmt(day.dli_below_min_mol_m2)+" mol m⁻²");
      if(day.compensation_ppfd!=null) {
        line("compensation",fmt(day.compensation_ppfd)+" µmol m⁻² s⁻¹");
        line("netHours",light.net_positive_observed_hours==null?"—":fmt(light.net_positive_observed_hours)+" h");
      }
      const fit=day.temperature_backtest;
      if(fit) line("temperatureFit",fmt(fit.mae_c)+" °C / "+fmt(fit.persistence_mae_c)+" °C");
      line("coverage",Number.isFinite(light.light_time_coverage_fraction) ? fmt(100*light.light_time_coverage_fraction)+" %" : "—");
      if(light.dli_mol_m2_day!=null) {
        line("dli",fmt(light.dli_mol_m2_day)+" mol m⁻² d⁻¹");
        if(day.minimum_percent!=null)line("target",fmt(day.minimum_percent)+" % · "+fmt(day.crop_reference.min)+"–"+fmt(day.crop_reference.max)+" mol m⁻² d⁻¹");
      } else line("partial",Number.isFinite(light.integrated_light_partial_mol_m2)?fmt(light.integrated_light_partial_mol_m2)+" mol m⁻²":"—");
      const last=points[points.length-1];
      if(last) {
        line("latest",formatRecordedTimestamp(last.timestamp,i18n.getLocale())+" · "+fmt(last.ppfd)+" µmol m⁻² s⁻¹");
        charts.push(observationPlot("PPFD",points.map(p=>({minute:p.minute,value:p.ppfd})),"µmol m⁻² s⁻¹",fmt));
        if(last.gross_percent!=null) {
          line("net",fmt(last.net_umol_co2_m2_s)+" µmol CO₂ m⁻² s⁻¹");
          line("response",fmt(last.gross_percent)+" %");
          charts.push(reportDial({label:text("response"),value:last.gross_percent,unit:"%",low:0,high:100,format:fmt,
            bands:[{upper:33.33,status:"cool"},{upper:66.67,status:"warm"},{upper:100,status:"green"}]}));
          charts.push(observationPlot(text("net"),points.map(p=>({minute:p.minute,value:p.net_umol_co2_m2_s})),"µmol CO₂ m⁻² s⁻¹",fmt));
        } else line("curve",text("limits"));
      } else output.append(labelStatic("empty"));
      reportVisuals(output,charts);
    }
    function labelStatic(key){return el("p","",text(key));}
    if(report.light_use){
      const use=report.light_use;
      line("dryGain",fmt(report.inputs.dry_gain_g_m2)+" g m⁻² · "+fmt(use.dry_gain_g_m2_day)+" g m⁻² d⁻¹");
      line("efficiency",Number.isFinite(use.dry_g_per_incident_mol)?fmt(use.dry_g_per_incident_mol)+" g/mol":text("insufficient"));
    }
    if(report.inputs.curve)line("source",report.inputs.curve.reference);
    output.append(labelStatic("caution"));
  }
  const minutes=input=>input.value?input.valueAsNumber/60000:null;
  function number(input) {
    const value=parseAssayInput(input.value);
    if(value!==null&&!Number.isFinite(value))throw new RangeError("number");
    return value;
  }
  run.addEventListener("click",async()=>{
    clear();
    const ticket=revision;
    run.disabled=true;
    try {
      const days=rows.filter(r=>r.date.value.trim()||r.rise.value||r.set.value).map(r=>({
        day:journalDate(r.date.value),sunrise_min:minutes(r.rise),sunset_min:minutes(r.set),
      }));
      const curve=curveFor(crop());
      if(offsetMode.value==="auto"){
        const offsets=new Set(days.filter(row=>row.sunrise_min==null).map(row=>-new Date(row.day+"T12:00:00").getTimezoneOffset()/60));
        if(offsets.size>1)throw new RangeError("mixed UTC offsets");
        if(offsets.size===1)offset.value=String([...offsets][0]);
      }
      const hours=number(offset);
      const result=await api.postJson("/climate/photoperiod/v1",{
        days,dry_gain_g_m2:number(gain),latitude:number(lat),longitude:number(lon),utc_minutes:hours==null?null:hours*60,
        zone:q("climateZone").value.trim(),station:q("climateStation").value.trim(),
        crop:q("climateExpertCrop").value||null,curve,
      },text("invalid"));
      if(ticket!==revision)return;
      report=result;render();
      save.disabled=print.disabled=false;
    } catch(error) {
      if(ticket===revision){clear();status.textContent=text(error.status===503?"storage":"invalid");}
    } finally {if(ticket===revision)run.disabled=false;}
  });
  print.addEventListener("click",()=>{if(report)printFarmerReport(output,i18n);});
  save.addEventListener("click",()=>{if(report)exportReport(report,"agrinest-photoperiod.json");});
  root.addEventListener("input",clear);
  settings.addEventListener("input",clear);
  for(const field of [q("climateZone"),q("climateStation")])field.addEventListener("input",clear);
  for(const id of ["climateZone","climateStation","climateExpertCrop"])q(id).addEventListener("change",()=>{gain.value="";clear();});
  q("climateHistoryDate").addEventListener("change",()=>{clear();gain.value="";rows[0].date.value=q("climateHistoryDate").value;if(offsetMode.value==="auto")offset.value=String(deviceOffset());});
  i18n.onLocaleChange(()=>{for(const [item,key] of labels)item.textContent=text(key);render();});
  clear();
  return {clear,fields,place,context,reset(){locationTicket++;gps.disabled=false;locationStatus.textContent="";lat.value=lon.value="";offsetMode.value="auto";offset.value=String(deviceOffset());gain.value="";resetCurve();clear();}};
}

