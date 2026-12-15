import { climateText } from "./climate_v4_messages.js";
import { detailRoutes, measurementActions } from "./climate_routes.js";
export { detailRoutes } from "./climate_routes.js";
const q = id => document.getElementById(id);
import { renderApprovedClimate } from "./climate_approved_dashboard.js";
export const equipment = [["heating_on","heating"],["ventilation_on","vent"],["cooling_on","cooling"],["shading_on","shading"],["supplemental_light_on","supplemental"]];
const locale = () => document.documentElement.lang || "en";
const t = key => climateText(locale(),key);
export function renderClimateOverview(report, day, i18n, selected, draft = {}, sample = null, dli = null) {
  renderApprovedClimate({report, day, i18n, selected, draft, sample, dli});
}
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
    for (const label of parent.querySelectorAll(":scope > label")) {
      const key=label.querySelector("input,select")?.getAttribute("aria-label");
      label.hidden = single ? key !== action : action === "outside" ? readingExtras.has(key) : !reading && id === "climateExtraFields" && !readingExtras.has(key);
    }
    for (const heading of parent.querySelectorAll("[data-cs-group-heading]")) {
      heading.hidden = !Array.from(parent.querySelectorAll(":scope > label")).some(label => label.dataset.csGroup === heading.dataset.csGroupHeading && !label.hidden);
    }
    if (reading || single || (action === "outside" && id === "climateExtraFields")) parent.parentElement.hidden = !Array.from(parent.querySelectorAll(":scope > label")).some(label => !label.hidden);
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
  if (context || reading) visible.add("climateContextPanel");
  if (reading) {
    visible.add("climateTools");
    visible.add("climateComputed");
    visible.add("climateSettingsHint");
    visible.add("climateEquipmentPanel");
    visible.add("climateTargetsPanel");
  }
  if (reading || single) {
    visible.add("climateMeasurementPanel");
    visible.add("climateExtraPanel");
  }
  if (report) visible.add("climateOverviewMetrics");
  if (reading || report) visible.add("climateReportActions");
  if (["online","readings","calculate"].includes(action)) visible.add("climateModeNotice");
  if (reading || single || ["context","zone","targets","equipment","outside"].includes(action)) visible.add("climateApplyReading");
  for (const child of panel.children) {
    if (child.tagName !== "HEADER") child.hidden = !visible.has(child.id);
  }
  const titles = {context:"science.readingContext",zone:"science.zone",outside:"science.additionalClimate",calculate:"tissue.calculate"};
  q("climateTitle").textContent = reading ? i18n.t("config.settings") : titles[action] ? i18n.t(titles[action]) : t(action);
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
  q("climateModule").addEventListener("click",event=>{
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
