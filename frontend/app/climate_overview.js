import { climateText } from "./climate_v4_messages.js";
const q = id => document.getElementById(id);
const ns = "http://www.w3.org/2000/svg";
const series = [["air_temp_c","reading","var(--ag-amber)","°C","meanTemp"],["rh_percent","reading","var(--ag-blue)","%","meanRh"],["air_vpd_kpa","physics","var(--ag-green)","kPa","meanVpd"]];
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
    const label = svg("text",{x:24+297*hour/24,y:104,"text-anchor":"middle","font-size":8,fill:"var(--ag-muted)"});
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
function renderOverviewNotes(current, dewpointMargin, hasTarget) {
  const notes = [];
  if (!current) notes.push(t("noMeasurements"));
  else if (Number.isFinite(dewpointMargin)) notes.push(t(dewpointMargin > 0 ? "aboveDew" : "condensation"));
  if (!hasTarget) notes.push(t("noTarget"));
  notes.push(t("noLive"));
  q("clNotes").replaceChildren(...notes.map(note => {
    const item = document.createElement("li");
    item.textContent = note;
    return item;
  }));
}

function sourceLabel(current, report, editing) {
  if (!current) return t("noReading");
  if (!report && editing) return t("manual");
  return t(!report || report.stored ? "saved" : "manual") + " · " + (current.reading?.timestamp || "—");
}

function displayCurrentReading(reading,draft,report) {
  for (const key of ["zone_id","air_temp_c","rh_percent","co2_ppm","ppfd_umol_m2_s","leaf_temp_c"]) display(key, key === "zone_id" ? draft.zone_id ?? reading[key] : key === "ppfd_umol_m2_s" ? report?.light_snapshot?.inside?.ppfd_umol_m2_s ?? reading[key] : reading[key]);
}
export function renderClimateOverview(report, day, i18n, selected, draft = {}) {
  const root = q("climateV4");
  if (!root) return;
  root.querySelectorAll("[data-cl-text]").forEach(el=>{el.textContent=t(el.dataset.clText);});
  root.querySelector('[data-cl-action="vpd"]').setAttribute("aria-label",t("vpd"));
  const entries = Array.isArray(day?.entries) ? day.entries : [];
  const latestSaved = entries.at(-1);
  const editing = [...measurementActions].some(key => Number.isFinite(draft[key]));
  const current = report || (editing ? {reading:draft} : latestSaved);
  const reading = current?.reading || {}, physics = current?.physics || {};
  displayCurrentReading(reading,draft,report);
  display("crop",selected ? i18n.t("science.lightCrop_"+selected.crop) : null);
  display("period",q("climateExpertPeriod").selectedOptions[0]?.textContent);
  for (const key of ["air_vpd_kpa","leaf_vpd_kpa","dewpoint_c"]) display(key,physics[key]);
  const band = report?.vpd_chart?.target_kpa;
  const valid = Array.isArray(band) && band.length===2 && band.every(Number.isFinite) && band[1]>band[0];
  const tempRange=selected?.profile?.[selected.period+"_air_temp_c"];
  display("target",valid ? band.map(format).join("–")+" kPa" : tempRange ? format(tempRange.min)+"–"+format(tempRange.max)+" °C" : null);
  q("clSource").textContent = sourceLabel(current,report,editing);
  q("clTargetNote").textContent = t(valid?"documentedTarget":"noTarget");
  renderGauge(physics.air_vpd_kpa);
  renderOverviewNotes(current, physics.leaf_dewpoint_margin_c, valid);
  renderTrend(entries);
}
export const detailRoutes = {
  context: "climateContextPanel", zone: "climateContextPanel", crop: "climateChoiceBank", period: "climateChoiceBank",
  readings: "climateMeasurementPanel", calculate: "climateMeasurementPanel",
  reference: "climateV4References", targets: "climateTargetsPanel",
  planning: "climateLightPlanner", light: "climateLightPlanner",
  engineering: "climateEngineeringPlanner", ventilation: "climateVentPlanner",
  scenario: "climateDynamicPlanner", thermal: "climateThermalPlanner",
  history: "climateHistory", sensors: "climateSensorsPlanner", online: "climateCloudPlanner",
  report: "climateResult", vpd: "climateVpdGuide", equipment: "climateEquipmentPanel", outside: "climateExtraPanel",
};
const measurementActions = new Set(["air_temp_c", "rh_percent", "co2_ppm", "ppfd_umol_m2_s", "leaf_temp_c"]);
const readingExtras = new Set(["ppfd_umol_m2_s", "illuminance_lux", "co2_ppm", "indoor_light_spectrum"]);
let revealFrame;
export function revealClimateControl(action) {
  window.cancelAnimationFrame(revealFrame);
  revealFrame = window.requestAnimationFrame(() => {
    const panel = q("climateDetailPanel");
    if (panel.hidden || panel.dataset.navigationKey !== action) return;
    const target = measurementActions.has(action) ? panel.querySelector('input[aria-label="' + action + '"]') : q("climateTitle");
    if (!target || !target.getClientRects().length) return;
    target.tabIndex = target.matches("input") ? 0 : -1;
    target.focus({preventScroll:true});
  });
}
function updateClimateMeasurementVisibility(action, single, reading) {
  for (const id of ["climateFields","climateExtraFields"]) {
    const parent=q(id);
    for (const label of parent.children) {
      const key=label.querySelector("input,select")?.getAttribute("aria-label");
      label.hidden = single ? key !== action : action === "outside" ? readingExtras.has(key) : !reading && id === "climateExtraFields" && !readingExtras.has(key);
    }
    if (reading || single || (action === "outside" && id === "climateExtraFields")) parent.parentElement.hidden = !Array.from(parent.children).some(label => !label.hidden);
  }
}

export function selectClimateDetail(action, i18n, onChoice) {
  const panel = q("climateDetailPanel");
  panel.dataset.navigationKey = action;
  if (action === "overview") return;
  const bank = q("climateChoiceBank");
  bank.replaceChildren();
  const choice = action === "crop" || action === "period";
  const single = measurementActions.has(action);
  const reading = ["readings","calculate"].includes(action);
  const report = action === "report";
  const context = ["context","zone","history"].includes(action);
  const visible = new Set([detailRoutes[action], "climateStatus"]);
  if (context) visible.add("climateContextPanel");
  if (reading || single) {
    visible.add("climateMeasurementPanel");
    visible.add("climateExtraPanel");
  }
  if (report) visible.add("climateOverviewMetrics");
  if (reading || report) visible.add("climateReportActions");
  if (["online","readings","calculate"].includes(action)) visible.add("climateModeNotice");
  if (single || ["context","zone","targets","equipment","outside"].includes(action)) visible.add("climateApplyReading");
  for (const child of panel.children) {
    if (child.tagName !== "HEADER") child.hidden = !visible.has(child.id);
  }
  const titles = {context:"science.readingContext",zone:"science.zone",outside:"science.additionalClimate",calculate:"tissue.calculate"};
  q("climateTitle").textContent = titles[action] ? i18n.t(titles[action]) : t(action);
  for (const label of q("climateContextPanel").querySelectorAll(".climate-grid > label")) {
    const id = label.querySelector("input,select")?.id;
    label.hidden = ["climateExpertCrop","climateExpertPeriod"].includes(id)
      || (["zone","history"].includes(action) && id === "climateTimestamp");
  }
  updateClimateMeasurementVisibility(action, single, reading);
  for (const button of q("climateReportActions").querySelectorAll("button")) {
    button.hidden = report ? ["climateCalculate","climateReset"].includes(button.id) : ["climateExport","climateCopy","climatePrint","climatePdf","climateBundle"].includes(button.id);
  }
  if (choice) {
    const source=q(action === "crop" ? "climateExpertCrop" : "climateExpertPeriod");
    for (const option of source.options) {
      const button=document.createElement("button");
      button.type="button";
      button.className="cl-bank-choice";
      button.dataset.clBankValue=option.value;
      button.textContent=option.textContent;
      button.setAttribute("aria-pressed",String(option.selected));
      button.addEventListener("click",()=>{
        source.value=option.value;
        source.dispatchEvent(new Event("change",{bubbles:true}));
        onChoice();
      });
      bank.append(button);
    }
  }
}

export function bindClimateOverview({openDetail, refresh, setOffline}) {
  q("climateV4").addEventListener("click",event=>{
    const button=event.target.closest("[data-cl-action]");
    if (!button) return;
    const metric=button.querySelector("[data-cl-value]")?.dataset.clValue;
    const action=measurementActions.has(metric) ? metric
      : ({zone_id:"zone",crop:"crop",period:"period",dewpoint_c:"report"})[metric] || button.dataset.clAction;
    if (action==="overview") refresh();
    else if (action==="offline") setOffline();
    else if (Object.prototype.hasOwnProperty.call(detailRoutes,action) || measurementActions.has(action)) openDetail(action);
  });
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
