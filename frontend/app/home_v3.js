// Mobile presentation of the existing dashboard's measured evidence. No independent scientific engine or bank.
import { climateJournalPoints } from "./climate_visuals.js";
import { localDay } from "./dashboard_data.js";
const SVG="http://www.w3.org/2000/svg";
const q=id=>document.getElementById(id);
const set=(id,value)=>{const node=q(id);node.removeAttribute("data-i18n");node.textContent=value;};
const from=(id,source)=>set(id,q(source).textContent);
const chartColors=["var(--ag-amber)","var(--ag-cyan)"];
const segmentColors={"#45b83b":"var(--ag-green)","#f4c82c":"var(--ag-amber)","#f15a3f":"var(--ag-danger)"};

export function mountHomeV3({api,i18n,getReading,getLabEvidence,getFieldLog}) {
  const t=key=>i18n.t("home."+key);
  const format=(n,digits=2)=>Number.isFinite(n)?new Intl.NumberFormat(i18n.getLocale(),{maximumFractionDigits:digits}).format(n):"—";
  let journal=[],journalKey="",generation=0,failedImageUrl=null;
  function renderTrend(){
    const root=q("homeV3TrendPoints");
    root.replaceChildren();
    let visible=false;
    for(const [index,key] of ["air_temp_c","rh_percent"].entries()){
      const points=climateJournalPoints(journal,key).sort((a,b)=>a.minute-b.minute);
      if(!points.length)continue;
      visible=true;
      const low=Math.min(...points.map(p=>p.value)),high=Math.max(...points.map(p=>p.value)),span=high-low;
      const xy=points.map(p=>[p.minute/1440*340,span?49-43*(p.value-low)/span:27,p.value]);
      if(xy.length>1){
        const line=document.createElementNS(SVG,"path");
        line.setAttribute("d",xy.map(([x,y],i)=>(i?"L":"M")+x+" "+y).join(" "));
        line.setAttribute("fill","none");line.setAttribute("stroke",chartColors[index]);line.setAttribute("stroke-width","1.8");
        line.setAttribute("vector-effect","non-scaling-stroke");root.append(line);
      }
      for(const [x,y,value] of xy){
        const dot=document.createElementNS(SVG,"circle"),title=document.createElementNS(SVG,"title");
        dot.setAttribute("cx",x);dot.setAttribute("cy",y);dot.setAttribute("r","1.7");dot.setAttribute("fill",chartColors[index]);
        title.textContent=format(value)+(index?" %":" °C");dot.append(title);root.append(dot);
      }
    }
    set("homeV3TrendState",visible?t("trendIndependentScale"):t("unavailable"));
  }
  async function loadJournal(force=false){
    const r=getReading()?.reading, day=localDay(),zone=r?.zone_id,station=r?.station_id;
    const key=zone?JSON.stringify([day,zone,station||""]):"";
    if(key===journalKey&&!force)return;
    journalKey=key;const rev=++generation;journal=[];renderTrend();
    if(!key||!api)return;
    try{
      const query=new globalThis.URLSearchParams({day,zone,station:station||""});
      const data=await api.getJson("/climate/journal?"+query,t("unavailable"));
      if(rev!==generation)return;
      journal=Array.isArray(data?.entries)?data.entries:[];renderTrend();
    }catch{if(rev===generation){journal=[];renderTrend();}}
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
    set("homeV3Air",format(r?.air_temp_c));set("homeV3Humidity",format(r?.rh_percent));set("homeV3Light",format(r?.ppfd_umol_m2_s));
    set("homeV3Vpd",format(data?.physics?.leaf_vpd_kpa));from("homeV3VpdStatus","dashboardVpdStatus");
    const src=q("dashboardVpdPointer"),ptr=q("homeV3VpdPointer"),x=Number(src.getAttribute("cx"));
    const valid=!src.hasAttribute("hidden")&&Number.isFinite(x);
    ptr.setAttribute("visibility",valid?"visible":"hidden");
    if(valid){const angle=Math.PI*(1-Math.max(0,Math.min(1,(x-4)/302)));ptr.setAttribute("cx",90+68*Math.cos(angle));ptr.setAttribute("cy",84-68*Math.sin(angle));}
    const map=q("homeV3MapImage"),url=q("dashboardMapImage").getAttribute("src");
    if(url&&url!==failedImageUrl){if(map.getAttribute("src")!==url)map.src=url;map.hidden=false;}else{map.removeAttribute("src");map.hidden=true;}
    q("homeV3MapEmpty").hidden=!map.hidden;
    from("homeV3Ndvi","dashboardNdvi");from("homeV3Area","dashboardArea");
    set("homeV3Irrigation",q("dashboardIrrigation").textContent.replace(/\s*m³$/,""));
    const log=getFieldLog(),today=localDay();
    const hasRecord=Array.isArray(log.irrigation)&&log.irrigation.some(entry=>Number.isFinite(Date.parse(entry?.timestamp))&&localDay(new Date(entry.timestamp))===today&&Number.isFinite(entry.volume_m3)&&entry.volume_m3>0);
    set("homeV3WaterState",hasRecord?t("recordedToday"):t("noRecord"));
    const line=q("dashboardIrrigationLine").getAttribute("d");
    if(line)q("homeV3IrrigationLine").setAttribute("d",line);else q("homeV3IrrigationLine").removeAttribute("d");
    q("homeV3IrrigationDots").replaceChildren(...[...q("dashboardIrrigationDots").children].map(dot=>{const node=dot.cloneNode(true);node.setAttribute("fill","var(--ag-blue)");return node;}));
    for(const suffix of ["Npk","NShare","PShare","KShare"])from("homeV3"+suffix,"dashboard"+suffix);
    q("homeV3Donut").replaceChildren(...[...q("dashboardDonut").children].map(dot=>{const node=dot.cloneNode(true);const color=segmentColors[node.getAttribute("stroke")];if(color)node.setAttribute("stroke",color);return node;}));
    const evidence=getLabEvidence();
    for(const [target,source,available] of [["homeV3WaterLab","dashboardWaterLabMetric",evidence.water],["homeV3Soil","dashboardSoilMetric",evidence.soil],["homeV3Tissue","dashboardTissueMetric",evidence.tissue]]){
      const value=available?q(source).textContent:"—";set(target,value);q(target).title=value;
    }
    renderTrend();
  }
  q("homeV3MapImage").addEventListener("error",()=>{failedImageUrl=q("homeV3MapImage").getAttribute("src");q("homeV3MapImage").hidden=true;q("homeV3MapEmpty").hidden=false;});
  // Observe only the existing desktop presentation. No duplicated state, API writes or extra scientific calculations.
  const observer=new globalThis.MutationObserver(render);
  observer.observe(q("homeDashboard").querySelector(".home-v7-content"),{subtree:true,childList:true,characterData:true,attributes:true});
  render();void loadJournal();
  return {render,onReading(){render();void loadJournal(true);},onView(){failedImageUrl=null;render();void loadJournal();}};
}
