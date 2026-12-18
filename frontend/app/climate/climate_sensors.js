import { numberFormatter } from "../formatting.js";
import { createElement as node } from "../dom.js";
import { renderClimateHistoryVisuals } from "./climate_visuals.js";
import { referenceBars, reportVisuals } from "./climate_visuals.js";
import { copyClimatePanel, printFarmerReport } from "./climate_reports.js";
import { journalClimateObservations } from "./climate_shared_context.js";

export function renderVpdLearning(model, output, t, nf) {
  if (!model || model.status === "stale") return;
  if (!Object.keys(model.models).length) {
    output.append(node("p", undefined, t("vpdSamples")));
    return;
  }
  output.append(node("p", undefined, t("vpdForecast") + " · " + model.as_of + " + " + nf.format(model.horizon_minutes) + " min"));
  for (const [key, row] of Object.entries(model.models)) {
    const estimate = Number.isFinite(row.estimate_kpa) ? nf.format(row.estimate_kpa) + " kPa" : t("vpdWithheld");
    output.append(node("p", undefined, t(key) + " · " + estimate));
    output.append(node("p", undefined, t("vpdValidation") + " · " +
      nf.format(row.mae_kpa) + " / " + nf.format(row.persistence_mae_kpa) + " kPa · n = " + nf.format(row.validation_steps)));
  }
}

export function mountClimateSensors({ api, i18n, exportReport }) {
  const root=document.getElementById("climateSensorsForm");
  const t=key=>i18n.t("science."+key);

  const labels=[];
  function translated(tag,key) {
    const item=node(tag,undefined, t(key));
    labels.push([item,key]);
    return item;
  }
  const input=node("textarea");
  input.rows=8;
  input.setAttribute("aria-label",t("sensorFormat"));
  const file=node("input");
  file.type="file";
  file.accept=".json,application/json";
  const status=node("p"),output=node("div");
  status.setAttribute("role","status");
  const run=translated("button","engCalculate"),copy=translated("button","lightCopy"),
    print=translated("button","climatePrint"),download=translated("button","export");
  for(const [b,key] of [[run,"calculate"],[copy,"copy"],[print,"print"],[download,"export"]]) {b.type="button";b.dataset.clControl=key;}
  output.className="cl-tool-results";
  let report=null,revision=0,reportInputs=null,source="imported_json";
  function invalidate(){
    revision++;
    report=null;
    reportInputs=null;
    status.textContent="";
    output.replaceChildren();
    copy.disabled=print.disabled=download.disabled=true;
  }
  function render(){
    output.replaceChildren();
    if(!report) return;
    if(source==="manual_journal") output.append(node("p",undefined, t("climateJournalSource")));
    const nf=numberFormatter(i18n.getLocale(),{maximumFractionDigits:3});
    function metric(key,value,unit){
      if(Number.isFinite(value)) output.append(node("p",undefined, t(key)+": "+nf.format(value)+" "+unit));
    }
    for(const s of report.streams){
      output.append(node("h3",undefined, s.zone_id+" / "+s.sensor_id));
      output.append(node("p",undefined, t("sensorSamples")+": "+s.samples+" | "+s.latest.timestamp));
      output.append(node("p",undefined, t("sensor_"+s.timeliness_status)));
      renderVpdLearning(s.vpd_learning, output, t, nf);
      metric("sensorAge",s.latest_age_minutes,"min");
      metric("air_temp_c",s.latest.air_temp_c,"°C");
      metric("rh_percent",s.latest.rh_percent,"%");
      metric("air_vpd_kpa",s.latest.physics?.air_vpd_kpa,"kPa");
      metric("leaf_vpd_kpa",s.latest.physics?.leaf_vpd_kpa,"kPa");
      metric("ppfd_umol_m2_s",s.latest.ppfd_umol_m2_s,"µmol/m²/s");
      metric("leaf_temp_c",s.latest.leaf_temp_c,"°C");
      metric("co2_ppm",s.latest.co2_ppm,"ppm");
      metric("rootzone_temp_c",s.latest.rootzone_temp_c,"°C");
      metric("rootzone_vwc_percent",s.latest.rootzone_vwc_percent,"%");
      // The sensor contract names air VPD vpd_kpa, whereas the readings catalogue uses air_vpd_kpa.
      const metricLabel = key => key === "vpd_kpa" ? "air_vpd_kpa" : key === "dli_mol_m2_day" ? "lightDli" : key;
      function comparison(row){
        if(!row) return;
        output.append(node("p",undefined, t(metricLabel(row.metric))+": "+nf.format(row.observed)+" | "+
          nf.format(row.reference_min)+"–"+nf.format(row.reference_max)+" | "+t("sensor_"+row.status)));
      }
      for(const row of s.reference_comparisons) comparison(row);
      const units={air_temp_c:"°C",leaf_temp_c:"°C",rh_percent:"%",vpd_kpa:"kPa",air_vpd_kpa:"kPa",leaf_vpd_kpa:"kPa",co2_ppm:"ppm",ppfd_umol_m2_s:"µmol/m²/s",rootzone_temp_c:"°C",rootzone_vwc_percent:"%"};
      reportVisuals(output,[referenceBars(s.zone_id+" / "+s.sensor_id,s.reference_comparisons.filter(row=>units[row.metric]).map(row=>({name:t(metricLabel(row.metric)),value:row.observed,min:row.reference_min,max:row.reference_max,unit:units[row.metric]})),value=>nf.format(value))]);
      const chartDay=node("select");
      chartDay.setAttribute("aria-label",t("journalDate"));
      for(const day of s.daily)chartDay.add(new window.Option(day.local_date,day.local_date));
      if(s.daily.length)chartDay.value=s.daily[s.daily.length-1].local_date;
      const history=node("div");
      const entriesByDay = new Map();
      for (const row of s.series || []) {
        const day = row.timestamp.slice(0, 10);
        if (!entriesByDay.has(day)) entriesByDay.set(day, []);
        entriesByDay.get(day).push({ reading: row, physics: row });
      }
      function renderStreamDay(){
        history.replaceChildren();
        const entries=entriesByDay.get(chartDay.value) || [];
        renderClimateHistoryVisuals(history,entries,t,value=>nf.format(value));
      }
      if(s.daily.length){const label=node("label",undefined, t("journalDate"));label.append(chartDay);output.append(label,history);chartDay.addEventListener("change",renderStreamDay);renderStreamDay();}
      for(const day of s.daily){
        output.append(node("h4",undefined, day.local_date));
        metric("sensorDailyMeanTemp",day.mean_air_temp_c_sampled,"°C");
        metric("sensorDailyMinTemp",day.min_air_temp_c_sampled,"°C");
        metric("sensorDailyMaxTemp",day.max_air_temp_c_sampled,"°C");
        metric("sensorDailyMeanRh",day.mean_rh_percent_sampled,"%");
        metric("sensorDailyVpd",day.time_weighted_air_vpd_kpa,"kPa");
        metric("lightDli",day.dli_mol_m2_day,"mol/m²/day");
        metric("lightPartial",day.integrated_light_partial_mol_m2,"mol/m²");
        metric("lightCoverage",100*day.light_time_coverage_fraction,"%");
        comparison(day.reference_comparison);
        const timing=day.leaf_vpd_target_time;
        if(timing){
          output.append(node("p",undefined, t("leafTargetTime")+" · "+nf.format(timing.minimum_kpa)+"–"+nf.format(timing.maximum_kpa)+" kPa · "+timing.reference));
          metric("leafTargetCoverage",100*timing.coverage_fraction,"%");
          metric("leafTargetCovered",timing.covered_seconds/3600,"h");
          if(Number.isFinite(timing.estimated_in_target_percent_of_covered_time)){
            const meter=node("meter");meter.min=0;meter.max=100;meter.value=timing.estimated_in_target_percent_of_covered_time;meter.setAttribute("aria-label",t("leafTargetTime"));output.append(meter);
            metric("leafTargetTime",timing.estimated_in_target_percent_of_covered_time,"%");
            metric("leafTargetHours",timing.estimated_in_target_seconds/3600,"h");
          } else output.append(node("p",undefined, t("leafTargetNoIntervals")));
          output.append(node("p",undefined, t("leafTargetTimeNote")));
        }
        for(const warning of day.warnings) output.append(node("p",undefined, t("sensor_"+warning)));
      }
      for(const warning of s.warnings) output.append(node("p",undefined, t("sensor_"+warning)));
    }
    copy.disabled=print.disabled=download.disabled=false;
  }
  input.addEventListener("input",()=>{source="imported_json";invalidate();});
  file.addEventListener("change",async()=>{
    source="imported_json";
    invalidate();
    const ticket=revision,f=file.files[0];
    if(!f) return;
    try{
      if(f.size>1000000) throw new Error(t("sensorFileLimit"));
      const value=await f.text();
      if(ticket!==revision) return;
      input.value=value;
    }catch(error){if(ticket===revision) status.textContent=error.message;}
  });
  run.addEventListener("click",async()=>{
    invalidate();
    const ticket=revision;
    try{
      const data=JSON.parse(input.value);
      if(!data || typeof data !== "object" || Array.isArray(data) || !Array.isArray(data.observations)) throw new Error(t("sensorFormat"));
      const result=await api.postJson("/climate/analyze",{data},t("invalid"));
      if(ticket!==revision) return;
      report=result;
      reportInputs=data;
      render();
    }catch(error){if(ticket===revision) status.textContent=error.message;}
  });
  copy.addEventListener("click", () =>
    copyClimatePanel(report, output, status, i18n));
  print.addEventListener("click",()=>{if(report) printFarmerReport(output,i18n);});
  const getReport=()=>report ? {...report,inputs:reportInputs,observation_source:source} : null;
  download.addEventListener("click",()=>{if(report) exportReport(getReport(),"agrinest-nutrilab-climate-sensors.json");});
  const actions=node("div");actions.className="cl-tool-actions";actions.append(run,copy,print,download);
  root.append(translated("p","sensorInstructions"),file,input,actions,status,output);
  i18n.onLocaleChange(()=>{for(const [item,key] of labels)item.textContent=t(key);input.setAttribute("aria-label",t("sensorFormat"));if(report)render();});
  invalidate();
  return {getReport,analyzeJournal(entries){
    source="manual_journal";
    input.value=JSON.stringify(journalClimateObservations(entries),null,2);
    run.click();
  }};
}
