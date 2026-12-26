import { recordedLocalMinute } from "../civil_day.js";
import { getLocale as locale } from "../../i18n/runtime.js";
import { svgNode } from "../graphics.js";
import { numberFormatter } from "../formatting.js";
import { byId as q } from "../element_lookup.js";
// Owner-approved climate dashboard. All scientific VPD calculations are supplied by the existing engine.
import { dashboardText } from "./climate_v4_messages.js";
import { createElement } from "../dom.js";
import { climateJournalPoints, vpdContourBoundary, vpdContourRuns } from "./climate_visuals.js";

const t = key => dashboardText(locale(), key);
const n=v=>Number.isFinite(v)?numberFormatter(locale(),{maximumFractionDigits:2}).format(v):"—";
const tones={inside:"var(--ag-swatch-77cfe8)",outside:"var(--ag-swatch-c3adff)",sun:"var(--ag-swatch-ffda69)",grid:"var(--ag-swatch-293b46)",axis:"var(--ag-swatch-59737e)"};
const color=k=>"var(--ag-climate-page-"+k+(tones[k]?", "+tones[k]:"")+")",mapColor=i=>"var(--ag-climate-map-"+i+")";

function svg(name,attrs={},text){
  return svgNode(name, attrs, null, text);
}
function icon(name){return '<svg class="cv-icon" aria-hidden="true"><use href="#'+name+'"/></svg>';}
function display(key,value){document.querySelectorAll('#climateModule [data-cl-value="'+key+'"]').forEach(el=>{el.textContent=typeof value==="string"?value:n(value);});}
// SVG presentation attributes use the same palette without CSP-blocked inline CSS.
function dot(c){return '<svg class="cv-dot" viewBox="0 0 10 10" aria-hidden="true"><circle cx="5" cy="5" r="5" fill="'+c+'"/></svg>';}
function txt(x,y,text,attrs={}){return svg("text",{x,y,"text-anchor":"middle",...attrs},text);}
const bands=[.4,.8,1.2,1.6,2];
const bandLegend=()=>[...bands.map((upper,i)=>[n(i?bands[i-1]:0)+"–"+n(upper),mapColor(i)]),["≥"+n(bands.at(-1)),mapColor(bands.length)]];

const assessmentTone={within:"var(--ag-climate-state-good)",below:"var(--ag-climate-state-warning)",above:"var(--ag-climate-state-high)",condensation:"var(--ag-climate-state-high)"};
function assessment(node,state,value){const resolved=Number.isFinite(value)?state||"unclassified":"missing";node.dataset.climateState=resolved;node.title=t(resolved);return resolved;}
function contourPath(run, rhs, threshold, xx, yy, x, fill) {
  const points = run.flatMap((row,i) => {const px=xx(vpdContourBoundary(row,rhs,threshold)),py=yy(row.air_temp_c);return i===0?[[px,py]]:[[xx(vpdContourBoundary(run[i-1],rhs,threshold)),py],[px,py]];});
  return svg("path",{d:"M"+x+" "+points[0][1]+" L"+points.map(point=>point.join(" ")).join(" L")+" L"+x+" "+points.at(-1)[1]+" Z",fill});
}
function mapContours(rows,rhs,xx,yy,x,w) {
  const group=svg("g",{"data-vpd-contours":"engine-stepped"});
  // A crop target changes the assessment, not the absolute VPD scale.
  const levels=bands.map((threshold,i)=>[threshold,mapColor(i)]).reverse();
  for(const run of vpdContourRuns(rows,rhs)){
    const top=yy(run[0].air_temp_c),bottom=yy(run.at(-1).air_temp_c);
    group.append(svg("rect",{x,y:top,width:w,height:bottom-top,fill:mapColor(5)}));
    for(const [threshold,fill] of levels)group.append(contourPath(run,rhs,threshold,xx,yy,x,fill));
    if(run.some(row=>row.cells.at(-1).vpd_kpa<0))
      group.append(contourPath(run,rhs,0,xx,yy,x,"url(#cvCondensationPattern)"));
  }
  return group;
}
// Offline reference endpoints from climate_core.climate._svp, 10..40 °C.
// They describe a scale only and never enter reports or the journal.
const referenceAir={metric:"air_vpd_kpa",rh_percent:[0,100],
  rows:[1.2279626, 1.3127141, 1.4025639, 1.4977709, 1.5986049, 1.7053462, 1.8182867, 1.9377294, 2.0639892, 2.1973933, 2.3382813, 2.4870054, 2.6439312, 2.8094376, 2.9839175, 3.1677777, 3.3614398, 3.5653402, 3.7799304, 4.0056776, 4.2430651, 4.4925923, 4.7547754, 5.0301478, 5.3192602, 5.6226812, 5.9409977, 6.274815, 6.6247576, 6.9914693, 7.3756136].map((v,i)=>({
    air_temp_c:10+i,cells:[{vpd_kpa:v},{vpd_kpa:0}]
  }))};

function renderMap(chart,reading,i18n){
  if(!chart?.rows?.length)chart=referenceAir;
  const host=q("cvMap"),x=76,y=10,w=509,h=286;
  const root=svg("svg",{viewBox:"0 0 606 350",direction:"ltr",role:"img","aria-label":t(chart?.metric==="air_vpd_kpa"?"airMap":"map"),"font-size":"var(--ag-type-size-16px)"});
  const rows=chart?.rows||[],rhs=chart?.rh_percent||[];
  const low=Math.min(10,...rows.map(row=>row.air_temp_c)),high=Math.max(40,...rows.map(row=>row.air_temp_c));
  const xx=r=>x+(100-r)*w/100,yy=temp=>y+(temp-low)*h/(high-low);
  root.append(svg("rect",{x,y,width:w,height:h,fill:color("grid")}));
  const defs=svg("defs"),pattern=svg("pattern",{id:"cvCondensationPattern",width:10,height:10,patternUnits:"userSpaceOnUse",patternTransform:"rotate(45)"});
  pattern.append(svg("rect",{width:10,height:10,fill:color("axis")}),svg("path",{d:"M0 0V10",stroke:color("surface"),"stroke-width":4}));
  defs.append(pattern);root.append(defs,mapContours(rows,rhs,xx,yy,x,w));
  if(!rows.length)root.append(txt(x+w/2,y+h/2,t("pending")));
  for(let temp=Math.ceil(low/5)*5;temp<=high;temp+=5)root.append(txt(64,yy(temp)+5,n(temp)+"°",{"text-anchor":"end"}));
  for(let rh=100;rh>=0;rh-=20)root.append(txt(xx(rh),319,n(rh)+"%"));
  const c=chart?.current||reading;
  if(rows.length&&Number.isFinite(c?.air_temp_c)&&Number.isFinite(c?.rh_percent)){
    const px=xx(c.rh_percent),py=yy(c.air_temp_c);
    root.append(svg("path",{d:"M"+px+" "+y+"V"+(y+h)+" M"+x+" "+py+"H"+(x+w),stroke:"var(--ag-climate-map-cross)","stroke-width":2,"stroke-dasharray":"7 5",fill:"none"}),svg("circle",{id:"cvMapPointer",cx:px,cy:py,r:10.2,fill:color("surface"),stroke:"var(--ag-climate-map-marker)","stroke-width":2.8}));
  }
  root.append(txt(332,345,t("humidity")),txt(12,153,t("airTemp"),{transform:"rotate(-90 12 153)"}));
  const label=k=>i18n.t("climate.map."+k);
  const out=document.createElement("output");
  const marker=svg("path",{fill:color("surface"),stroke:"var(--ag-climate-map-marker)","stroke-width":3});
  root.append(marker);
  root.setAttribute("tabindex","0");
  root.setAttribute("aria-label",root.getAttribute("aria-label")+" · "+label("pick"));
  const offset=chart.leaf_air_offset_c;
  const note=Number.isFinite(offset)?(locale()==="fa"?"اختلاف دمای برگ و هوا: ":"Leaf–air temperature difference: ")+n(offset)+" °C":"";
  // Never insert another layout item into the plot: both the reference map
  // and a calculated leaf map occupy precisely the same SVG viewport.
  if(note){root.prepend(svg("title",{},note));root.setAttribute("aria-label",root.getAttribute("aria-label")+" · "+note);}
  host.replaceChildren(root,out);
  let temp=c?.air_temp_c??25,rh=c?.rh_percent??50;
  const clamp=(v,min,max)=>Math.min(max,Math.max(min,v));
  const values=(a,b,v)=>n(a)+"°C · "+n(b)+"% · "+n(v)+" kPa";
  function select(a,b){
    temp=clamp(Math.round(a*10)/10,low,high);
    rh=clamp(Math.round(b),0,100);
    const i=rows.findIndex(row=>row.air_temp_c>=temp);
    const upper=rows[i],lower=upper?.air_temp_c===temp?upper:rows[i-1];
    // VPD varies linearly with RH. Interpolate adjacent engine rows in temperature.
    const at=row=>{
      const first=row?.cells[0]?.vpd_kpa,last=row?.cells.at(-1)?.vpd_kpa;
      return Number.isFinite(first)&&Number.isFinite(last)?first+(last-first)*rh/100:NaN;
    };
    if(!lower||!upper){marker.removeAttribute("d");out.textContent=t("pending");return;}
    const f=lower===upper?0:(temp-lower.air_temp_c)/(upper.air_temp_c-lower.air_temp_c);
    const v=at(lower)+(at(upper)-at(lower))*f;
    if(!Number.isFinite(v)){marker.removeAttribute("d");out.textContent=t("pending");return;}
    marker.setAttribute("d","M"+xx(rh)+" "+yy(temp)+" m0 -12 l12 12 -12 12 -12 -12 Z");
    out.textContent=label("trial")+" ≈ "+values(temp,rh,v);
    if(Number.isFinite(c?.vpd_kpa)&&Number.isFinite(v))
      out.textContent+="  |  Δ "+values(temp-c.air_temp_c,rh-c.rh_percent,v-c.vpd_kpa);
  }
  function point(e){
    const matrix=root.getScreenCTM();
    if(!matrix)return;
    const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse());
    select(low+(p.y-y)*(high-low)/h,100-(p.x-x)*100/w);
  }
  root.onpointerdown=e=>{
    if(!e.isPrimary||e.button!==0)return;
    root.setPointerCapture(e.pointerId);point(e);
  };
  root.onpointermove=e=>{if(root.hasPointerCapture(e.pointerId))point(e);};
  root.onkeydown=e=>{
    const d={ArrowLeft:[0,1],ArrowRight:[0,-1],ArrowDown:[.5,0],ArrowUp:[-.5,0]}[e.key];
    if(e.key==="Escape"){marker.removeAttribute("d");out.textContent="";return;}
    if(d){e.preventDefault();select(temp+d[0],rh+d[1]);}
  };
  const legend=bandLegend();
  const hasCondensation=rows.some(row=>row.cells?.at(-1)?.vpd_kpa<0);
  if(hasCondensation)legend.unshift([t("condensation"),color("axis")]);
  q("cvLegend").dataset.scale="absolute";
  q("cvLegend").setAttribute("aria-label",t("map")+" · kPa");
  q("cvLegend").innerHTML=legend.map(([,tone],i)=>{
    const swatch=hasCondensation&&i===0?'<svg class="cv-dot" viewBox="0 0 10 10" aria-hidden="true"><circle cx="5" cy="5" r="5" fill="'+tone+'"/><path d="M2 6L6 2M4 8L8 4" stroke="'+color("surface")+'" stroke-width="1.4"/></svg>':dot(tone);
    return '<span>'+swatch+'<b dir="auto"></b></span>';
  }).join("");
  q("cvLegend").querySelectorAll("b").forEach((el,i)=>{el.textContent=legend[i][0];});
}
const specs=[
  {id:"temp",label:"temp",icon:"home-thermal",unit:"°C",min:12,max:32,step:4,a:"air_temp_c",b:"outside_temp_c"},
  {id:"rh",label:"rh",icon:"home-drop",unit:"%",min:0,max:100,step:20,a:"rh_percent",b:"outside_rh_percent"},
  {id:"light",label:"light",icon:"cl-sun",unit:"µmol/m²/s",min:0,max:1200,step:200,a:"ppfd_umol_m2_s",b:"climateOutsidePpfd",c:"sun"},
  {id:"co2",label:"co2",icon:"cl-cloud",unit:"ppm",min:300,max:1000,step:100,a:"co2_ppm",b:"outside_co2_ppm"},
];
function chartTime(timestamp){
  const minute=recordedLocalMinute(timestamp);
  if(minute===null)return null;
  return minute+(timestamp[16]===":"?Number(timestamp.slice(17,19)):0)/60;
}
function chartObservations(spec,entries,current){
  function series(key){
    const unique=new Map();
    for(const point of climateJournalPoints(entries,key,"reading",chartTime))unique.set(point.minute,point);
    return [...unique.values()].sort((first,last)=>first.minute-last.minute);
  }
  const a=series(spec.a),b=series(spec.b);
  const reading=current?.reading||{},light=current?.light_snapshot;
  const ppfd=spec.id==="light"&&spec.a==="ppfd_umol_m2_s";
  const va=ppfd?light?.inside?.ppfd_umol_m2_s??reading[spec.a]:reading[spec.a],vb=ppfd?light?.outside?.ppfd_umol_m2_s??reading.outside_ppfd_umol_m2_s:reading[spec.b];
  // Plot the current observation, even if it has not been recorded in the journal.
  const minute=chartTime(reading.timestamp);
  if(Number.isFinite(minute)){
    for(const [points,value] of [[a,va],[b,vb]]){
      if(!Number.isFinite(value))continue;
      const old=points.findIndex(point=>point.minute===minute);
      // Never replace a recorded sample with a draft using its old timestamp.
      if(old>=0&&!current?.stored)continue;
      if(old>=0)points.splice(old,1);
      if(!current?.stored&&points.length)continue;
      points.push({minute,value});points.sort((first,last)=>first.minute-last.minute);
    }
  }
  return {a,b,va:va??a.at(-1)?.value,vb:vb??b.at(-1)?.value,minute};
}
function renderTrend(el,spec,current,a,va,minute){
  const key=el.querySelector(".cv-key b");
  const state=assessment(key,current?.dashboard_status?.[spec.a],va);el.dataset.climateState=state;
  const trend=a.length>1&&Number.isFinite(minute)&&a.at(-1).minute===minute?(a.at(-1).value>a.at(-2).value?"rising":a.at(-1).value<a.at(-2).value?"falling":"steady"):"noTrend";
  el.dataset.trend=trend;key.title=t(state)+" · "+t(trend);
  if(trend!=="noTrend"){const arrow=createElement("span");arrow.className="cv-trend-mark";arrow.textContent=trend==="rising"?"↑":trend==="falling"?"↓":"→";arrow.setAttribute("aria-label",t(trend));key.after(arrow);}
  return state;
}
function chart(spec,{a,b,va,vb,minute},current){
  const x=55,y=12,w=323,h=115,c=color(spec.c||"outside"),blue=color("inside"),values=[...a,...b].map(p=>p.value);
  const min=Math.min(spec.min,...values),max=Math.max(spec.max,...values),step=(max-min)/Math.min(7,Math.ceil((max-min)/spec.step));
  // Every card shares the same civil-day axis, including its initial empty state.
  const interval=360,start=0;
  const clock=numberFormatter(locale(),{minimumIntegerDigits:2,useGrouping:false});
  const xx=m=>x+w*(m-start)/(4*interval),yy=v=>y+(max-v)*h/(max-min);
  const el=createElement("article");
  el.className="cv-card cv-chart";el.dataset.chart=spec.id;
  el.innerHTML='<h2>'+icon(spec.icon)+'<span></span></h2><div class="cv-key"><span>'+dot(blue)+'<b class="cv-latin"></b><small></small></span><span>'+dot(c)+'<b class="cv-latin"></b><small></small></span></div>';
  el.querySelector("h2 span").textContent=t(spec.label);
  el.querySelectorAll(".cv-key b").forEach((node,i)=>{node.textContent=n(i?vb:va)+" "+spec.unit;});
  el.dataset.insideSamples=String(a.length);el.dataset.outsideSamples=String(b.length);
  const state=renderTrend(el,spec,current,a,va,minute);
  el.querySelectorAll(".cv-key small").forEach((node,i)=>{node.textContent=t(i?"outsideLabel":"inside");});
  const plot=svg("svg",{class:"cv-lineplot",viewBox:"0 0 394 158",direction:"ltr",role:"img","aria-label":t(spec.label),"font-size":"var(--ag-type-size-14px)"});
  const grid=svg("g",{stroke:color("grid"),"stroke-width":1});
  for(let v=min;v<=max+step/100;v+=step){const p=yy(v);grid.append(svg("line",{x1:x,x2:x+w,y1:p,y2:p}),txt(x-12,p+5,n(Math.round(v))+(spec.unit==="%"?"%":spec.unit==="°C"?"°":""),{"text-anchor":"end",stroke:"none"}));}
  for(let index=0;index<=4;index++){
    const time=start+index*interval,p=xx(time);
    grid.append(svg("line",{x1:p,x2:p,y1:y,y2:y+h}),txt(p,149,clock.format(Math.floor(time/60))+":"+clock.format(time%60),{"text-anchor":index===4?"end":"middle",stroke:"none"}));
  }
  const coincident=a.length===b.length&&a.every((point,i)=>point.minute===b[i].minute&&point.value===b[i].value);
  plot.append(grid,svg("path",{d:"M"+x+" "+y+"V"+(y+h)+"H"+(x+w),stroke:color("axis"),"stroke-width":1,fill:"none"}));
  for(const [series,stroke] of [[b,c],[a,blue]]){
    if(series.length>1)plot.append(svg("polyline",{"data-series":series===a?"inside":"outside",points:series.map(p=>xx(p.minute)+","+yy(p.value)).join(" "),stroke,fill:"none","stroke-dasharray":coincident&&series===a?"8 8":"none","stroke-width":3.4,"stroke-linejoin":"round","stroke-linecap":"round"}));
    for(const p of series.slice(-1)){const latest=series===a&&p.minute===minute;plot.append(svg("circle",{"data-series":series===a?"inside":"outside",cx:xx(p.minute),cy:yy(p.value),r:latest?4.3:series.length===1?4.7:3.5,fill:latest?assessmentTone[state]||stroke:stroke}));}
  }
  el.append(plot);
  if(a.length<2||b.length<2){
    const hints={fa:"۲ ثبت برای هر خط",en:"2 readings per line",de:"2 Werte je Linie",es:"2 datos por línea",nl:"2 metingen per lijn",zh:"每条线需两次记录"};
    const missing=!a.length&&!b.length?"":(a.length<2&&b.length<2?"":t(a.length<2?"inside":"outsideLabel")+" · ");
    const hint=missing+(hints[locale()]||hints.en);
    el.title=hint;
    // Do not insert an HTML error or empty-state node over the fixed plot.
    // The sample count and accessible label remain available for each series.
    if(!a.length&&!b.length)plot.append(txt(x+w/2,y+h/2,hints[locale()]||hints.en,{"font-size":13,"fill":color("axis")}));
    plot.setAttribute("aria-label",t(spec.label)+" · "+hint);
  }
  return el;
}
function renderMetrics(root,current,reading,physics,snapshot,chartData,day,i18n,selected,draft){
  for(const key of ["air_vpd_kpa","leaf_vpd_kpa","dewpoint_c"])display(key,physics[key]);
  for(const key of ["leaf_temp_c","rootzone_temp_c","rootzone_vwc_percent","outside_radiation_w_m2","wind_m_s"])display(key,reading[key]);
  for(const key of ["leaf_vpd_kpa","air_vpd_kpa","dewpoint_c","leaf_temp_c","rootzone_temp_c","rootzone_vwc_percent","outside_radiation_w_m2","wind_m_s"]){const node=root.querySelector(`[data-cl-value="${key}"]`)?.closest(".cv-reading,.cv-metric");if(node)assessment(node,current?.dashboard_status?.[key],physics[key]??reading[key]);}
  const ratio=snapshot?.inside_outside_ppfd_ratio_percent;
  display("light_ratio",Number.isFinite(ratio)?ratio/100:null);
  display("dli_mol_m2_day",day?.day===reading.timestamp?.slice(0,10)?day?.dli_mol_m2_day??null:null);
  display("zone_id",draft.zone_id);
  display("crop",q("climateExpertCrop")?.value?q("climateExpertCrop").selectedOptions[0]?.textContent:null);
  display("period",q("climateExpertPeriod")?.selectedOptions[0]?.textContent);
  const target=chartData?.target_kpa,range=selected?.profile?.[selected.period+"_air_temp_c"];
  display("target",Array.isArray(target)?target.map(n).join("–")+" kPa":range?n(range.min)+"–"+n(range.max)+" °C":null);
}
export function renderApprovedClimate({report,day,overviewDay=day,i18n,selected,draft}){
  const root=q("climateV4");if(!root)return;
  document.querySelectorAll("#climateModule [data-cv-text]").forEach(el=>{el.textContent=t(el.dataset.cvText);});
  const entries=Array.isArray(overviewDay?.entries)?overviewDay.entries:[];

  const current=report;
  const reading=current?.reading||{},physics=current?.physics||{},snapshot=current?.light_snapshot;
  const chartData=current?.vpd_chart;
  root.querySelector("[data-cv-text=map]").textContent=t(chartData?.rows?.length&&chartData.metric==="leaf_vpd_kpa"?"map":"airMap");
  renderMetrics(root,current,reading,physics,snapshot,chartData,day,i18n,selected,draft);
  const status=q("clSource"),value=physics[chartData?.metric],target=chartData?.target_kpa;
  let state=physics.leaf_condensation_possible?"condensation":Array.isArray(target)&&Number.isFinite(value)?value<target[0]?"below_target":value>target[1]?"above_target":"within_target":"noTarget";
  if(!chartData)state="pending";
  status.dataset.state=state;status.textContent=t(state);

  renderMap(chartData,reading,i18n);
  const scope=reading.timestamp?reading:draft;
  const observations=dashboardSeries(entries,scope,current,draft);
  q("cvCharts").replaceChildren(...chartSpecs(entries,scope,current,draft).map(spec=>chart(spec,observations[spec.id],current)));
}

function scopedEntries(entries,scope){
  return entries.filter(entry=>entry.reading?.timestamp?.slice(0,10)===scope.timestamp?.slice(0,10)&&String(entry.reading?.zone_id??"").trim()===String(scope.zone_id??"").trim()&&String(entry.reading?.station_id??"").trim()===String(scope.station_id??"").trim());
}
function chartSpecs(entries,scope,current,draft={}){
  const ppfd=specs.find(spec=>spec.id==="light");
  const lux={...ppfd,unit:"lux",a:"illuminance_lux",b:"outside_illuminance_lux",max:60000,step:10000};
  const history=scopedEntries(entries,scope),l=chartObservations(lux,history,current),p=chartObservations(ppfd,history,current);
  const preferLux=draft.lightModes?.every(mode=>mode==="lux")??false;
  const useLux=preferLux&&((l.a.length+l.b.length)>0||!(p.a.length+p.b.length))||((l.a.length+l.b.length)>0&&!(p.a.length+p.b.length));
  return specs.map(spec=>spec.id==="light"&&useLux?lux:spec);
}
export function dashboardSeries(entries,scope,current,draft={}){
  const history=scopedEntries(entries,scope);
  return Object.fromEntries(chartSpecs(entries,scope,current,draft).map(spec=>[spec.id,chartObservations(spec,history,current)]));
}
