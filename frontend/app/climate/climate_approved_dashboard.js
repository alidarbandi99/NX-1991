// Owner-approved climate dashboard. All scientific VPD calculations are supplied by the existing engine.
import { climateText } from "./climate_v4_messages.js";
import { translate } from "../../i18n/runtime.js";
import { climateJournalPoints, vpdContourBoundary, vpdContourRuns } from "./climate_visuals.js";

export const climateDefaultReading = Object.freeze({
  zone_id:"DEMO",air_temp_c:25,rh_percent:62,leaf_temp_c:24.7,
  ppfd_umol_m2_s:420,illuminance_lux:22680,indoor_light_spectrum:"sunlight",
  outside_temp_c:18.7,outside_rh_percent:48,outside_illuminance_lux:51840,outside_ppfd_umol_m2_s:960,
  outdoor_light_spectrum:"sunlight",co2_ppm:720,outside_co2_ppm:420,
  rootzone_temp_c:22.6,rootzone_vwc_percent:29,outside_radiation_w_m2:780,wind_m_s:.8,
});
const q=id=>document.getElementById(id);
const locale=()=>document.documentElement.lang||"en";
const t = key => {
  const full = "climateUi.dashboard." + key;
  const value = translate(locale(), full, {}, { optional: true });
  return value === full ? climateText(locale(), key) : value;
};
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
// SVG presentation attributes use the same palette without CSP-blocked inline CSS.
function dot(c){return '<svg class="cv-dot" viewBox="0 0 10 10" aria-hidden="true"><circle cx="5" cy="5" r="5" fill="'+c+'"/></svg>';}
function txt(x,y,text,attrs={}){return svg("text",{x,y,"text-anchor":"middle",...attrs},text);}
const bands=[.4,.8,1.2,1.6,2];

const assessmentTone={within:"var(--ag-climate-state-good)",below:"var(--ag-climate-state-warning)",above:"var(--ag-climate-state-high)",condensation:"var(--ag-climate-state-high)"};
function assessment(node,state,value){const resolved=Number.isFinite(value)?state||"unclassified":"missing";node.dataset.climateState=resolved;node.title=t(resolved);return resolved;}
function contourPath(run, rhs, threshold, xx, yy, x, fill) {
  const points = run.map(row => [xx(vpdContourBoundary(row,rhs,threshold)),yy(row.air_temp_c)]);
  return svg("path",{d:"M"+x+" "+points[0][1]+" L"+points.map(point=>point.join(" ")).join(" L")+" L"+x+" "+points.at(-1)[1]+" Z",fill});
}
function mapContours(rows,rhs,target,xx,yy,x,w) {
  const group=svg("g",{"data-vpd-contours":"engine-interpolated"});
  const targeted=Array.isArray(target)&&target.length===2;
  const levels=targeted?[[target[1],mapColor(2)],[target[0],mapColor(0)],[0,color("condensation")]]:
    bands.map((threshold,i)=>[threshold,mapColor(i)]).reverse();
  for(const run of vpdContourRuns(rows,rhs)){
    const top=yy(run[0].air_temp_c),bottom=yy(run.at(-1).air_temp_c);
    group.append(svg("rect",{x,y:top,width:w,height:bottom-top,fill:mapColor(5)}));
    for(const [threshold,fill] of levels)group.append(contourPath(run,rhs,threshold,xx,yy,x,fill));
  }
  return group;
}
function renderMap(chart,reading){
  const host=q("cvMap"),x=76,y=10,w=509,h=286;
  const root=svg("svg",{viewBox:"0 0 606 350",direction:"ltr",role:"img","aria-label":t(chart?.metric==="air_vpd_kpa"?"airMap":"map"),"font-size":16});
  const rows=chart?.rows||[],rhs=chart?.rh_percent||[];
  const targeted=Array.isArray(chart?.target_kpa)&&chart.target_kpa.length===2;
  const low=Math.min(10,...rows.map(row=>row.air_temp_c)),high=Math.max(40,...rows.map(row=>row.air_temp_c));
  const xx=r=>x+(100-r)*w/100,yy=temp=>y+(temp-low)*h/(high-low);
  root.append(svg("rect",{x,y,width:w,height:h,fill:color("grid")}));
  root.append(mapContours(rows,rhs,chart?.target_kpa,xx,yy,x,w));
  if(!rows.length)root.append(txt(x+w/2,y+h/2,t("pending")));
  for(let temp=Math.ceil(low/5)*5;temp<=high;temp+=5)root.append(txt(64,yy(temp)+5,temp+"°",{"text-anchor":"end"}));
  for(let rh=100;rh>=0;rh-=20)root.append(txt(xx(rh),319,rh+"%"));
  const c=chart?.current||reading;
  if(rows.length&&Number.isFinite(c?.air_temp_c)&&Number.isFinite(c?.rh_percent)){
    const px=xx(c.rh_percent),py=yy(c.air_temp_c);
    root.append(svg("path",{d:"M"+px+" "+y+"V"+(y+h)+" M"+x+" "+py+"H"+(x+w),stroke:"var(--ag-climate-map-cross)","stroke-width":2,"stroke-dasharray":"7 5",fill:"none"}),svg("circle",{id:"cvMapPointer",cx:px,cy:py,r:10.2,fill:color("surface"),stroke:"var(--ag-climate-map-marker)","stroke-width":2.8}));
  }
  root.append(txt(332,345,t("humidity")),txt(12,153,t("airTemp"),{transform:"rotate(-90 12 153)"}));
  host.replaceChildren(root);
  const legend=targeted?[[t("below_target"),mapColor(0)],[t("within_target"),mapColor(2)],[t("above_target"),mapColor(5)],[t("condensation"),color("condensation")]]:[["<0.4",mapColor(0)],["0.4–0.8",mapColor(1)],["0.8–1.2",mapColor(2)],["1.2–1.6",mapColor(3)],["1.6–2",mapColor(4)],["≥2",mapColor(5)]];
  q("cvLegend").dataset.scale=targeted?"target":"absolute";
  q("cvLegend").innerHTML=legend.map(([,tone])=>'<span>'+dot(tone)+'<b></b></span>').join("");
  q("cvLegend").querySelectorAll("b").forEach((el,i)=>{el.textContent=legend[i][0];});
}
const specs=[
  {id:"temp",label:"temp",icon:"home-thermal",unit:"°C",min:12,max:32,step:4,a:"air_temp_c",b:"outside_temp_c"},
  {id:"rh",label:"rh",icon:"home-drop",unit:"%",min:0,max:100,step:20,a:"rh_percent",b:"outside_rh_percent"},
  {id:"light",label:"light",icon:"cl-sun",unit:"µmol/m²/s",min:0,max:1200,step:200,a:"ppfd_umol_m2_s",b:"climateOutsidePpfd",c:"sun"},
  {id:"co2",label:"co2",icon:"cl-cloud",unit:"ppm",min:300,max:1000,step:100,a:"co2_ppm",b:"outside_co2_ppm"},
];
function chartObservations(spec,entries,current){
  const a=climateJournalPoints(entries,spec.a).sort((a,b)=>a.minute-b.minute),b=climateJournalPoints(entries,spec.b).sort((a,b)=>a.minute-b.minute);
  const reading=current?.reading||{},light=current?.light_snapshot;
  const va=spec.id==="light"?light?.inside?.ppfd_umol_m2_s??reading[spec.a]:reading[spec.a],vb=spec.id==="light"?light?.outside?.ppfd_umol_m2_s:reading[spec.b];
  // Plot the current observation, even if it has not been recorded in the journal.
  const timestamp=reading.timestamp;
  const clock=typeof timestamp==="string"&&Number.isFinite(Date.parse(timestamp))?timestamp.slice(11,16).split(":").map(Number):[];
  const minute=clock.length===2?clock[0]*60+clock[1]:null;
  if(Number.isFinite(minute)){
    for(const [points,value] of [[a,va],[b,vb]]){
      if(!Number.isFinite(value))continue;
      const old=points.findIndex(point=>point.minute===minute);
      if(old>=0)points.splice(old,1);
      points.push({minute,value});points.sort((first,last)=>first.minute-last.minute);
    }
  }
  return {a,b,va,vb,minute};
}
function renderTrend(el,spec,current,a,va,minute){
  const key=el.querySelector(".cv-key b");
  const state=assessment(key,current?.dashboard_status?.[spec.a],va);el.dataset.climateState=state;
  const trend=a.length>1&&Number.isFinite(minute)&&a.at(-1).minute===minute?(a.at(-1).value>a.at(-2).value?"rising":a.at(-1).value<a.at(-2).value?"falling":"steady"):"noTrend";
  el.dataset.trend=trend;key.title=t(state)+" · "+t(trend);
  if(trend!=="noTrend"){const arrow=document.createElement("span");arrow.className="cv-trend-mark";arrow.textContent=trend==="rising"?"↑":trend==="falling"?"↓":"→";arrow.setAttribute("aria-label",t(trend));key.after(arrow);}
  return state;
}
function chart(spec,entries,current){
  const {a,b,va,vb,minute}=chartObservations(spec,entries,current);
  const x=48,y=8,w=330,h=119,c=color(spec.c||"outside"),blue=color("inside"),values=[...a,...b].map(p=>p.value);
  const min=Math.min(spec.min,...values),max=Math.max(spec.max,...values),step=(max-min)/Math.ceil((max-min)/spec.step);
  const xx=m=>x+w*m/1440,yy=v=>y+(max-v)*h/(max-min);
  const el=document.createElement("article");
  el.className="cv-card cv-chart";el.dataset.chart=spec.id;
  el.innerHTML='<h2>'+icon(spec.icon)+'<span></span></h2><div class="cv-key"><span>'+dot(blue)+'<b class="cv-latin"></b><small></small></span><span>'+dot(c)+'<b class="cv-latin"></b><small></small></span></div>';
  el.querySelector("h2 span").textContent=t(spec.label);
  el.querySelectorAll(".cv-key b").forEach((node,i)=>{node.textContent=n(i?vb:va)+" "+spec.unit;});
  const state=renderTrend(el,spec,current,a,va,minute);
  el.querySelectorAll(".cv-key small").forEach((node,i)=>{node.textContent=t(i?"outsideLabel":"inside");});
  const plot=svg("svg",{class:"cv-lineplot",viewBox:"0 0 394 158",direction:"ltr",role:"img","aria-label":t(spec.label),"font-size":14});
  const grid=svg("g",{stroke:color("grid"),"stroke-width":1});
  for(let v=min;v<=max+step/100;v+=step){const p=yy(v);grid.append(svg("line",{x1:x,x2:x+w,y1:p,y2:p}),txt(x-12,p+5,Math.round(v)+(spec.unit==="%"?"%":spec.unit==="°C"?"°":""),{"text-anchor":"end"}));}
  for(let hour=0;hour<=24;hour+=6){const p=xx(hour*60);grid.append(svg("line",{x1:p,x2:p,y1:y,y2:y+h}),txt(p,149,String(hour).padStart(2,"0")+":00"));}
  plot.append(grid,svg("path",{d:"M"+x+" "+y+"V"+(y+h)+"H"+(x+w),stroke:color("axis"),"stroke-width":1,fill:"none"}));
  for(const [series,stroke] of [[b,c],[a,blue]]){
    if(series.length>1)plot.append(svg("polyline",{points:series.map(p=>xx(p.minute)+","+yy(p.value)).join(" "),stroke,fill:"none","stroke-width":2.9,"stroke-linejoin":"round","stroke-linecap":"round"}));
    for(const p of series){const latest=series===a&&p.minute===minute;plot.append(svg("circle",{cx:xx(p.minute),cy:yy(p.value),r:latest?4.3:series.length===1?4.7:1.6,fill:latest?assessmentTone[state]||stroke:stroke}));}
  }
  el.append(plot);return el;
}
function renderMetrics(root,current,reading,physics,snapshot,chartData,day,i18n,selected,draft){
  for(const key of ["air_vpd_kpa","leaf_vpd_kpa","dewpoint_c"])display(key,physics[key]);
  for(const key of ["leaf_temp_c","rootzone_temp_c","rootzone_vwc_percent","outside_radiation_w_m2","wind_m_s"])display(key,reading[key]);
  for(const key of ["leaf_vpd_kpa","air_vpd_kpa","dewpoint_c","leaf_temp_c","rootzone_temp_c","rootzone_vwc_percent","outside_radiation_w_m2","wind_m_s"]){const node=root.querySelector(`[data-cl-value="${key}"]`)?.closest(".cv-reading,.cv-metric");if(node)assessment(node,current?.dashboard_status?.[key],physics[key]??reading[key]);}
  const ratio=snapshot?.inside_outside_ppfd_ratio_percent;
  display("light_ratio",Number.isFinite(ratio)?ratio/100:null);
  display("dli_mol_m2_day",day?.day===reading.timestamp?.slice(0,10)?day?.dli_mol_m2_day??null:null);
  display("zone_id",draft.zone_id);
  display("crop",selected?i18n.t("science.lightCrop_"+selected.crop):null);
  display("period",q("climateExpertPeriod")?.selectedOptions[0]?.textContent);
  const target=chartData?.target_kpa,range=selected?.profile?.[selected.period+"_air_temp_c"];
  display("target",Array.isArray(target)?target.map(n).join("–")+" kPa":range?n(range.min)+"–"+n(range.max)+" °C":null);
}
export function renderApprovedClimate({report,day,i18n,selected,draft}){
  const root=q("climateV4");if(!root)return;
  document.querySelectorAll("#climateModule [data-cv-text]").forEach(el=>{el.textContent=t(el.dataset.cvText);});
  const entries=Array.isArray(day?.entries)?day.entries:[];

  const current=report;
  const reading=current?.reading||{},physics=current?.physics||{},snapshot=current?.light_snapshot;
  const chartData=current?.vpd_chart;
  root.querySelector("[data-cv-text=map]").textContent=t(chartData?.metric==="air_vpd_kpa"?"airMap":"map");
  renderMetrics(root,current,reading,physics,snapshot,chartData,day,i18n,selected,draft);
  const status=q("clSource"),value=physics[chartData?.metric],target=chartData?.target_kpa;
  let state=physics.leaf_condensation_possible?"condensation":Array.isArray(target)&&Number.isFinite(value)?value<target[0]?"below_target":value>target[1]?"above_target":"within_target":"noTarget";
  if(!chartData)state="pending";
  status.dataset.state=state;status.textContent=t(state);

  renderMap(chartData,reading);
  const history=!report?[]:entries.filter(entry=>entry.reading?.timestamp?.slice(0,10)===reading.timestamp?.slice(0,10)&&entry.reading?.zone_id===reading.zone_id&&(entry.reading?.station_id||null)===(reading.station_id||null));
  q("cvCharts").replaceChildren(...specs.map(spec=>chart(spec,history,current)));
}
