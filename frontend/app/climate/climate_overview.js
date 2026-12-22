import { getLocale as locale } from "../../i18n/runtime.js";
import { numberFormatter } from "../formatting.js";
import { byId as q } from "../element_lookup.js";
import { climateText } from "./climate_v4_messages.js";
import { detailRoutes, measurementActions } from "./climate_routes.js";
import { createElement } from "../dom.js";
import { renderApprovedClimate } from "./climate_approved_dashboard.js";
const equipment = [["heating_on","heating"],["ventilation_on","vent"],["cooling_on","cooling"],["shading_on","shading"],["supplemental_light_on","supplemental"]];
const t = key => climateText(locale(),key);
const format = value => numberFormatter(locale(), {maximumFractionDigits:2}).format(value);
export function renderClimateOverview(report, day, i18n, selected, draft = {}, overviewDay = day) {
  renderApprovedClimate({report, day, overviewDay, i18n, selected, draft});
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
    for (const label of parent.querySelectorAll("label[data-cs-field]")) {
      const key=label.dataset.csField;
      label.hidden = single ? key !== action : action === "outside" ? readingExtras.has(key) : !reading && id === "climateExtraFields" && !readingExtras.has(key);
    }
    for (const group of parent.querySelectorAll("[data-cs-group]")) group.hidden = !Array.from(group.querySelectorAll("label[data-cs-field]")).some(label => !label.hidden);
    if (reading || single || (action === "outside" && id === "climateExtraFields")) parent.parentElement.hidden = !Array.from(parent.querySelectorAll("label[data-cs-field]")).some(label => !label.hidden);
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

    visible.add("climateEquipmentPanel");
    visible.add("climateTargetsPanel");

  }
  if (reading || single) {
    visible.add("climateMeasurementPanel");
    visible.add("climateExtraPanel");
  }
  if(action==="reports")visible.add("climateTools");
  if (report) visible.add("climateOverviewMetrics");
  if (report) visible.add("climateReportActions");
  if (action === "online") visible.delete("climateStatus");
  if (reading || single || ["context","zone","targets","equipment","outside"].includes(action)) visible.add("climateSettingsActions");
  for (const child of panel.children) {
    if (child.tagName !== "HEADER") child.hidden = !visible.has(child.id);
  }
  const titles = {online:"climate.ai.chat",context:"science.readingContext",zone:"science.zone",outside:"science.additionalClimate",calculate:"science.labCalculate"};
  q("climateTitle").textContent = reading ? t("settingsTitle") : action==="reports" ? t("report") : titles[action] ? i18n.t(titles[action]) : t(action);
  for (const label of q("climateContextPanel").querySelectorAll(".climate-grid > label")) {
    const id = label.querySelector("input,select")?.id;
    label.hidden = reading ? false : ["climateExpertCrop","climateExpertPeriod"].includes(id) || (["zone","history"].includes(action) && id === "climateTimestamp");
  }
  updateClimateMeasurementVisibility(action, single, reading);
  for (const button of q("climateReportActions").querySelectorAll("button")) {
    button.hidden = report ? ["climateCalculate","climateReset"].includes(button.id) : ["climateExport","climateCopy","climatePrint","climatePdf","climateBundle"].includes(button.id);
  }
  if (choice) {
    const source=q(action === "crop" ? "climateExpertCrop" : "climateExpertPeriod");
    for (const option of source.options) {
      const button=createElement("button");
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
  const heading=createElement("h3");
  heading.textContent=t("reference");
  root.append(heading);
  if (!bank) {root.append(t("referenceUnavailable"));return;}
  for (const [crop,profile] of Object.entries(bank.greenhouse_climate_profiles || {})) {
    const row=createElement("p");
    row.textContent=i18n.t("science.lightCrop_"+crop)+" · "+(profile.scope||"");
    for (const [key,range] of Object.entries(profile)) {
      if (Number.isFinite(range?.min) && Number.isFinite(range?.max)) row.append(createElement("br"),i18n.t("science."+key)+": "+format(range.min)+"–"+format(range.max));
    }
    if (profile.source?.startsWith("https://")) {
      const link=createElement("a");
      link.href=profile.source; link.textContent=profile.source; link.target="_blank"; link.rel="noopener noreferrer";
      row.append(createElement("br"),link);
    }
    root.append(row);
  }
}
export function mountEquipment(onChange) {
  const root=q("climateEquipmentFields");root.classList.add("cs-equipment-grid");
  const controls=equipment.map(([key,label])=>{
    const button=createElement("button"),caption=createElement("span"),status=createElement("small"),select=createElement("select");
    button.type="button";button.className="cs-equipment-toggle";select.id="climateEquipment-"+key;select.hidden=true;
    button.append(caption,status);root.append(button,select);
    button.onclick=()=>{select.value=select.value==="true"?"false":"true";select.dispatchEvent(new Event("change",{bubbles:true}));};
    select.addEventListener("change",()=>{sync();onChange();});
    return {key,label,caption,status,button,select};
  });
  function sync(){for(const {caption,status,button,select,label} of controls){caption.textContent=t(label);status.textContent=t(select.value==="true"?"on":select.value==="false"?"off":"unknown");button.dataset.state=select.value||"unknown";button.setAttribute("aria-pressed",select.value||"mixed");}}
  function localize(){for(const {select} of controls){const old=select.value;select.replaceChildren(...[["","unknown"],["true","on"],["false","off"]].map(([v,k])=>new window.Option(t(k),v)));select.value=old;}sync();}
  localize();
  return {localize,reset(){for(const {select} of controls)select.value="";sync();},payload(){return Object.fromEntries(controls.filter(({select})=>select.value!=="").map(({key,select})=>[key,select.value==="true"]));}};
}

