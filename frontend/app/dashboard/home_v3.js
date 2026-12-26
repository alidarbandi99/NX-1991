import { svgNode } from "../graphics.js";
import { byId as q } from "../element_lookup.js";
// Mobile presentation of the existing dashboard's measured evidence. No independent scientific engine or bank.
import { localDay } from "../civil_day.js";

const set=(id,value)=>{const node=q(id);node.removeAttribute("data-i18n");node.textContent=value;};
const from=(id,source)=>set(id,q(source).textContent);
const chartColors=["var(--ag-amber)","var(--ag-cyan)"];

export function mountHomeV3({i18n,formatted,getReading,getLabEvidence,getFieldLog,getTrend}) {
  const t=key=>i18n.t("home."+key);
  const format=(n,digits=2)=>formatted(n,digits);
  function renderTrend(){
    const root=q("homeV3TrendPoints");
    root.replaceChildren();
    let visible=false;
    for(const [index,key] of ["air_temp_c","rh_percent"].entries()){
      const points=(getTrend?.() || []).filter(row => Number.isFinite(row[key])).map(row => ({ minute: Number(row.timestamp.slice(11,13))*60+Number(row.timestamp.slice(14,16))+Number(row.timestamp.slice(17,19)||0)/60, value: row[key] })).filter(row=>Number.isFinite(row.minute)).sort((a,b)=>a.minute-b.minute);
      if(!points.length)continue;
      visible=true;
      const low=Math.min(...points.map(p=>p.value)),high=Math.max(...points.map(p=>p.value)),span=high-low;
      const xy=points.map(p=>[p.minute/1440*340,span?49-43*(p.value-low)/span:27,p.value]);
      if(xy.length>1){
        const line=svgNode("path");
        line.setAttribute("d",xy.map(([x,y],i)=>(i?"L":"M")+x+" "+y).join(" "));
        line.setAttribute("fill","none");line.setAttribute("stroke",chartColors[index]);line.setAttribute("stroke-width","1.8");
        line.setAttribute("vector-effect","non-scaling-stroke");root.append(line);
      }
      for(const [x,y,value] of xy){
        const dot=svgNode("circle"),title=svgNode("title");
        dot.setAttribute("cx",x);dot.setAttribute("cy",y);dot.setAttribute("r","1.7");dot.setAttribute("fill",chartColors[index]);
        title.textContent=format(value)+(index?" %":" °C");dot.append(title);root.append(dot);
      }
    }
    set("homeV3TrendState",visible?t("trendIndependentScale"):t("unavailable"));
  }
  function render(){
    const data=getReading(),r=data?.reading;
    const name=q("dashboardSiteName").textContent;
    set("homeV3Site",name==="—"?t("chooseField"):name);
    from("homeV3Growth","dashboardGrowthDay");
    const alert=q("dashboardAlertText").textContent;
    set("homeV3Alert",q("dashboardAlertCount").textContent==="—"?t("noEvidence"):alert);
    const stamp=q("dashboardClimateTime");
    set("homeV3ClimateTime",stamp.hidden?t("unavailable"):stamp.textContent);
    set("homeV3Air",format(r?.air_temp_c));set("homeV3Humidity",format(r?.rh_percent));set("homeV3Light",format(Number.isFinite(r?.illuminance_lux)?r.illuminance_lux:r?.ppfd_umol_m2_s));set("homeV3LightUnit",Number.isFinite(r?.illuminance_lux)||!Number.isFinite(r?.ppfd_umol_m2_s)?"lx":"µmol/m²/s");
    for(const suffix of ["Source","AirVpd","Dew","Outside","Leaf","Root","Carbon"])from("homeV3Public"+suffix,"dashboardPublic"+suffix);
    set("homeV3Vpd",format(data?.physics?.leaf_vpd_kpa));from("homeV3VpdStatus","dashboardVpdStatus");
    const src=q("dashboardVpdPointer"),ptr=q("homeV3VpdPointer"),x=Number(src.getAttribute("cx"));
    const valid=!src.hasAttribute("hidden")&&Number.isFinite(x);
    ptr.setAttribute("visibility",valid?"visible":"hidden");
    if(valid){const angle=Math.PI*(1-Math.max(0,Math.min(1,(x-4)/302)));ptr.setAttribute("cx",90+68*Math.cos(angle));ptr.setAttribute("cy",84-68*Math.sin(angle));}
    const map=q("homeV3MapShape"),shape=q("dashboardMapShape").querySelector("[data-field-box]");
    map.toggleAttribute("hidden",shape.hasAttribute("hidden"));
    const target=map.querySelector("[data-field-box]");
    for(const attribute of ["x","y","width","height"])if(shape.hasAttribute(attribute))target.setAttribute(attribute,shape.getAttribute(attribute));
    q("homeV3MapEmpty").hidden=!map.hasAttribute("hidden");
    from("homeV3Ndvi","dashboardNdvi");from("homeV3Area","dashboardArea");
    set("homeV3Irrigation",q("dashboardIrrigation").textContent.replace(/\s*m³$/,""));
    const log=getFieldLog(),today=localDay();
    const hasRecord=Array.isArray(log.irrigation)&&log.irrigation.some(entry=>Number.isFinite(Date.parse(entry?.timestamp))&&localDay(new Date(entry.timestamp))===today&&Number.isFinite(entry.volume_m3)&&entry.volume_m3>0);
    set("homeV3WaterState",hasRecord?t("recordedToday"):t("noRecord"));
    const line=q("dashboardIrrigationLine").getAttribute("d");
    if(line)q("homeV3IrrigationLine").setAttribute("d",line);else q("homeV3IrrigationLine").removeAttribute("d");
    q("homeV3IrrigationDots").replaceChildren(...[...q("dashboardIrrigationDots").children].map(dot=>{const node=dot.cloneNode(true);node.setAttribute("fill","var(--ag-blue)");return node;}));
    for(const suffix of ["Npk","NShare","PShare","KShare"])from("homeV3"+suffix,"dashboard"+suffix);
    q("homeV3Donut").replaceChildren(...[...q("dashboardDonut").children].map(dot=>dot.cloneNode(true)));
    const evidence=getLabEvidence();
    for(const [target,source,available] of [["homeV3Soil","dashboardSoilMetric",evidence.soil],["homeV3Tissue","dashboardTissueMetric",evidence.tissue]]){
      const value=available?q(source).textContent:"—";set(target,value);q(target).title=value;
    }
    renderTrend();
  }
  // Observe only the existing desktop presentation. No duplicated state, API writes or extra scientific calculations.
  const observer=new globalThis.MutationObserver(render);
  observer.observe(q("homeDashboard").querySelector(".home-v7-content"),{subtree:true,childList:true,characterData:true,attributes:true});
  render();
  return { render, onView() { render(); } };
}
