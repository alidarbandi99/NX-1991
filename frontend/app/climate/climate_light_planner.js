import { numberFormatter, parseAssayInput } from "../formatting.js";
import { createElement as node } from "../dom.js";
import { bindDliTargetPicker } from "./climate_target_picker.js";
import { renderLightVisuals } from "./climate_visuals.js";
import { copyClimatePanel, printFarmerReport } from "./climate_reports.js";
import { climateDetailText } from "./climate_v4_messages.js";
import { manualReadingContext, climateImportLabel } from "./climate_shared_context.js";



function minute(value) {
  if (!/^\d{2}:\d{2}$/.test(value)) throw new Error("HH:MM");
  const [h, m] = value.split(":").map(Number);
  if (h > 24 || m > 59 || (h === 24 && m !== 0)) throw new Error("HH:MM");
  return h * 60 + m;
}

export function mountLightPlanner({ api, i18n, exportReport, getReading, getSnapshot }) {
  const root = document.getElementById("climateLightForm");
  const status = document.getElementById("climateLightStatus");
  const output = document.getElementById("climateLightResult");
  const t = key => i18n.t("science." + key);
  const localized = [];
  let result = null, revision = 0, importedContext = null, reportInputs = null;
  const rows = [];
  output.classList.add("cl-tool-results");
  let referenceBank;
  function refreshBankSelect(control, keys, prefix) {
    const previous = control.value;
    control.replaceChildren(new window.Option(t("none"), ""), ...keys.map(key => new window.Option(t(prefix + key), key)));
    control.value = keys.includes(previous) ? previous : "";
  }
  function refreshSpectrum(control) {
    refreshBankSelect(control, [...Object.keys(referenceBank?.lux_per_ppfd || {}), "calibrated"], "lightSpectrum_");
  }
  function translated(tag, key) {
    const item = node(tag, undefined, t(key));
    localized.push([item, key]);
    return item;
  }
  function button(key, action) {
    const b = translated("button", key);
    b.type = "button";
    b.dataset.clControl=({lightAdd:"add",lightRemove:"remove",lightCalculate:"calculate",lightCopy:"copy",climatePrint:"print",export:"export"})[key] || key;
    b.addEventListener("click", action);
    return b;
  }
  function field(key, control) {
    const label = node("label");
    label.append(translated("span", key), control);
    return label;
  }
  function select(options) {
    const s = node("select");
    for (const [value, key] of options) {
      const o = translated("option", key);
      o.value = value;
      s.append(o);
    }
    return s;
  }
  function numeric() {
    const input = node("input");
    input.inputMode = "decimal";
    return input;
  }
  function number(input) {
    const val = parseAssayInput(input.value);
    if (val === null) return undefined;
    if (!Number.isFinite(val)) throw new Error(t("invalid"));
    return val;
  }
  const measurement = select([["canopy","lightCanopy"],["outdoor","lightOutdoor"]]);
  const crop = select([]);
  crop.id = "climateLightCrop";
  refreshBankSelect(crop, [], "lightCrop_");
  const target = numeric(), transmission = numeric(), lamp = numeric(), hours = numeric();
  const reference = node("input");
  reference.maxLength = 500;
  const settings = node("div");
  settings.className = "climate-grid";
  settings.append(field("lightLocation", measurement), field("crop", crop), field("lightTarget", target),
    field("targetSource", reference), field("lightTransmission", transmission), field("lightLamp", lamp), field("lightHours", hours));
  const intervals = node("div");
  const updateLocation=()=>{transmission.closest("label").hidden=measurement.value!=="outdoor";};
  measurement.addEventListener("change",updateLocation);
  updateLocation();
  function invalidate() {
    revision++;
    result = null;
    reportInputs = null;
    status.textContent = "";
    output.replaceChildren();
    copy.disabled = download.disabled = print.disabled = true;
  }
  function addRow() {
    const wrap = node("div");
    wrap.className = "cl-interval";
    const heading=node("h3",undefined, climateDetailText(i18n.getLocale(),"interval"));
    const grid=node("div");grid.className="climate-grid";
    wrap.append(heading,grid);
    const start = node("input"), end = node("input");
    start.placeholder = "00:00"; end.placeholder = "24:00";
    const value = numeric();
    const unit = select([["ppfd","ppfd_umol_m2_s"],["lux","illuminance_lux"]]);
    for (const [key,label] of [["fc","fc"],["mmol_m2_s","mmol/m²/s"],["mol_m2_s","mol/m²/s"]]) unit.append(new window.Option(label,key));
    const spectrum = select([]);
    spectrum.dataset.climateSpectrum = "";
    refreshSpectrum(spectrum);
    const factor = numeric(), calibration = node("input");
    const row = { start,end,value,unit,spectrum,factor,calibration,heading };
    for(const key of ["start","end","value","unit","spectrum","factor","calibration"])row[key].dataset.clLightField=key;
    rows.push(row);
    grid.append(field("lightStart",start),field("lightEnd",end),field("value",value),field("lightUnit",unit),
      field("lightSpectrum",spectrum),field("lightFactor",factor),field("targetSource",calibration),
      button("lightRemove", () => { rows.splice(rows.indexOf(row),1); wrap.remove(); invalidate(); }));
    const updateSpectrum=()=>{
      spectrum.closest("label").hidden=!["lux","fc"].includes(unit.value);
      for(const input of [factor,calibration])input.closest("label").hidden=!["lux","fc"].includes(unit.value)||spectrum.value!=="calibrated";
    };
    unit.addEventListener("change",updateSpectrum);spectrum.addEventListener("change",updateSpectrum);row.updateSpectrum=updateSpectrum;updateSpectrum();
    intervals.append(wrap);
    invalidate();
  }
  const curve = node("details");
  curve.append(translated("summary","netLeafCarbon"));
  const enable = node("input"); enable.type = "checkbox";
  curve.append(field("useLeafCurve",enable));
  const coefficients = {};
  for (const [id,label] of [["alpha","α (mol CO₂/mol)"],["gross_capacity","Amax (µmol CO₂/m²/s)"],["curvature","θ"],["dark_respiration","Rd (µmol CO₂/m²/s)"]]) {
    const control = numeric(); coefficients[id] = control;
    const caption = node("label",undefined,label);caption.append(control);curve.append(caption);
  }
  const calibrationSource = node("input");
  curve.append(field("targetSource",calibrationSource));
  function payload() {
    return {
      ...(enable.checked ? {leaf_response:{...Object.fromEntries(Object.entries(coefficients).map(([id,input])=>[id,number(input)])),reference:calibrationSource.value.trim()}} : {}),
      measurement_location:measurement.value,crop:crop.value || undefined,
      target_dli:number(target),target_reference:reference.value.trim() || undefined,
      greenhouse_transmission_percent:measurement.value==="outdoor"?number(transmission):undefined,supplemental_ppfd:number(lamp),available_lighting_hours:number(hours),
      intervals:rows.map(r => ({
        start_minute:minute(r.start.value),end_minute:minute(r.end.value),value:number(r.value),unit:r.unit.value,
        ...(["lux","fc"].includes(r.unit.value) ? {spectrum:r.spectrum.value || undefined,
          ...(r.spectrum.value==="calibrated"?{measured_lux_per_ppfd:number(r.factor),calibration_reference:r.calibration.value.trim() || undefined}:{})} : {}),
      })),
    };
  }
  function render() {
    output.replaceChildren();
    if (!result) return;
    if (importedContext) output.append(node("p",undefined, climateImportLabel(i18n,importedContext)));
    const nf = numberFormatter(i18n.getLocale(), {maximumFractionDigits:3});
    const metric = (key, value, unit) => output.append(node("p", undefined, t(key) + ": " + (value == null ? "—" : nf.format(value) + " " + unit)));
    metric("lightCoverage",result.coverage_percent,"%");
    metric("lightPartial",result.integrated_partial_mol_m2,"mol/m²");
    metric("lightDli",result.dli_mol_m2_day,"mol/m²/day");
    if (result.leaf_photosynthesis) {
      metric("netLeafCarbon",result.leaf_photosynthesis.net_co2_observed_mol_per_m2_leaf,"mol CO₂/m²");
    }
    metric("lightMean",result.mean_ppfd_over_recorded_intervals,"µmol/m²/s");
    if (result.crop_reference) {
      output.append(node("p", undefined, t("lightCropRange") + ": " + nf.format(result.crop_reference.min) + "–" + nf.format(result.crop_reference.max) + " mol/m²/day"));
      if (result.crop_reference_status) output.append(node("p", undefined, t("expert_" + result.crop_reference_status)));
    }
    metric("lightTarget",result.target_dli,"mol/m²/day");
    metric("lightMinimumMet",result.crop_minimum_met_percent,"%");
    metric("lightExcess",result.crop_excess_mol_m2_day,"mol/m²/day");
    metric("lightDeficit",result.deficit_mol_m2_day,"mol/m²/day");
    metric("lightShade",result.optical_shade_required_percent,"%");
    metric("lightRunHours",result.supplemental_hours_required,"h");
    renderLightVisuals(output,result,t,value=>nf.format(value));
    metric("lightRemaining",result.remaining_deficit_at_available_hours,"mol/m²/day");
    for (const row of result.intervals) {
      output.append(node("p", undefined, row.start_minute + "–" + row.end_minute + " min: " + nf.format(row.canopy_ppfd) + " µmol/m²/s; " + nf.format(row.integrated_mol_m2) + " mol/m²"));
    }
    if (result.dli_mol_m2_day === null) output.append(node("p",undefined, t("lightIncomplete")));
    if (result.within_available_lighting_hours === false) output.append(node("p",undefined, t("lightHoursInsufficient")));
    if (result.conversion_is_spectral_estimate) output.append(node("p",undefined, t("lightSpectralEstimate")));
    output.append(node("p", undefined, t("lightAdvisory")));
    // Sources remain in the structured export and reference bank.
  }
  async function calculate() {
    invalidate();
    const ticket = revision;
    try {
      const submitted = payload();
      const response = await api.postJson("/climate/light",submitted,t("invalid"));
      if (ticket !== revision) return;
      result = response;
      reportInputs = submitted;
      render();
      status.textContent = t("done");
      copy.disabled = download.disabled = print.disabled = false;
    } catch (error) {
      if (ticket === revision) status.textContent = t("invalid") + ": " + error.message;
    }
  }
  const copy = button("lightCopy", () =>
    copyClimatePanel(result, output, status, i18n, t("lightPlanner")));
  const print = button("climatePrint", () => { if (result) printFarmerReport(output, i18n); });
  const getReport=()=>result ? {...result,inputs:reportInputs,imported_reading_context:importedContext} : null;
  const download = button("export", () => {if(result) exportReport(getReport(),"agrinest-nutrilab-light.json");});
  const actions=node("div");actions.className="cl-tool-actions";
  actions.append(button("lightCalculate",calculate),copy,print,download);
  const sourceNotice=node("div");
  sourceNotice.setAttribute("role","status");
  function updateSourceNotice() {
    sourceNotice.textContent=importedContext?climateImportLabel(i18n,importedContext):t("cloudNeedReading");
    const snapshot=getSnapshot();
    const format=numberFormatter(i18n.getLocale(),{maximumFractionDigits:2});
    for (const [key,point] of [["climateInsidePpfd",snapshot?.inside],["climateOutsidePpfd",snapshot?.outside]]) {
      if(Number.isFinite(point?.foot_candles)) sourceNotice.append(node("p",undefined, t(key)+" · "+format.format(point.foot_candles)+" fc"));
      if(Number.isFinite(point?.ppfd_umol_m2_s)) sourceNotice.append(node("p",undefined, t(key)+" · "+format.format(point.ppfd_umol_m2_s)+" µmol/m²/s"));
    }
    if ([snapshot?.inside,snapshot?.outside].some(point=>point?.method==="spectral_estimate")) sourceNotice.append(node("p",undefined, t("lightSpectralEstimate")));
  }
  function syncReading(reading) {
    const selected=reading?.crop && Object.keys(referenceBank?.crop_dli || {}).includes(reading.crop)?reading.crop:"";
    if(crop.value!==selected){crop.value=selected;crop.dispatchEvent(new Event("change",{bubbles:true}));}
    importedContext=manualReadingContext(reading);
    updateSourceNotice();
    invalidate();
  }
  crop.disabled=true;
  root.append(translated("p","lightInstructions"),sourceNotice,settings, curve, intervals,button("lightAdd",addRow),actions);
  const picker=bindDliTargetPicker({i18n,crop,target,reference,container:settings,invalidate});
  root.addEventListener("input",invalidate);
  root.addEventListener("change",invalidate);
  i18n.onLocaleChange(() => {
    for (const [item,key] of localized) item.textContent = t(key);
    refreshBankSelect(crop, Object.keys(referenceBank?.crop_dli || {}), "lightCrop_");
    for (const row of rows) {refreshSpectrum(row.spectrum);row.heading.textContent=climateDetailText(i18n.getLocale(),"interval");}
    picker.refresh();
    updateSourceNotice();
    if (result) render();
  });
  addRow();
  return {
    getReport,
    syncReading,
    refresh: picker.refresh,
    setBank(bank) {
      referenceBank = bank;
      refreshBankSelect(crop, Object.keys(bank.crop_dli || {}), "lightCrop_");
      for (const row of rows) {refreshSpectrum(row.spectrum);row.updateSpectrum();}
      picker.setBank(bank);
      syncReading(getReading());
    },
  };
}
