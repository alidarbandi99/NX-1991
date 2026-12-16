import { climateText } from "./climate_v4_messages.js";
const q = id => document.getElementById(id);
const ns = "http://www.w3.org/2000/svg";
const series = [["air_temp_c","reading","#de8d24","°C","meanTemp"],["rh_percent","reading","#208dbd","%","meanRh"],["air_vpd_kpa","physics","#278b50","kPa","meanVpd"]];
export const equipment = [["heating_on","heating"],["ventilation_on","vent"],["cooling_on","cooling"],["shading_on","shading"],["supplemental_light_on","supplemental"]];
const locale = () => document.documentElement.lang || "en";
const t = key => climateText(locale(),key);
const format = value => Number.isFinite(value) ? new Intl.NumberFormat(locale(), { maximumFractionDigits: 2 }).format(value) : typeof value === "string" && value.trim() ? value : "—";
function display(key, value) {
  q("climateV4").querySelectorAll('[data-cl-value="' + key + '"]').forEach(el => { el.textContent = format(value); });
}
function svg(tag, attrs) {
  const el = document.createElementNS(ns,tag);
  for (const [key,value] of Object.entries(attrs)) el.setAttribute(key,String(value));
  return el;
}
function observations(entries,key,part) {
  return entries.flatMap(row => {
    const stamp = row.reading?.timestamp, value = row[part]?.[key];
    if (!Number.isFinite(value) || typeof stamp !== "string" || !Number.isFinite(Date.parse(stamp))) return [];
    const [hour,minute] = stamp.slice(11,16).split(":").map(Number);
    return hour >= 0 && hour < 24 && minute >= 0 && minute < 60 ? [{minute:hour*60+minute,value}] : [];
  }).sort((a,b)=>a.minute-b.minute);
}
function renderTrend(entries) {
  const plot = q("clTrendData");
  plot.replaceChildren();
  const scales = [];
  for (const [key,part,color,unit,mean] of series) {
    const points = observations(entries,key,part);
    display(mean,points.length ? points.reduce((sum,p)=>sum+p.value,0)/points.length : null);
    if (!points.length) continue;
    const values = points.map(p=>p.value), low = Math.min(...values), high = Math.max(...values);
    const span = high-low;
    scales.push(t(key) + ": " + format(low) + "–" + format(high) + " " + unit);
    for (const point of points) {
      const dot = svg("circle",{cx:24+297*point.minute/1440,cy:span ? 94-84*(point.value-low)/span : 52,r:2.3,fill:color});
      const tip = svg("title",{});
      tip.textContent = format(point.value)+" "+unit;
      dot.append(tip);
      plot.append(dot);
    }
  }
  q("clTrendEmpty").setAttribute("visibility",scales.length ? "hidden" : "visible");
  if (scales.length) for (const hour of [0,6,12,18,24]) {
    const label = svg("text",{x:24+297*hour/24,y:104,"text-anchor":"middle","font-size":8,fill:"#526459"});
    label.textContent = String(hour).padStart(2,"0")+":00";
    plot.append(label);
  }
  q("clTrendScales").textContent = scales.length ? t("scale")+" · "+scales.join(" | ") : "";
  q("clTrend").setAttribute("aria-label",scales.length ? scales.join(" | ") : t("noMeasurements"));
  q("clSampleNote").textContent = entries.length ? format(entries.length)+" "+t("sampleMean") : t("noSaved");
}
function renderGauge(air) {
  const pointer = q("clGaugePointer");
  pointer.setAttribute("visibility",Number.isFinite(air)?"visible":"hidden");
  q("clGaugeRange").textContent = "";
  if (!Number.isFinite(air)) return;
  const low=Math.min(0,air), high=Math.max(3,air), angle=Math.PI*(1-(air-low)/(high-low));
  pointer.setAttribute("cx",String(80+64*Math.cos(angle)));
  pointer.setAttribute("cy",String(82-64*Math.sin(angle)));
  q("clGaugeRange").textContent = format(low)+"–"+format(high)+" kPa";
}
export function renderClimateOverview(report, day, i18n, selected) {
  const root = q("climateV4");
  if (!root) return;
  root.querySelectorAll("[data-cl-text]").forEach(el=>{el.textContent=t(el.dataset.clText);});
  root.querySelector('[data-cl-action="vpd"]').setAttribute("aria-label",t("vpd"));
  const reading = report?.reading || {}, physics = report?.physics || {};
  for (const key of ["zone_id","air_temp_c","rh_percent","co2_ppm","ppfd_umol_m2_s","leaf_temp_c"]) display(key,reading[key]);
  display("crop",selected ? i18n.t("science.lightCrop_"+selected.crop) : null);
  display("period",selected ? i18n.t(selected.period==="day"?"science.expertDay":"science.expertNight") : null);
  for (const key of ["air_vpd_kpa","leaf_vpd_kpa","dewpoint_c"]) display(key,physics[key]);
  const band = report?.vpd_chart?.target_kpa;
  const valid = Array.isArray(band) && band.length===2 && band.every(Number.isFinite) && band[1]>band[0];
  const tempRange=selected?.profile?.[selected.period+"_air_temp_c"];
  display("target",valid ? band.map(format).join("–")+" kPa" : tempRange ? format(tempRange.min)+"–"+format(tempRange.max)+" °C" : null);
  q("clSource").textContent = report ? t(report.stored?"saved":"manual")+" · "+(reading.timestamp||"—") : t("noReading");
  q("clTargetNote").textContent = t(valid?"documentedTarget":"noTarget");
  renderGauge(physics.air_vpd_kpa);
  const notes = [];
  if (!report) notes.push(t("noMeasurements"));
  else if (Number.isFinite(physics.leaf_dewpoint_margin_c)) notes.push(t(physics.leaf_dewpoint_margin_c>0?"aboveDew":"condensation"));
  if (!valid) notes.push(t("noTarget"));
  notes.push(t("noLive"));
  q("clNotes").replaceChildren(...notes.map(note=>{const li=document.createElement("li");li.textContent=note;return li;}));
  renderTrend(Array.isArray(day?.entries)?day.entries:[]);
}
export const detailRoutes = {readings:"climateFields",reference:"climateV4References",targets:"climatePresetPicker",planning:"climateLightPlanner",light:"climateLightPlanner",engineering:"climateEngineeringPlanner",ventilation:"climateVentPlanner",scenario:"climateDynamicPlanner",thermal:"climateThermalPlanner",history:"climateHistory",sensors:"climateSensorsPlanner",online:"climateCloudPlanner",report:"climateResult",vpd:"climateVpdGuide"};
export function revealClimateControl(action) {
  const target = q(detailRoutes[action]);
  if (!target) return;
  for (let node=target;node && node.id!=="climateDialog";node=node.parentElement) if (node.tagName==="DETAILS") node.open=true;
  target.tabIndex=-1;
  window.requestAnimationFrame(()=>{target.scrollIntoView({block:"start"});target.focus({preventScroll:true});});
}
export function bindClimateOverview({openDetail, refresh, setOffline}) {
  q("climateV4").addEventListener("click",event=>{
    const action=event.target.closest("[data-cl-action]")?.dataset.clAction;
    if (!action) return;
    if (action==="overview") refresh();
    else if (action==="offline") setOffline();
    else if (Object.prototype.hasOwnProperty.call(detailRoutes, action)) openDetail(action);
  });
  const nav=q("climateDetailLinks");
  function localize() {
    nav.replaceChildren(...["readings","targets","light","engineering","ventilation","scenario","thermal","sensors","history","reference","vpd","report"].map(action=>{
      const button=document.createElement("button");
      button.type="button";
      button.dataset.clDetail=action;
      button.textContent=t(action);
      return button;
    }));
  }
  nav.addEventListener("click",event=>{
    const action=event.target.closest("[data-cl-detail]")?.dataset.clDetail;
    if (action) openDetail(action);
  });
  localize();
  return localize;
}
export function renderReferences(bank, i18n) {
  const root=q("climateV4References");
  root.hidden=false;
  root.replaceChildren();
  const heading=document.createElement("h3");
  heading.textContent=t("reference");
  root.append(heading);
  if (!bank) {root.append(t("referenceUnavailable"));return;}
  for (const [crop,profile] of Object.entries(bank.greenhouse_climate_profiles || {})) {
    const row=document.createElement("p");
    row.textContent=i18n.t("science.lightCrop_"+crop)+" · "+(profile.scope||"");
    for (const [key,range] of Object.entries(profile)) {
      if (Number.isFinite(range?.min) && Number.isFinite(range?.max)) row.append(document.createElement("br"),i18n.t("science."+key)+": "+format(range.min)+"–"+format(range.max));
    }
    if (profile.source?.startsWith("https://")) {
      const link=document.createElement("a");
      link.href=profile.source; link.textContent=profile.source; link.target="_blank"; link.rel="noopener noreferrer";
      row.append(document.createElement("br"),link);
    }
    root.append(row);
  }
}
export function mountEquipment(onChange) {
  const root=q("climateEquipmentFields");
  const heading=document.createElement("p");
  root.append(heading);
  const controls=equipment.map(([key,label])=>{
    const wrapper=document.createElement("label"), caption=document.createElement("span"), select=document.createElement("select");
    select.id="climateEquipment-"+key;
    select.addEventListener("change",onChange);
    wrapper.append(caption,select); root.append(wrapper);
    return {key,label,caption,select};
  });
  function localize() {
    heading.textContent=t("equipment");
    for (const {label,caption,select} of controls) {
      const old=select.value;
      caption.textContent=t(label);
      select.replaceChildren(...[["","unknown"],["true","on"],["false","off"]].map(([v,k])=>new window.Option(t(k),v)));
      select.value=old;
    }
  }
  localize();
  return {localize, reset(){for(const {select} of controls) select.value="";}, payload(){return Object.fromEntries(controls.filter(({select})=>select.value!=="").map(({key,select})=>[key,select.value==="true"]));}};
}
