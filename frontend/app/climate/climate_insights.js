import { renderBrief } from "./climate_brief.js";
import { scenarioQuestion } from "./scenario_question.js";
// Private journal analytics. All forecasts are relative to the selected observation.
import { reportFields, physicsFields } from "./climate_shared_context.js";
import { numberFormatter } from "../formatting.js";
import { formatRecordedTimestamp } from "../civil_day.js";

const margin = "leaf_dewpoint_margin_c";
const metrics = [...physicsFields,[margin,"°C"],...reportFields];
const units = new Map(metrics);
const aliases = [
  [/شبنم|میعان|تقطیر|خیس|عرق|condens|dew|露点|taupunkt|dauw|rocío/,[margin,"dewpoint_c","leaf_temp_c"]],
  [/vpd|وی پی دی|فشار بخار|تعرق|کسری بخار|کمبود بخار|خشکی هوا/,["leaf_vpd_kpa","air_vpd_kpa"]],
  [/ریشه|بستر|خاک|vwc|root|wurzel|raíz|wortel|根/,["rootzone_temp_c","rootzone_vwc_percent"]],
  [/نور|تابش|لوکس|ppfd|lux|light|dli|licht|luz|光/,["illuminance_lux","outside_illuminance_lux","ppfd_umol_m2_s","outside_ppfd_umol_m2_s","outside_radiation_w_m2"]],
  [/کربن|co[₂2]|کربنیک/,["co2_ppm","outside_co2_ppm"]],
  [/رطوبت|humidity|\b(?:rh|hr)\b|feuchte|humedad|vocht|湿度/,["rh_percent","outside_rh_percent","absolute_humidity_g_m3"]],
  [/دما|گرم|سرد|حرارت|temp|温度/,["air_temp_c","leaf_temp_c","rootzone_temp_c","outside_temp_c"]],
  [/برگ|leaf|blatt|hoja|blad|叶/,["leaf_temp_c","leaf_vpd_kpa",margin]],
  [/باد|wind|viento|风/,["wind_m_s"]],
];
function median(values) {
  const sorted = [...values].sort((a,b)=>a-b);
  const mid = Math.floor(sorted.length/2);
  return (sorted[mid]+sorted[(sorted.length-1)>>1])/2;
}
function seriesFor(report,day) {
  const anchor = report.reading;
  const end = Date.parse(anchor.timestamp);
  const records = new Map();
  for (const row of day?.entries ?? []) {
    const r = row.reading;
    const time = Date.parse(r.timestamp);
    if (r.zone_id !== anchor.zone_id || (r.station_id??null) !== (anchor.station_id??null)
        || r.timestamp.slice(0,10) !== anchor.timestamp.slice(0,10) || !(time < end) || !Number.isFinite(time)) continue;
    // Ambiguous duplicates are excluded rather than averaged.
    records.set(time, records.has(time) ? null : row);
  }
  if (Number.isFinite(end)) records.set(end,report);
  return [...records].filter(([,row])=>row).sort(([a],[b])=>a-b);
}
const valueAt = (row,key) => row.physics?.[key] ?? row.reading?.[key];
function recent(points) {
  const tail = points.slice(-32);
  if (tail.length < 3) return [];
  const gaps = tail.slice(1).map(([time],i)=>(time-tail[i][0])/60000);
  const cadence = median(gaps);
  const cut = gaps.findLastIndex(gap => gap>Math.min(30,3*cadence));
  return tail.slice(cut+1);
}
// Median pairwise slopes resist isolated spikes. Train on past points only.
function slope(rows) {
  const rates=[];
  for(let i=1;i<rows.length;i++) for(let j=0;j<i;j++)
    rates.push((rows[i][1]-rows[j][1])*3600000/(rows[i][0]-rows[j][0]));
  return median(rates);
}
export function outlook(points,key) {
  const run = recent(points);
  if(run.length<4) return {};
  const rate=slope(run.slice(-8));
  if(run.length<10) return {rate};
  const errors=[], baseline=[], minutes=[];
  for(let i=Math.max(4,run.length-12);i<run.length;i++){
    const [ts,v]=run[i], [prev,last]=run[i-1];
    const dt=(ts-prev)/60000;
    const predicted=last+slope(run.slice(Math.max(0,i-8),i))*dt/60;
    errors.push(Math.abs(v-predicted));
    baseline.push(Math.abs(v-last));
    minutes.push(dt);
  }
  const mean=xs=>xs.reduce((a,b)=>a+b,0)/xs.length;
  const horizon=median(minutes);
  const estimate=run.at(-1)[1]+rate*horizon/60;
  const plausible = Number.isFinite(estimate) && (key.endsWith("percent") ? estimate>=0&&estimate<=100
    : key.endsWith("_c")||key==="leaf_vpd_kpa"||estimate>=0);
  const reliable=plausible && horizon>=1 && horizon<=30 && mean(errors)<mean(baseline)
    && minutes.every(v=>v>=horizon/2&&v<=horizon*2);
  return {rate,mae:mean(errors),base:mean(baseline),horizon,estimate:reliable?estimate:null};
}
function normalized(value) {
  return value.toLowerCase().replaceAll("ي","ی").replaceAll("ك","ک").replaceAll("‌"," ").trim();
}

export function mountInsights({api,i18n,getLocalReport,getDay,getBank,getContext,root}) {
  const t=key=>i18n.t("science."+key);
  const label=key=>i18n.t("climate.ask."+key);
  const node=(tag,text)=>{const el=document.createElement(tag);if(text)el.textContent=text;return el;};
  const box=node("section"),title=node("h3"),input=node("input"),button=node("button");
  const result=node("div"),options=node("div");
  box.className="cl-tool-results";
  input.type="search";input.maxLength=240;input.dir="auto";
  button.type="button";button.className="btn btn--outline";
  const brief=node("div"),details=node("details"),more=node("summary");
  brief.setAttribute("role","status");
  details.append(more,result);
  details.hidden=true;
  options.className="cl-tool-actions";
  const toggle=node("button"),editor=node("div");
  toggle.type="button";toggle.className="btn btn--outline";
  editor.id="climateLocalQuestion";
  toggle.setAttribute("aria-controls",editor.id);
  toggle.setAttribute("aria-expanded","false");
  editor.hidden=true;
  toggle.onclick=()=>{
    editor.hidden=!editor.hidden;
    toggle.setAttribute("aria-expanded",String(!editor.hidden));
    if(!editor.hidden)input.focus();
  };
  const example=node("small");
  editor.append(example,input,button,options);
  box.append(title,toggle,editor,brief,details);
  root.prepend(box);
  let lastQuery=null, revision=0;
  let contextKey,contextPromise;
  function reset(){revision++;lastQuery=null;result.replaceChildren();brief.replaceChildren();details.hidden=true;}
  function extra(reading,options,hypothetical) {
    const {latitude,longitude,curve}=options;
    const payload={reading,latitude,longitude,curve,hypothetical};
    const key=JSON.stringify(payload);
    if(key!==contextKey){
      contextKey=key;
      contextPromise=api.postJson("/climate/consultation",payload,t("invalid")).catch(()=>{
        if(key===contextKey)contextKey=null;
        return {unavailable:true};
      });
    }
    return contextPromise;
  }
  function matchCrops(guides,r,query){
    const matched=r?.crop?.startsWith("field_")?[]:Object.keys(guides).filter(k=>guides[k].aliases.split("|").some(word=>query.includes(normalized(word))));
    if(matched.includes("broccoli")&&matched.includes("cabbage")&&!query.includes("کلم پیچ"))matched.splice(matched.indexOf("cabbage"),1);
    return matched;
  }
  const buildQuery=(selection,summary)=>summary?"":normalized(input.value)+(selection?" "+selection.join(" "):"");
  const cropsToShow=(matched,scenario,r)=>matched.length?matched:scenario===null&&r?.crop?[r.crop]:[];
  function onlyNamesCrop({matched,selection,query,scenario}){
    return Boolean(matched.length&&!selection&&!aliases.some(([pattern])=>pattern.test(query))&&
      !/توصیه|وضعیت|شرایط|فتوسنتز|فصل|زمست|تابست|رشد/.test(query)&&!scenario);
  }
  const cropGuides=bank=>bank?.crop_consultation??{};
  async function ask(selection,summary=false) {
    const ticket=++revision;
    result.replaceChildren();brief.replaceChildren();
    details.hidden=false;details.open=true;
    lastQuery={selection,summary};
    let report=getLocalReport?.(), r=report?.reading;
    const day=getDay(),bank=getBank();
    const locale=i18n.getLocale();
    const formatter=numberFormatter(locale,{maximumFractionDigits:4});
    const fmt=v=>Number.isFinite(v)?formatter.format(v):"—";
    const query=buildQuery(selection,summary);
    const keys=new Set(selection??[]);
    const guides=cropGuides(bank);
    const matched=matchCrops(guides,r,query);
    if(/گل کلم|گل‌کلم|کلم گل/.test(query)){result.append(node("p",label("unknown")));return;}
    const scenario=selection?null:scenarioQuestion(query);
    const crops=cropsToShow(matched,scenario,r);
    for(const crop of crops){
      function renderCropGuide(){
      const guide=guides[crop], profile=bank?.greenhouse_climate_profiles?.[crop];
      const dli=bank?.crop_dli?.[crop],rootRange=bank?.rootzone_temperature_profiles?.[crop];
      result.append(node("h4",bank?.field_profiles?.[crop]?.[locale]??bank?.field_profiles?.[crop]?.en??guide?.[locale]??guide?.en??crop));
      if(guide)result.append(node("p",locale==="fa"?guide.advice_fa:guide.advice_en));
      const range=(name,limits,unit)=>{
        if(limits)result.append(node("p",name+" · "+fmt(limits.min)+" – "+fmt(limits.max)+" "+unit));
      };
      if(profile){
        result.append(node("small",label("general")));
        range(t("expertDay"),profile.day_air_temp_c,"°C");
        range(t("expertNight"),profile.night_air_temp_c,"°C");
        range(t("rh_percent"),profile.rh_percent,"%");
      }else if(/رطوبت|humidity|\b(?:rh|hr)\b/.test(query))result.append(node("p",label("missingRange")));
      range("DLI",dli,"mol m⁻² d⁻¹");
      range(t("rootzone_temp_c"),rootRange,"°C");
      function appendSources(){
      const refs=node("details");
      refs.append(node("summary",t("targetSource")));
      const urls=new Set([guide?.source,guide?.gas_source,profile?.source,dli?.source,rootRange?.source].filter(Boolean));
      for(const url of urls)if(url.startsWith("https://")){
        const a=node("a",new URL(url).hostname);a.href=url;a.target="_blank";a.rel="noopener noreferrer";
        refs.append(a,node("br"));
      }
      if(urls.size)result.append(refs);
      }
      appendSources();
      }
      renderCropGuide();
    }
    async function runScenario(){
      const daytime=/(?:^|\s)(?:روز|day)(?:\s|$)/.test(query);
      const nighttime=/(?:^|\s)(?:شب|night)(?:\s|$)/.test(query);
      if(!scenario||matched.length>1||(matched.length&&daytime===nighttime)){
        result.append(node("p",label("example")));return false;
      }
      const payload={...scenario,zone_id:"scenario",timestamp:new Date().toISOString()};
      if(matched.length){payload.crop=matched[0];payload.period=daytime?"day":"night";}
      try {
        report=await api.postJson("/climate/manual-reading",payload,t("invalid"));
        if(ticket!==revision)return false;
        r=report.reading;
        result.append(node("strong",label("hypothesis")));
        for(const key of ["air_temp_c","rh_percent","leaf_temp_c","air_vpd_kpa","leaf_vpd_kpa","dewpoint_c",margin])
          if(Number.isFinite(valueAt(report,key)))keys.add(key);
      }catch{if(ticket===revision)result.append(node("p",t("invalid")));return false;}
      return true;
    }
    if(scenario!==null){
      if(!await runScenario())return;
    }else if(matched.length&&(matched.length!==1||matched[0]!==r?.crop))return;
    if(!r){details.hidden=true;brief.append(node("p",t("cloudNeedReading")));return;}
    const setup=scenario?{}:getContext(r.crop);
    if(onlyNamesCrop({matched,selection,query,scenario}))return;
    let auto=null;
    async function presentBrief(){
    const needsExtra=!scenario&&(setup.latitude!=null||setup.curve||r.leaf_temp_c==null&&r.crop&&Number.isFinite(report.light_snapshot?.inside?.ppfd_umol_m2_s));
    const present=context=>{
      brief.replaceChildren();
      renderBrief({host:brief,report,query,context,options:setup,i18n,scenario,summary,day,bank});
    };
    details.open=false;
    auto=needsExtra?extra(r,setup,false):null;
    present(needsExtra?{pending:true}:{});
    if(auto){
      const context=await auto;
      if(ticket!==revision)return false;
      present(context);
    }
      return true;
    }
    if(!await presentBrief())return;
    const rows=scenario?[]:seriesFor(report,day);
    if(setup.curve&&auto)result.append(node("p",t("targetSource")+" · "+setup.curve.reference));
    if(scenario && locale==="fa")for(const line of report.farmer_advice_fa??[])result.append(node("p",line));
    function explainDiagnoses(){
    const expert=report.expert;
    const delta=report.decision_support?.inside_minus_outside_kpa;
    const diagnoses=expert?.diagnoses??[];
    const humid=diagnoses.find(row=>row.metric==="rh_percent");
    const thermal=diagnoses.find(row=>row.metric==="air_temp_c");
    const wet=report.physics?.leaf_condensation_possible===true;
    const conflict=expert?.constraint_conflict===true;
    function showDiagnosis(){
    if(wet)result.append(node("strong",label("wet")));
    if(conflict)result.append(node("p",label("conflict")));
    for(const d of diagnoses){
      if(d.status==="within")continue;
      result.append(node("p",t(d.metric)+" · "+fmt(d.value)+" "+d.unit+" · "+fmt(d.min)+" – "+fmt(d.max)+" "+d.unit+" · Δ "+fmt(d.value-d.target)+" "+d.unit));
    }
    const correction=expert?.actions?.find(a=>a.code==="vpd_rh_correction");
    const hasVpd=diagnoses.some(row=>row.metric==="leaf_vpd_kpa");
    const high=hasVpd?correction?.adjustment<0:humid?.status==="above";
    const low=hasVpd?correction?.adjustment>0:humid?.status==="below";
    if(wet||(high&&!conflict)){
      result.append(node("p",label(!Number.isFinite(delta)?"outsideMissing":delta>0?"drier":"moist")));
    }else if(low&&!conflict)result.append(node("p",label("lowRh")));
    if(thermal?.status==="above")result.append(node("p",label("hot")));
    if(thermal?.status==="below")result.append(node("p",label("cold")));
    if(correction&&!conflict&&!wet) result.append(node("p",label("conditional")+" · "+fmt(correction.min)+" – "+fmt(correction.max)+" %"));
    if(Number.isFinite(delta))result.append(node("p","Δ e (in − out) · "+fmt(delta)+" kPa"));
    if(Number.isFinite(report.inside_minus_outside_co2_ppm))result.append(node("p","Δ CO₂ (in − out) · "+fmt(report.inside_minus_outside_co2_ppm)+" ppm"));
    if(/کربن|co[₂2]|فتوسنتز/.test(query))result.append(node("p",label("gas")));
    function showSpectral(){
    for(const side of ["inside","outside"]){
      const light=report.light_snapshot?.[side];
      if(light?.method==="spectral_estimate")result.append(node("p",t(side==="inside"?"illuminance_lux":"outside_illuminance_lux")+" · "+t("lightSpectrum_"+light.spectrum)+" · PPFD ≈ "+fmt(light.ppfd_umol_m2_s)+" µmol m⁻² s⁻¹"));
    }
    }
    showSpectral();
    }
    showDiagnosis();
    }
    explainDiagnoses();
    function collectKeys(){
    if(query&&/توصیه|وضعیت|چه کار|چیکار|چکار|فتوسنتز|بهره وری|رشد/.test(query))
      ["air_temp_c","rh_percent","leaf_vpd_kpa",margin,"co2_ppm","ppfd_umol_m2_s"].forEach(k=>keys.add(k));
    if(!selection){
      for(const [pattern,fields] of aliases) if(pattern.test(query)) fields.forEach(k=>keys.add(k));
      for(const [key] of metrics) if(query.includes(normalized(t(key)))||query.includes(key)) keys.add(key);
      if(!query||/summary|خلاصه|وضعیت|همه|گزارش/.test(query)) for(const [key] of metrics)
        if(Number.isFinite(valueAt(report,key))) keys.add(key);
    }
    }
    collectKeys();
    if(!keys.size&&matched.length)return;
    if(!keys.size){if(!result.childElementCount)details.hidden=true;return;}
    function renderMetrics(){
    if(!scenario)result.append(node("p",[r.zone_id,r.station_id,formatRecordedTimestamp(r.timestamp,locale)].filter(Boolean).join(" · ")));
    const frag=document.createDocumentFragment();
    for(const key of keys) {
      const current=valueAt(report,key);
      const side=key==="ppfd_umol_m2_s"?"inside":key==="outside_ppfd_umol_m2_s"?"outside":null;
      if(side&&report.light_snapshot?.[side]?.method==="spectral_estimate")continue;
      function renderKey(){
      const unit=units.get(key);
      const block=node("section");
      block.append(node("strong",t(key)+" · "+fmt(current)+" "+unit));
      if(key===margin && Number.isFinite(current))
        block.append(node("p",label(current<=0?"wet":"dry")));
      if(key==="leaf_vpd_kpa"&&Number.isFinite(current)){
        const lo=r.leaf_vpd_target_min_kpa, hi=r.leaf_vpd_target_max_kpa;
        if(Number.isFinite(lo)&&Number.isFinite(hi)&&lo<hi)
          block.append(node("p",fmt(lo)+" – "+fmt(hi)+" kPa · Δ "+fmt(current-Math.max(lo,Math.min(hi,current)))+" kPa"));
      }
      const points=rows.map(([time,row])=>[time,valueAt(row,key)]).filter(([,v])=>Number.isFinite(v));
      function appendStats(){
      if(points.length>1){
        const values=points.map(p=>p[1]);
        const min=Math.min(...values),max=Math.max(...values);
        const stamp=v=>formatRecordedTimestamp(rows.find(([,row])=>valueAt(row,key)===v)[1].reading.timestamp,locale);
        block.append(node("p",label("stats")+" · "+fmt(values.length)+"/"+fmt(rows.length)+" · "+fmt(median(values))+" "+unit),
          node("p","↓ "+fmt(min)+" "+unit+" ("+stamp(min)+") · ↑ "+fmt(max)+" "+unit+" ("+stamp(max)+")"));
        if(key===margin) block.append(node("p",label("riskCount")+" · "+fmt(values.filter(v=>v<=0).length)+"/"+fmt(values.length)));
        if(Number.isFinite(current)){
          const {rate,mae,base,horizon,estimate}=outlook(points,key);
          if(Number.isFinite(rate)) block.append(node("p",label("trend")+" · "+fmt(rate)+" "+unit+"/h"));
          if(Number.isFinite(mae)) block.append(node("p",label("error")+" · "+fmt(mae)+" / "+fmt(base)+" "+unit));
          if(Number.isFinite(estimate)) block.append(node("p",label("estimate")+" (+"+fmt(horizon)+" min) · "+fmt(estimate)+" "+unit));
          else block.append(node("small",label("withheld")));
        }
      }
      }
      appendStats();
      frag.append(block);
      }
      renderKey();
    }
    result.append(frag);
    }
    renderMetrics();
  }
  function localize(){
    more.textContent=label("calculations");
    example.textContent=label("example");
    toggle.textContent=label("question");
    title.textContent=label("title");
    input.placeholder=label("placeholder");
    input.setAttribute("aria-label",label("title"));
    button.textContent=label("ask");
    options.replaceChildren();
    for(const [key,fields] of [["leaf_vpd_kpa",aliases[1][1]],["dewpoint_c",aliases[0][1]],["rootzone_vwc_percent",aliases[2][1]],["illuminance_lux",aliases[3][1]],["rh_percent",aliases[5][1]],["co2_ppm",aliases[4][1]],["air_temp_c",aliases[6][1]]]){
      const b=node("button",t(key));b.type="button";b.className="btn btn--outline";
      b.onclick=()=>{input.value=t(key);ask(fields);};options.append(b);
    }
  }
  input.oninput=reset;
  input.onkeydown=e=>{if(e.key==="Enter"&&!e.isComposing){e.preventDefault();ask();}};
  button.onclick=()=>ask();
  localize();
  i18n.onLocaleChange(localize);
  const refresh=()=>{if(lastQuery)ask(lastQuery.selection,lastQuery.summary);};
  i18n.onLocaleChange(refresh);
  return {clear:reset,refresh,summarize:()=>ask(["air_temp_c","rh_percent","leaf_vpd_kpa",margin],true)};
}
