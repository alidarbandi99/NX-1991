import { createElement as el } from "../dom.js";
import { pairedValueBars, reportVisuals } from "../report_visuals.js";
import { copyText } from "../notifications.js";
import { printFarmerReport } from "../farmer_report.js";
import { parseAssayInput } from "../formatting.js";
import { climateDetailText } from "./climate_v4_messages.js";
import { manualEngineeringValues, manualReadingContext, climateImportLabel, sharedEngineeringFields } from "./climate_shared_context.js";

const common = [
  ["volume_m3"],
  ["indoor_temp_c"],
  ["indoor_rh_percent"],
];
const outside = [
  ["outdoor_temp_c"],
  ["outdoor_rh_percent"],
];
const engineering = [
  ...common, ...outside,
  ["floor_area_m2"],
  ["pressure_kpa"],
  ["target_temp_c"],
  ["target_rh_percent"],
  ["envelope_ua_w_k"],
  ["net_sensible_gain_kw"],
  ["background_airflow_m3_h"],
  ["moisture_generation_kg_h"],
  ["dehumidifier_kg_h"],
  ["leaf_temp_c","optional"],
  ["calibrated_vent_airflow_full_m3_h","optional"],
  ["vent_calibration_reference","optional-text"],
  ["max_allowed_open_percent","optional"],
  ["fan_capacity_m3_h","optional"],
  ["pad_efficiency_percent","optional"],
  ["outdoor_wetbulb_c","optional"],
  ["heating_efficiency_percent","optional"],
  ["fuel_lhv_kwh_per_unit","optional"],
  ["fuel_price_per_unit","optional"],
  ["operating_hours","optional"],
  ["target_co2_ppm","optional"],
  ["outdoor_co2_ppm","optional"],
  ["net_crop_co2_uptake_kg_h","optional"],
];
const vent = [
  common[0], common[1], outside[0],
  ["wind_m_s"],
  ["lower_minus_upper_wind_cp"],
  ["vertical_separation_m"],
  ["desired_airflow_m3_h"],
  ["coefficients_reference","text"],
];
const opening = [
  ["length_m"], ["width_m"], ["count"],
  ["discharge_coefficient"],
  ["max_open_percent"],
  ["geometry","geometry"],
  ["max_angle_deg","optional"],
];
const dynamic = [
  ...common, ["thermal_capacity_kwh_k"],
  ["envelope_ua_kw_k"],
  ["pressure_kpa"],
  ["leaf_air_offset_c","optional"],
  ["calibration_reference","text"],
];
const forcing = [
  ["duration_minutes"],
  ["outside_temp_c"],
  ["outside_rh_percent"],
  ["airflow_m3_h"],
  ["net_sensible_gain_kw"],
  ["net_water_vapor_kg_h"],
];



function formFields(spec, label, changed) {
  const grid = el("div");
  grid.className = "climate-grid";
  const optional = el("div");
  optional.className = "climate-grid";
  const controls = spec.map(([key,type]) => {
    const wrapper = el("label"), title = el("span",undefined, label(key));
    const input = el(type === "geometry" ? "select" : "input");
    input.dataset.climateField = key;
    if (type === "geometry") {
      for (const value of ["rollup","hinged"]) {
        const option = el("option",undefined, label(value));
        option.value = value;
        input.append(option);
      }
    } else {
      input.inputMode = type?.includes("text") ? "text" : "decimal";
      input.required = !type?.startsWith("optional");
    }
    input.addEventListener("input",changed);
    input.addEventListener("change",changed);
    wrapper.append(title,input);
    (type?.startsWith("optional") ? optional : grid).append(wrapper);
    return {key,type,input,title};
  });
  const geometry=controls.find(item=>item.key==="geometry");
  const angle=controls.find(item=>item.key==="max_angle_deg");
  if(geometry && angle){
    const refreshAngle=()=>{
      const hinged=geometry.input.value==="hinged";
      angle.input.closest("label").hidden=!hinged;
      angle.input.required=hinged;
      angle.input.disabled=!hinged;
    };
    geometry.input.addEventListener("change",refreshAngle);
    optional.addEventListener("climate-group-ready",refreshAngle);
  }
  return {grid,optional,controls};
}

function valueOf({input,type}) {
  if (input.disabled) return undefined;
  if (type === "geometry") return input.value;
  if (type?.includes("text")) return input.value.trim() || undefined;
  const n = parseAssayInput(input.value);
  if (n === null) return undefined;
  if (!Number.isFinite(n)) throw new Error(input.dataset.climateField);
  return n;
}

const thermal = [
  common[1], outside[0],
  ["open_ua_w_k"],
  ["closed_ua_w_k"],
  ["other_heat_loss_kw"],
  ["heating_capacity_kw"],
  ["operating_hours"],
  ["heating_efficiency_percent"],
  ["energy_price_per_kwh","optional"],
  ["measured_reference","text"],
];

const resultNames = [
  "open_heating_kw",
  "closed_heating_kw",
  "saved_heating_kw",
  "saved_heating_percent",
  "saved_delivered_kwh",
  "saved_input_kwh",
  "saved_cost",
  "open_capacity_deficit_kw",
  "closed_capacity_deficit_kw",
  "airflow_m3_h",
  "ach",
  "travel_percent",
  "angle_deg",
  "projected_area_m2",
  "maximum_airflow_m3_h",
  "required_airflow_m3_h",
  "unmet_airflow_m3_h",
  "base_sensible_heating_kw",
  "base_sensible_cooling_kw",
  "base_heating_kcal_h",
  "base_heating_kwh",
  "additional_dehumidification_kg_h",
  "humidification_at_base_airflow_kg_h",
  "extra_drying_airflow_m3_h",
  "extra_drying_vent_sensible_load_kw",
  "pad_supply_temperature_c",
  "pad_air_sensible_temperature_reduction_kw",
  "fuel_units_per_hour",
  "fuel_cost_for_hours",
  "co2_balance_supply_kg_h",
  "vent_linear_capacity_fraction_percent",
  "background_ach",
  "background_net_moisture_removal_kg_h",
  "extra_drying_ach",
  "conduction_heat_loss_kw",
  "background_vent_sensible_heat_loss_kw",
  "co2_background_exchange_kg_h",
];

function values(group) {
  return Object.fromEntries(group.controls.map(item => [item.key,valueOf(item)]));
}

function createPanel({root,api,i18n,exportReport,spec,endpoint,mode,getReading}) {
  const t = key => i18n.t("science."+key);
  const label = key => t("engField_"+key);
  const status=el("p"), output=el("div");
  status.setAttribute("role","status");
  let report=null, revision=0, importedContext=null, reportInputs=null;
  const groups=[], steps=[], texts=[], captions=[];
  output.className="cl-tool-results";
  const detailText=key=>climateDetailText(i18n.getLocale(),key);
  function appendGroup(parent,g) {
    parent.append(g.grid);
    if (!g.optional.children.length) return;
    const details=el("section"), summary=el("h3",undefined, detailText("advanced"));
    details.className="cl-advanced";
    captions.push([summary,"advanced"]);
    details.append(summary,g.optional);
    parent.append(details);
    g.optional.dispatchEvent(new Event("climate-group-ready"));
  }
  function button(key, action) {
    const b=el("button",undefined, t(key));
    b.type="button";
    b.dataset.clControl=({engCalculate:"calculate",engAdd:"add",engRemove:"remove",engCopy:"copy",climatePrint:"print",export:"export"})[key] || key;
    b.addEventListener("click",action);
    texts.push([b,key]);
    return b;
  }
  function invalidate() {
    revision++;
    report=null;
    reportInputs=null;
    output.replaceChildren();
    status.textContent="";
    copy.disabled=download.disabled=print.disabled=true;
  }
  function group(fields) {
    const g=formFields(fields,label,invalidate);
    groups.push(g);
    return g;
  }
  const main=group(spec);
  const requiredHeading=el("h3",undefined, detailText("required"));
  captions.push([requiredHeading,"required"]);
  const sourceNotice=el("p");
  sourceNotice.setAttribute("role","status");
  function syncReading(reading) {
    const mapped=manualEngineeringValues(reading);
    for (const {key,input} of main.controls) {
      if (!sharedEngineeringFields.has(key)) continue;
      input.readOnly=true;
      input.value=Object.prototype.hasOwnProperty.call(mapped,key)?String(mapped[key]):"";
    }
    importedContext=manualReadingContext(reading);
    sourceNotice.textContent=importedContext?climateImportLabel(i18n,importedContext):t("cloudNeedReading");
    invalidate();
  }
  root.append(sourceNotice,requiredHeading);
  appendGroup(root,main);
  let lower, upper;
  if (mode==="vent") {
    lower=group(opening);
    upper=group(opening);
    for (const [g,key] of [[lower,"engLower"],[upper,"engUpper"]]) {
      const h=el("h3",undefined, t(key));
      texts.push([h,key]);
      root.append(h);
      appendGroup(root,g);
    }
  }
  const stepRoot=el("div");
  function addStep() {
    const g=group(forcing), wrap=el("div");
    steps.push(g);
    wrap.className="cl-interval";
    const heading=el("h3",undefined, detailText("scenarioStep"));
    captions.push([heading,"scenarioStep"]);
    wrap.append(heading);
    appendGroup(wrap,g);
    wrap.append(button("engRemove",()=>{
      steps.splice(steps.indexOf(g),1);
      groups.splice(groups.indexOf(g),1);
      wrap.remove();
      invalidate();
    }));
    stepRoot.append(wrap);
    invalidate();
  }
  function payload() {
    const data=values(main);
    if (mode==="vent") {
      data.lower_opening=values(lower);
      data.upper_opening=values(upper);
    }
    if (mode==="dynamic") {
      data.steps=steps.map(values);
    }
    return data;
  }
  function renderNumbers(data,parent) {
    const nf=new Intl.NumberFormat(i18n.getLocale(),{maximumFractionDigits:3});
    for (const key of resultNames) {
      if (Number.isFinite(data[key])) parent.append(el("p",undefined, label(key)+": "+nf.format(data[key])));
    }
  }
  function render() {
    output.replaceChildren();
    if (!report) return;
    if (importedContext) output.append(el("p",undefined, climateImportLabel(i18n,importedContext)));
    renderNumbers(report,output);
    const fmt = value => new Intl.NumberFormat(i18n.getLocale(),{maximumFractionDigits:3}).format(value);
    const names = keys => keys.map(label);
    const groupPlot = (title,keys,unit) => pairedValueBars(title,[{name:title,values:keys.map(key=>report[key])}],names(keys),fmt,unit);
    reportVisuals(output,[
      mode==="thermal" ? groupPlot(t("thermalTitle"),["open_heating_kw","closed_heating_kw"],"kW") : null,
      mode==="engineering" ? groupPlot(t("engTitle"),["base_sensible_heating_kw","base_sensible_cooling_kw"],"kW") : null,
      mode==="vent" ? groupPlot(t("ventTitle"),["required_airflow_m3_h","maximum_airflow_m3_h"],"m³/h") : null
    ]);
    if (mode==="vent") {
      for (const [key,title] of [["lower_opening","engLower"],["upper_opening","engUpper"]]) {
        output.append(el("h3",undefined, t(title)));
        renderNumbers(report[key],output);
      }
    }
    if (mode==="dynamic") {
      const nf=new Intl.NumberFormat(i18n.getLocale(),{maximumFractionDigits:3});
      for (const row of report.series) {
        output.append(el("p",undefined, row.minute+" min | "+nf.format(row.air_temp_c)+" °C | "+
          nf.format(row.rh_percent)+" % | "+nf.format(row.air_vpd_kpa)+" kPa"+
          (row.leaf_vpd_kpa===null?"":" | "+nf.format(row.leaf_vpd_kpa)+" kPa")));
      }
      if (report.termination) output.append(el("p",undefined, t("eng_"+report.termination.reason)+" · "+report.termination.minute+" min"));
    }
    if (mode==="vent") output.append(el("p",undefined, t(report.feasible ? "ventFeasible" : "ventInfeasible")));
    if (mode==="engineering" && report.extra_drying_airflow_m3_h === null) output.append(el("p",undefined, t("ventDryingUnavailable")));
    if (mode==="engineering" && report.within_declared_opening_limit === false) output.append(el("p",undefined, t("ventInfeasible")));
    if (mode==="thermal") output.append(el("p",undefined, t("thermal_"+report.capacity_status)));
    output.append(el("p",undefined, t("engNoControl")));
  }
  async function calculate() {
    invalidate();
    const ticket=revision;
    try {
      if (!getReading()) {status.textContent=t("cloudNeedReading");return;}
      const missing=groups.flatMap(g=>g.controls).find(({input})=>!input.disabled && input.required && !input.value.trim());
      if(missing){missing.input.reportValidity();missing.input.focus();status.textContent=detailText("missing")+" · "+missing.title.textContent;return;}
      const submitted=payload();
      const result=await api.postJson(endpoint,submitted,t("invalid"));
      if (ticket!==revision) return;
      report=result;
      reportInputs=submitted;
      render();
      status.textContent=t("done");
      copy.disabled=download.disabled=print.disabled=false;
    } catch (error) {
      if (ticket===revision) status.textContent=t("invalid")+": "+error.message;
    }
  }
  const copy=button("engCopy",async()=>{
    if (!report) return;
    try {
      await copyText("Agrinest NutriLab\n"+output.innerText, i18n.t("errors.copyFailed"));
    } catch (error) {status.textContent=error.message;}
  });
  const print=button("climatePrint",()=>{if(report) printFarmerReport(output,i18n);});
  const getReport=()=>report ? {...report,inputs:reportInputs,imported_reading_context:importedContext} : null;
  const download=button("export",()=>{if(report) exportReport(getReport(),"agrinest-nutrilab-climate-"+mode+".json");});
  if (mode==="dynamic") root.append(stepRoot,button("engAdd",addStep));
  const actions=el("div");actions.className="cl-tool-actions";
  actions.append(button("engCalculate",calculate),copy,print,download);
  root.append(actions,status,output);
  i18n.onLocaleChange(()=>{
    for (const g of groups) for (const item of g.controls) {
      item.title.textContent=label(item.key);
      if (item.type==="geometry") for (const option of item.input.options) option.textContent=label(option.value);
    }
    for (const [item,key] of texts) item.textContent=t(key);
    for (const [item,key] of captions) item.textContent=detailText(key);
    sourceNotice.textContent=importedContext?climateImportLabel(i18n,importedContext):t("cloudNeedReading");
    if (report) render();
  });
  invalidate();
  if (mode==="dynamic") addStep();
  syncReading(getReading());
  return {getReport,syncReading};
}

export function mountClimateEngineering({api,i18n,exportReport,getReading}) {
  const tools = {};
  for (const [id,spec,endpoint,mode] of [
    ["climateEngineeringForm",engineering,"/climate/engineering","engineering"],
    ["climateVentForm",vent,"/climate/ventilation-plan","vent"],
    ["climateDynamicForm",dynamic,"/climate/scenario","dynamic"],
    ["climateThermalForm",thermal,"/climate/thermal-screen","thermal"],
  ]) tools[mode]=createPanel({root:document.getElementById(id),api,i18n,exportReport,spec,endpoint,mode,getReading});
  return {syncReading:reading=>Object.values(tools).forEach(tool=>tool.syncReading(reading)),getReports:()=>Object.fromEntries(Object.entries(tools).map(([mode,tool])=>[mode,tool.getReport()]))};
}
