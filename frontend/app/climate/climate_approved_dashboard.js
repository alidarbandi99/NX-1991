// Owner-approved climate dashboard. All scientific VPD calculations are supplied by the existing engine.
import { climateText } from "./climate_v4_messages.js";
import { climateJournalPoints } from "./climate_visuals.js";

export const climateSampleReading = Object.freeze({
  zone_id:"DEMO",air_temp_c:25,rh_percent:62,leaf_temp_c:24.7,
  ppfd_umol_m2_s:420,illuminance_lux:22680,indoor_light_spectrum:"sunlight",
  outside_temp_c:18.7,outside_rh_percent:48,outside_illuminance_lux:51840,
  outdoor_light_spectrum:"sunlight",co2_ppm:720,outside_co2_ppm:420,
  rootzone_temp_c:22.6,rootzone_vwc_percent:29,outside_radiation_w_m2:780,wind_m_s:.8,
});
const traces=[
  [21,20.8,20.6,20.7,21.2,21,21.4,21.2,22,22.5,23,22.8,24.5,25],
  [16.5,16.3,16.2,16.6,16.3,16.7,17,17.1,17.8,18,18.5,19,19.5,18.7],
  [64,66,63,64,61,60,58,56,59,57,58,56,60,62],
  [45,46,48,46,44,42,43,44,43,44,46,47,45,48],
  [0,0,0,0,8,22,75,140,210,280,340,380,405,420],
  [0,0,0,0,12,70,200,360,540,700,830,910,940,960],
  [700,688,704,690,680,694,672,687,700,729,744,753,748,720],
  [395,410,402,411,408,402,415,409,416,420,426,428,420,420],
];
const timestamp=h=>"2026-01-01T"+String(h).padStart(2,"0")+":00:00+00:00";
export async function loadClimateSample(api){
  const report=await api.postJson("/climate/manual-reading",{...climateSampleReading,timestamp:timestamp(13)},"Climate sample");
  const entries=traces[0].map((_,i)=>({reading:{timestamp:timestamp(i),air_temp_c:traces[0][i],outside_temp_c:traces[1][i],rh_percent:traces[2][i],outside_rh_percent:traces[3][i],ppfd_umol_m2_s:traces[4][i],co2_ppm:traces[6][i],outside_co2_ppm:traces[7][i]},light_snapshot:{inside:{ppfd_umol_m2_s:traces[4][i]},outside:{ppfd_umol_m2_s:traces[5][i]}}}));
  const fullDay=[...traces[4],408,365,310,230,150,90,35,10,0,0];
  const light=await api.postJson("/climate/light",{measurement_location:"canopy",intervals:fullDay.map((value,i)=>({start_minute:i*60,end_minute:(i+1)*60,value,unit:"ppfd"}))},"Climate sample light").catch(()=>null);
  return {report,entries,dli:light?.dli_mol_m2_day};
}
const words={
  settings:["Settings","تنظیمات"],reports:["Reports","گزارشات"],ai:["AI analysis","تحلیل هوش مصنوعی"],
  map:["Leaf VPD map","نقشه VPD برگ"],airMap:["Air VPD map","نقشه VPD هوا"],tools:["Climate tools","ابزارهای اقلیم"],
  inside:["Inside","داخل"],outsideLabel:["Outside","بیرون"],sample:["Sample data","داده نمونه"],
  noTarget:["No target","بدون هدف"],pending:["Not calculated","محاسبه نشده"],saved:["Saved","ثبت‌شده"],
  within_target:["On target","مطلوب"],below_target:["Low","کم"],above_target:["High","زیاد"],condensation:["Condensation","میعان"],
  temp:["Temperature","دما"],rh:["Relative humidity","رطوبت نسبی"],light:["Light","نور"],co2:["CO₂","CO₂"],
  leaf_temp_c:["Leaf temperature","دمای سطح برگ"],rootzone_temp_c:["Root temperature","دمای محیط ریشه"],
  rootzone_vwc_percent:["Root moisture","رطوبت حجمی محیط ریشه"],dli:["Daily light · DLI","نور تجمعی روزانه"],
  outside_radiation_w_m2:["Solar radiation","تابش خورشیدی"],wind_m_s:["Wind speed","سرعت باد"],ratio:["Inside/outside light","نسبت نور داخل به بیرون"],
  airTemp:["Air temperature (°C)","دمای هوا (°C)"],humidity:["Relative humidity (%)","رطوبت نسبی (%)"],
  context:["Greenhouse and time","گلخانه و زمان"],zone:["Zone","ناحیه"],outside:["Outside and roots","محیط بیرون و ریشه"],
  example:["Example values shown as placeholders; enter your own measurements.","اعداد کمرنگ نمونه‌اند؛ اندازه‌گیری واقعی خود را وارد کنید."],
};
const settingsWords = {
  insideSettings:["Indoor air and leaf","هوای داخل و سطح برگ","Innenluft und Blatt","Aire interior y hoja","Binnenlucht en blad","室内空气与叶片"],
  requiredSettings:["Only indoor temperature and humidity are required.","فقط دما و رطوبت داخل الزامی هستند.","Nur Innentemperatur und Feuchte sind Pflicht.","Solo temperatura y humedad interior son obligatorias.","Alleen binnentemperatuur en vochtigheid zijn vereist.","仅室内温度和湿度为必填项。"],
  optionalSettings:["Optional measurements","اندازه‌گیری‌های اختیاری","Optionale Messungen","Mediciones opcionales","Optionele metingen","可选测量"],
  outsideSettings:["Outdoor air and weather","هوای بیرون و شرایط محیطی","Außenluft und Wetter","Aire exterior y clima","Buitenlucht en weer","室外空气与天气"],
  rootSettings:["Root zone","محیط ریشه","Wurzelzone","Zona radicular","Wortelzone","根区"],
  lightSettings:["Light","نور","Licht","Luz","Licht","光照"],
  gasSettings:["Carbon dioxide (CO₂)","دی‌اکسید کربن (CO₂)","Kohlendioxid (CO₂)","Dióxido de carbono (CO₂)","Koolstofdioxide (CO₂)","二氧化碳 (CO₂)"],
  computedSettings:["Calculated automatically","محاسبات خودکار","Automatisch berechnet","Cálculo automático","Automatisch berekend","自动计算"],
  computedSample:["Example output — not recorded.","خروجی نمونه؛ ثبت نشده است.","Beispielausgabe – nicht gespeichert.","Ejemplo sin registrar.","Voorbeelduitvoer – niet opgeslagen.","示例输出，未保存。"],
  computedLive:["Calculated from the current measurements.","محاسبه‌شده از اندازه‌گیری‌های فعلی.","Aus aktuellen Messwerten berechnet.","Calculado con las mediciones actuales.","Berekend met de huidige metingen.","根据当前测量值计算。"],
  computedPending:["Enter the required measurements to calculate.","برای محاسبه، اندازه‌گیری‌های الزامی را وارد کنید.","Pflichtmesswerte eingeben.","Introduzca las mediciones obligatorias.","Voer de vereiste metingen in.","输入必填测量值以计算。"],
  insidePpfd:["Indoor PPFD","PPFD داخل","PPFD innen","PPFD interior","PPFD binnen","室内 PPFD"],
  outsidePpfd:["Outdoor PPFD","PPFD بیرون","PPFD außen","PPFD exterior","PPFD buiten","室外 PPFD"]
};
const settingsLocales=["en","fa","de","es","nl","zh"];
const q=id=>document.getElementById(id);
const locale=()=>document.documentElement.lang||"en";
const t=k=>settingsWords[k]?.[Math.max(0,settingsLocales.indexOf(locale()))]||words[k]?.[locale()==="fa"?1:0]||climateText(locale(),k);
const n=v=>Number.isFinite(v)?new Intl.NumberFormat("en",{maximumFractionDigits:2}).format(v):"—";
const color=k=>"var(--ag-climate-page-"+k+")",mapColor=i=>"var(--ag-climate-map-"+i+")";
const ns="http://www.w3.org/2000/svg";
function svg(name,attrs={},text){
  const el=document.createElementNS(ns,name);
  for(const [k,v] of Object.entries(attrs))el.setAttribute(k,String(v));
  if(text!==undefined)el.textContent=text;
  return el;
}
function icon(name){return '<svg class="cv-icon" aria-hidden="true"><use href="#'+name+'"/></svg>';}
function display(key,value){document.querySelectorAll('#climateModule [data-cl-value="'+key+'"]').forEach(el=>{el.textContent=typeof value==="string"?value:n(value);});}
function dot(c){return '<i class="cv-dot" style="--cv-dot:'+c+'"></i>';}
function txt(x,y,text,attrs={}){return svg("text",{x,y,"text-anchor":"middle",...attrs},text);}
const bands=[.4,.8,1.2,1.6,2];
function band(v){const i=bands.findIndex(b=>v<b);return i<0?5:i;}
function edges(values,min,max){return [min,...values.slice(1).map((v,i)=>(values[i]+v)/2),max];}
function renderMap(chart,reading){
  const host=q("cvMap"),x=76,y=10,w=509,h=286;
  const root=svg("svg",{viewBox:"0 0 606 350",direction:"ltr",role:"img","aria-label":t(chart?.metric==="air_vpd_kpa"?"airMap":"map"),"font-size":16});
  const rows=chart?.rows||[],rhs=chart?.rh_percent||[];
  const low=Math.min(10,...rows.map(row=>row.air_temp_c)),high=Math.max(40,...rows.map(row=>row.air_temp_c));
  const xx=r=>x+(100-r)*w/100,yy=temp=>y+(temp-low)*h/(high-low);
  const ts=edges(rows.map(row=>row.air_temp_c),low,high),hs=edges(rhs,0,100);
  const g=svg("g",{"shape-rendering":"crispEdges"});
  rows.forEach((row,i)=>row.cells.forEach((cell,j)=>{
    if(!Number.isFinite(cell.vpd_kpa))return;
    g.append(svg("rect",{x:xx(hs[j+1]),y:yy(ts[i]),width:xx(hs[j])-xx(hs[j+1])+.1,height:yy(ts[i+1])-yy(ts[i])+.1,fill:mapColor(band(cell.vpd_kpa))}));
  }));
  root.append(g);
  if(!rows.length)root.append(svg("rect",{x,y,width:w,height:h,fill:color("grid")}),txt(x+w/2,y+h/2,t("pending")));
  for(let temp=Math.ceil(low/5)*5;temp<=high;temp+=5)root.append(txt(64,yy(temp)+5,temp+"°",{"text-anchor":"end"}));
  for(let rh=100;rh>=0;rh-=20)root.append(txt(xx(rh),319,rh+"%"));
  const c=chart?.current||reading;
  if(rows.length&&Number.isFinite(c?.air_temp_c)&&Number.isFinite(c?.rh_percent)){
    const px=xx(c.rh_percent),py=yy(c.air_temp_c);
    root.append(svg("path",{d:"M"+px+" "+y+"V"+(y+h)+" M"+x+" "+py+"H"+(x+w),stroke:"var(--ag-climate-map-cross)","stroke-width":2,"stroke-dasharray":"7 5",fill:"none"}),svg("circle",{id:"cvMapPointer",cx:px,cy:py,r:10.2,fill:color("surface"),stroke:"var(--ag-climate-map-marker)","stroke-width":2.8}));
  }
  root.append(txt(332,345,t("humidity")),txt(12,153,t("airTemp"),{transform:"rotate(-90 12 153)"}));
  host.replaceChildren(root);
  const labels=["<0.4","0.4–0.8","0.8–1.2","1.2–1.6","1.6–2","≥2"];
  q("cvLegend").innerHTML=labels.map((_,i)=>'<span>'+dot(mapColor(i))+'<b></b></span>').join("");
  q("cvLegend").querySelectorAll("b").forEach((el,i)=>{el.textContent=labels[i];});
}
const specs=[
  {id:"temp",label:"temp",icon:"home-thermal",unit:"°C",min:12,max:32,step:4,a:"air_temp_c",b:"outside_temp_c"},
  {id:"rh",label:"rh",icon:"home-drop",unit:"%",min:0,max:100,step:20,a:"rh_percent",b:"outside_rh_percent"},
  {id:"light",label:"light",icon:"cl-sun",unit:"µmol/m²/s",min:0,max:1200,step:200,a:"ppfd_umol_m2_s",b:"climateOutsidePpfd",c:"sun"},
  {id:"co2",label:"co2",icon:"cl-cloud",unit:"ppm",min:300,max:1000,step:100,a:"co2_ppm",b:"outside_co2_ppm"},
];
function chart(spec,entries,current){
  const a=climateJournalPoints(entries,spec.a).sort((a,b)=>a.minute-b.minute),b=climateJournalPoints(entries,spec.b).sort((a,b)=>a.minute-b.minute);
  const reading=current?.reading||{},light=current?.light_snapshot;
  const va=spec.id==="light"?light?.inside?.ppfd_umol_m2_s??reading[spec.a]:reading[spec.a],vb=spec.id==="light"?light?.outside?.ppfd_umol_m2_s:reading[spec.b];
  const x=48,y=8,w=330,h=119,c=color(spec.c||"outside"),blue=color("inside"),values=[...a,...b].map(p=>p.value);
  const min=Math.min(spec.min,...values),max=Math.max(spec.max,...values),step=(max-min)/Math.ceil((max-min)/spec.step);
  const xx=m=>x+w*m/1440,yy=v=>y+(max-v)*h/(max-min);
  const el=document.createElement("article");
  el.className="cv-card cv-chart";el.dataset.chart=spec.id;
  el.innerHTML='<h2>'+icon(spec.icon)+'<span></span></h2><div class="cv-key"><span>'+dot(blue)+'<b class="cv-latin"></b><small></small></span><span>'+dot(c)+'<b class="cv-latin"></b><small></small></span></div>';
  el.querySelector("h2 span").textContent=t(spec.label);
  el.querySelectorAll(".cv-key b").forEach((node,i)=>{node.textContent=n(i?vb:va)+" "+spec.unit;});
  el.querySelectorAll(".cv-key small").forEach((node,i)=>{node.textContent=t(i?"outsideLabel":"inside");});
  const plot=svg("svg",{class:"cv-lineplot",viewBox:"0 0 394 158",direction:"ltr",role:"img","aria-label":t(spec.label),"font-size":14});
  const grid=svg("g",{stroke:color("grid"),"stroke-width":1});
  for(let v=min;v<=max+step/100;v+=step){const p=yy(v);grid.append(svg("line",{x1:x,x2:x+w,y1:p,y2:p}),txt(x-12,p+5,Math.round(v)+(spec.unit==="%"?"%":spec.unit==="°C"?"°":""),{"text-anchor":"end"}));}
  for(let hour=0;hour<=24;hour+=6){const p=xx(hour*60);grid.append(svg("line",{x1:p,x2:p,y1:y,y2:y+h}),txt(p,149,String(hour).padStart(2,"0")+":00"));}
  plot.append(grid,svg("path",{d:"M"+x+" "+y+"V"+(y+h)+"H"+(x+w),stroke:color("axis"),"stroke-width":1,fill:"none"}));
  for(const [series,stroke] of [[b,c],[a,blue]]){
    if(series.length>1)plot.append(svg("polyline",{points:series.map(p=>xx(p.minute)+","+yy(p.value)).join(" "),stroke,fill:"none","stroke-width":2.9,"stroke-linejoin":"round","stroke-linecap":"round"}));
    for(const p of series)plot.append(svg("circle",{cx:xx(p.minute),cy:yy(p.value),r:series.length===1?4.7:1.6,fill:stroke}));
  }
  el.append(plot);return el;
}
export function renderApprovedClimate({report,day,i18n,selected,draft,sample,dli}){
  const root=q("climateV4");if(!root)return;
  document.querySelectorAll("#climateModule [data-cv-text]").forEach(el=>{el.textContent=t(el.dataset.cvText);});
  const entries=Array.isArray(day?.entries)?day.entries:[];
  const editing=Number.isFinite(draft.air_temp_c)||Number.isFinite(draft.rh_percent);
  const isSample=!report&&!editing&&!entries.length&&!!sample;
  const current=report||(editing?{reading:draft}:entries.at(-1))||(isSample?sample.report:null);
  const reading=current?.reading||{},physics=current?.physics||{},snapshot=current?.light_snapshot;
  const chartData=current?.vpd_chart;
  root.querySelector("[data-cv-text=map]").textContent=t(chartData?.metric==="air_vpd_kpa"?"airMap":"map");
  for(const key of ["air_vpd_kpa","leaf_vpd_kpa","dewpoint_c"])display(key,physics[key]);
  for(const key of ["leaf_temp_c","rootzone_temp_c","rootzone_vwc_percent","outside_radiation_w_m2","wind_m_s"])display(key,reading[key]);
  display("inside_ppfd",snapshot?.inside?.ppfd_umol_m2_s ?? reading.ppfd_umol_m2_s);
  display("outside_ppfd",snapshot?.outside?.ppfd_umol_m2_s);
  const computedSource=q("climateComputedSource");
  if(computedSource) computedSource.textContent=t(isSample?"computedSample":current?.physics?"computedLive":"computedPending");
  const ratio=snapshot?.inside_outside_ppfd_ratio_percent;
  display("light_ratio",Number.isFinite(ratio)?ratio/100:null);
  display("dli_mol_m2_day",isSample?sample.dli:dli?.dli_mol_m2_day);
  display("zone_id",draft.zone_id);
  display("crop",selected?i18n.t("science.lightCrop_"+selected.crop):null);
  display("period",q("climateExpertPeriod")?.selectedOptions[0]?.textContent);
  const target=chartData?.target_kpa,range=selected?.profile?.[selected.period+"_air_temp_c"];
  display("target",Array.isArray(target)?target.map(n).join("–")+" kPa":range?n(range.min)+"–"+n(range.max)+" °C":null);
  const status=q("clSource"),value=physics[chartData?.metric];
  let state=physics.leaf_condensation_possible?"condensation":Array.isArray(target)&&Number.isFinite(value)?value<target[0]?"below_target":value>target[1]?"above_target":"within_target":"noTarget";
  if(isSample)state="sample";else if(!chartData)state="pending";
  status.dataset.state=state;status.textContent=t(state);
  root.dataset.sample=String(isSample);
  renderMap(chartData,reading);
  q("cvCharts").replaceChildren(...specs.map(spec=>chart(spec,isSample?sample.entries:entries,current)));
}
