import { waterExamples, exampleProfile } from "./water_examples.js";
import { createNutritionMessageTranslator } from "../../i18n/nutrition/nutrition.js";
import { parseNutritionOsmosisPercent } from "./nutrition_water_payload.js";
import { waterInputUnits } from "./recipe_units.js";
import { qs, syncSelectedOptionTitle, dispatchControlEvent } from "../dom.js";
import { applyNonnegativeStep } from "./fertilizer_controls.js";
import { parseAssayInput } from "../formatting.js";
import { chemicalSubscripts } from "./nutrition_value_format.js";
import { createLatestRequestGate } from "../../request_gate.js";
import { createNutritionWaterSummary } from "./nutrition_water_summary.js";

export function createWaterController({ api, i18n, notifications, onChange, onDraftChange = () => {} }) {
  const waterTableBody = qs("#waterValuesTable tbody");
  const roWaterTableBody = qs("#roWaterValuesTable tbody");
  const useMeasuredRo = qs("#useMeasuredRo");
  const roAnalysisPanel = qs("#roAnalysisPanel");
  const waterProfileSelect = qs("#waterProfileSelect");
  const waterProfileNameInput = qs("#waterProfileName");
  const loadWaterProfileButton = qs("#loadWaterProfile");
  const saveWaterProfileButton = qs("#saveWaterProfile");
  const resetWaterProfileButton = qs("#resetWaterProfile");
  const osmosisPercentInput = qs("#osmosisPercent");
  const osmosisError = qs("#osmosisPercentError");
  const waterUnitToggle = qs("#waterUnitToggle");
  const waterHelperKeys = new Set(["S", "CaCO3", "KH"]);
  const waterFieldDefinitions = [
    ["NH4", "element.NH4", "Ammonium as NH4"], ["NO3", "element.NO3", "Nitrate as NO3"],
    ["PO4", "element.PO4", "Phosphate as PO4"], ["P", "element.P", "Phosphorus as P"],
    ["K", "element.K", "Potassium as K"], ["Ca", "element.Ca", "Calcium as Ca"],
    ["Mg", "element.Mg", "Magnesium as Mg"], ["Na", "element.Na", "Sodium as Na"],
    ["SO4", "element.SO4", "Sulfate as SO4"], ["S", "element.S", "Sulfur as S"],
    ["Fe", "element.Fe", "Iron as Fe"], ["Mn", "element.Mn", "Manganese as Mn"],
    ["Cu", "element.Cu", "Copper as Cu"], ["Zn", "element.Zn", "Zinc as Zn"],
    ["B", "element.B", "Boron as B"], ["Mo", "element.Mo", "Molybdenum as Mo"],
    ["Cl", "element.Cl", "Chloride as Cl"], ["HCO3", "element.HCO3", "Bicarbonate (as HCO3)"],
    ["CO3", "element.CO3", "Carbonate as CO3"], ["CaCO3", "element.CaCO3", "Carbonate hardness (as CaCO3)"],
    ["KH", "element.KH", "Carbonate hardness as °KH"], ["SiO2", "element.SiO2", "Silicon as SiO2"],
  ].map(([key, labelKey, label]) => ({ key, labelKey, label }));
  const waterValues = {};
  const waterProfileRequests = createLatestRequestGate();
  let molarMasses = {};
  let waterProfiles = [];
  let roValues = {};
  let waterUnit = "mg_l";
  const inputUnits = Object.keys(waterInputUnits);
  const chargeMagnitude = { NH4:1, NO3:1, K:1, Ca:2, Mg:2, Na:1, SO4:2, Cl:1, HCO3:1, CO3:2, CaCO3:2 };
  let mounted = false;
  let roEditorVisible = false;

  const t = createNutritionMessageTranslator(i18n);
  const scheduleRecalculate = () => { refreshAnalyticalBasis(); onChange(); };
  function readOsmosisPercent() {
    return parseNutritionOsmosisPercent(osmosisPercentInput.value);
  }

  function showOsmosisValidity() {
    const invalid = readOsmosisPercent() === null;
    osmosisPercentInput.setAttribute("aria-invalid", String(invalid));
    osmosisError.hidden = !invalid;
  }

  function requireOsmosisPercent() {
    const value = readOsmosisPercent();
    if (value === null) throw new Error(t("water.invalidOsmosisPercent"));
    return value;
  }

  function setOsmosisPercent(value) {
    osmosisPercentInput.value = value ?? "0";
    showOsmosisValidity();
  }

  const getMolarMass = (key) => Number.isFinite(molarMasses[key]) ? molarMasses[key] : null;
  const summary = createNutritionWaterSummary({ i18n, getWaterUnit: () => waterUnit, getMolarMass });
  const convertWaterUnitValue = (key, value, convert) => {
    if (!Number.isFinite(value) || key === "KH") return Number.isFinite(value) ? value : 0;
    const mass = getMolarMass(key);
    return mass ? convert(value, mass) : value;
  };
  const mgToMol = (key, value) => convertWaterUnitValue(key, value, (amount, mass) => amount / mass);
  const molToMg = (key, value) => convertWaterUnitValue(key, value, (amount, mass) => amount * mass);
  // Element totals and unspecified species have no unique equivalent mass.
  // Keep their explicitly labelled mass concentration in equivalent mode.
  const effectiveInputUnit = key => {
    if (key === "KH") return "hardness";
    if (waterUnit === "g_l") return "g_l";
    if (!getMolarMass(key)) return "mg_l";
    if (waterUnit === "meq_l" && !Object.prototype.hasOwnProperty.call(chargeMagnitude, key)) return "mg_l";
    return waterUnit;
  };
  const unitLabelForKey = key => {
    const unit = effectiveInputUnit(key);
    return unit === "hardness" ? "°dKH" : waterInputUnits[unit];
  };
  const fromCanonical = (key, value) => {
    const unit = effectiveInputUnit(key);
    if (unit === "g_l") return value / 1000;
    if (unit === "mol_l") return mgToMol(key, value);
    if (unit === "mole_l") return mgToMol(key, value) / 1000;
    if (unit === "meq_l") return mgToMol(key, value) * chargeMagnitude[key];
    return value;
  };
  const toCanonicalUnit = (key, value) => {
    const unit = effectiveInputUnit(key);
    if (unit === "g_l") return value * 1000;
    if (unit === "mol_l") return molToMg(key, value);
    if (unit === "mole_l") return molToMg(key, value * 1000);
    if (unit === "meq_l") return molToMg(key, value / chargeMagnitude[key]);
    return value;
  };

function handleWaterValueInput(key, rawValue, isRo) {
  waterProfileRequests.invalidate();
  const values = isRo ? roValues : waterValues;
  const token = String(rawValue ?? "").trim();
  const parsed = parseAssayInput(token);
  const toCanonical = (value) => toCanonicalUnit(key, value);
  const limit = token.startsWith("<") ? parseAssayInput(token.slice(1)) : null;
  if (!token) delete values[key];
  else if (Number.isFinite(parsed) && parsed >= 0) values[key] = toCanonical(parsed);
  else if (Number.isFinite(limit) && limit > 0) values[key] = "<" + toCanonical(limit);
  else values[key] = token;
  // Preserve the reported analytical basis. The core validates equivalent
  // forms and computes alkalinity without inventing measured bicarbonate.
  scheduleRecalculate();
}

function waterInputDisplay(key, rawValue) {
  if (Number.isFinite(rawValue)) {
    const value = fromCanonical(key, rawValue);
    return String(value);
  }
  if (typeof rawValue === "string" && rawValue.startsWith("<") && !["mg_l", "hardness"].includes(effectiveInputUnit(key))) {
    const limit = parseAssayInput(rawValue.slice(1));
    if (Number.isFinite(limit) && limit > 0) return "<" + fromCanonical(key, limit);
  }
  return rawValue === null ? "unknown" : (rawValue ?? "");
}

function renderWaterSourceTable(body, values, isRo) {
  body.replaceChildren();
  waterFieldDefinitions.forEach((field) => {
    const row = document.createElement("tr");
    const labelCell = document.createElement("td");
    const label = document.createElement("span");
    label.className = "water-field-symbol";
    label.dir = "ltr";
    label.textContent = chemicalSubscripts(field.key);
    label.title = t(field.labelKey);
    labelCell.append(label);
    const valueCell = document.createElement("td");
    const input = document.createElement("input");
    input.type = "text";
    input.inputMode = "text";
    input.min = "0";
    const entryUnit = effectiveInputUnit(field.key);
    input.step = ["mole_l", "g_l"].includes(entryUnit) ? "0.000001" : ["mol_l", "meq_l"].includes(entryUnit) ? "0.001" : "0.01";
    input.value = waterInputDisplay(field.key, values[field.key]);
    input.placeholder = "—";
    input.setAttribute("aria-label", [field.label, t(field.labelKey)].join(" · "));
    if (isRo) input.dataset.roWaterKey = field.key;
    else input.dataset.waterKey = field.key;
    if (!isRo && waterHelperKeys.has(field.key)) input.classList.add("is-helper");
    input.addEventListener("input", () => {
      handleWaterValueInput(field.key, input.value, isRo);
    });
    input.addEventListener("change", () => {
      updateWaterInputValue(field.key, isRo);
    });
    input.addEventListener("keydown", (event) => {
      if (event.key !== "Enter") return;
      event.preventDefault();
      updateWaterInputValue(field.key, isRo);
    });
    const controls = document.createElement("div");
    controls.className = "water-entry-controls";
    const stepButton = (direction) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "water-entry-step";
      button.textContent = direction > 0 ? "+" : "−";
      button.setAttribute("aria-label", button.textContent + " " + field.key);
      button.addEventListener("click", () => {
        applyNonnegativeStep(input, {
          direction, step: Number(input.step), parse: parseAssayInput, precision: 12,
        });
      });
      return button;
    };
    controls.append(stepButton(-1), input, stepButton(1));
    valueCell.append(controls);

    const unitCell = document.createElement("td");
    unitCell.textContent = unitLabelForKey(field.key);
    row.append(labelCell, valueCell, unitCell);
    body.appendChild(row);
  });
}

function syncRoEditor() {
  const enabled = useMeasuredRo.checked;
  roAnalysisPanel.hidden = !roEditorVisible && !enabled;
  roAnalysisPanel.setAttribute("aria-disabled", String(!enabled));
  roAnalysisPanel.querySelectorAll("input, button, select, textarea").forEach(control => {
    control.disabled = !enabled;
  });
}

function setRoEditorVisible(visible) {
  roEditorVisible = Boolean(visible);
  syncRoEditor();
}

function renderWaterTable() {
  renderWaterSourceTable(waterTableBody, waterValues, false);
  renderWaterSourceTable(roWaterTableBody, roValues, true);
  syncRoEditor();
}

function updateWaterInputValue(key, isRo) {
  const input = isRo
    ? qs(`input[data-ro-water-key="${key}"]`, roWaterTableBody)
    : qs(`input[data-water-key="${key}"]`, waterTableBody);
  if (input) input.value = waterInputDisplay(key, (isRo ? roValues : waterValues)[key]);
}

function applyWaterProfile(profile) {
  waterProfileRequests.invalidate();
  const mg = profile.mg_per_l || {};
  setRoAnalysis(profile.ro_mg_per_l);
  const normalized = profile.normalized_mg_per_l || {};
  const aliases = { P: ["P", "PO4", "P2O5"], K: ["K", "K2O"], Ca: ["Ca", "CaO"], Mg: ["Mg", "MgO"], Na: ["Na", "Na2O"] };
  waterFieldDefinitions.forEach(({ key }) => {
    delete waterValues[key];
    if (Object.prototype.hasOwnProperty.call(mg, key)) waterValues[key] = mg[key];
  });
  // Canonicalize equivalent units using the core's existing normalization.
  // Omitted fields remain omitted; a measured zero is retained.
  Object.entries(aliases).forEach(([key, forms]) => {
    if (key === "P" && Number.isFinite(mg.P) && Number.isFinite(mg.PO4)) {
      try { calculationAnalysis(mg, molarMasses); } catch { return; }
    }
    if (Number.isFinite(mg[key]) && forms.slice(1).every(form => !Object.prototype.hasOwnProperty.call(mg, form))) return;
    if (!forms.some((form) => Number.isFinite(mg[form]))) return;
    if (Number.isFinite(normalized[key]) || forms.every((form) => !Number.isFinite(mg[form]) || mg[form] === 0)) {
      waterValues[key] = normalized[key] ?? 0;
      if (key === "P") delete waterValues.PO4;
    } else if (key !== "P" && !Number.isFinite(mg[key]) && Number.isFinite(mg[forms[1]])) {
      const elementMass = getMolarMass(key);
      const oxideMass = getMolarMass(forms[1]);
      if (elementMass && oxideMass) waterValues[key] = mg[forms[1]] * elementMass * (["K", "Na"].includes(key) ? 2 : 1) / oxideMass;
    }
  });

  waterProfileNameInput.value = profile.name === "default" ? "" : (profile.name || "");
  setOsmosisPercent(profile.osmosis_percent);
  renderWaterTable();
  scheduleRecalculate();
}

function renderWaterProfileOptions() {
  const selected = waterProfileSelect.value;
  waterProfileSelect.replaceChildren();
  const empty = document.createElement("option");
  empty.value = "";
  empty.textContent = t("common.selectEmpty");
  waterProfileSelect.appendChild(empty);

  waterProfiles.forEach((profile) => {
    const option = document.createElement("option");
    option.value = profile.filename;
    option.textContent = profile.name || profile.filename;
    option.dataset.userWater = String(profile.deletable === true);
    waterProfileSelect.appendChild(option);
  });
  waterProfileSelect.value = selected;
  syncSelectedOptionTitle(waterProfileSelect);
}

  function setResources({ profiles = [], masses = {} } = {}) {
    waterProfiles = profiles;
    molarMasses = masses;
    renderWaterProfileOptions();
  }

  function setProfiles(profiles) {
    waterProfiles = profiles || [];
    renderWaterProfileOptions();
  }

  // Raw draft stays intact. Only calculation requests project one equivalent
  // phosphorus basis; never discard independently conflicting measurements.
  function calculationAnalysis(values, massTable) {
    const result = {...values};
    const {P, PO4} = values;
    if (!Number.isFinite(P) || !Number.isFinite(PO4)) return result;
    const pMass = massTable.P, phosphateMass = massTable.PO4, oxideMass = massTable.P2O5;
    if (![pMass, phosphateMass, oxideMass].every(x => Number.isFinite(x) && x > 0)) return result;
    const measured = P * oxideMass / (2 * pMass);
    const derived = PO4 * oxideMass / (2 * phosphateMass);
    if (Math.abs(measured - derived) > Math.max(1e-9, 0.001 * Math.max(Math.abs(measured), Math.abs(derived)))) {
      throw new Error(t("water.phosphorusBasisConflict"));
    }
    // Preserve the backend's first supplied analytical form and exact output.
    delete result.P;
    return result;
  }

  function refreshAnalyticalBasis() {
    let invalid = false;
    for (const [table, values, active] of [[waterTableBody, waterValues, true], [roWaterTableBody, roValues, useMeasuredRo.checked]]) {
      const row = table.closest("table");
      let note = row.querySelector('[data-phosphorus-conflict="' + row.id + '"]');
      if (!note) {
        note = document.createElement("caption");
        note.dataset.phosphorusConflict = row.id;
        note.setAttribute("role", "status");
        note.className = "inline-hint";
        row.prepend(note);
      }
      let conflict = false;
      if (active) {
        try { calculationAnalysis(values, molarMasses); }
        catch { conflict = true; }
      }
      note.textContent = conflict ? t("water.phosphorusBasisConflict") : "";
      note.hidden = !conflict;
      for (const input of table.querySelectorAll('[data-water-key="P"], [data-water-key="PO4"], [data-ro-water-key="P"], [data-ro-water-key="PO4"]')) {
        if (conflict) input.setAttribute("aria-invalid", "true");
        else input.removeAttribute("aria-invalid");
      }
      invalid ||= conflict;
    }
    return !invalid;
  }

  function getPayload() {
    return { ...waterValues };
  }

  function setRoAnalysis(analysis) {
    useMeasuredRo.checked = analysis != null;
    roValues = { ...analysis };
  }

  function getRoPayload() {
    return useMeasuredRo.checked ? { ...roValues } : null;
  }

  function getSnapshot() {
    return {
      water_profile_value: waterProfileSelect.value || "",
      water_profile_name: waterProfileNameInput.value,
      osmosis_percent: requireOsmosisPercent(),
      water_unit: waterUnit,
      water_values: { ...waterValues },
      ...(!useMeasuredRo.checked ? {} : { ro_mg_per_l: getRoPayload() }),
    };
  }

  function restoreSnapshot(snapshot = {}) {
    waterProfileRequests.invalidate();
    setRoAnalysis(snapshot.ro_mg_per_l);
    waterUnit = inputUnits.includes(snapshot.water_unit) ? snapshot.water_unit : "mg_l";
    waterUnitToggle.checked = waterUnit === "mol_l";
    setOsmosisPercent(snapshot.osmosis_percent);
    waterProfileSelect.value = snapshot.water_profile_value || "";
    waterProfileNameInput.value = typeof snapshot.water_profile_name === "string" ? snapshot.water_profile_name : (!waterProfileSelect.value || waterProfileSelect.value === "default.yml" ? "" : waterProfileSelect.selectedOptions[0]?.textContent || "");
    syncSelectedOptionTitle(waterProfileSelect);
    waterFieldDefinitions.forEach(({ key }) => {
      delete waterValues[key];
      if (Object.prototype.hasOwnProperty.call(snapshot.water_values || {}, key)) waterValues[key] = snapshot.water_values[key];
    });
    renderWaterTable();
  }

  async function loadSelectedProfile() {
    const filename = waterProfileSelect.value;
    if (!filename) {
      notifications.reportError(null, t("errors.waterProfileRequired"));
      return;
    }
    const version = waterProfileRequests.reserve();
    try {
      const profile = await api.fetchWaterProfileData(filename, t("errors.loadWaterProfile"));
      if (!waterProfileRequests.isCurrent(version) || waterProfileSelect.value !== filename) return;
      applyWaterProfile(profile);
      return true;
    } catch (error) {
      if (waterProfileRequests.isCurrent(version) && waterProfileSelect.value === filename) {
        notifications.reportError(error, t("errors.loadWaterProfile"));
      }
    }
  }

  function resetProfile() {
    waterProfileSelect.value = "";
    syncSelectedOptionTitle(waterProfileSelect);
    applyWaterProfile({ mg_per_l: {}, osmosis_percent: 0 });
  }

  async function saveProfile() {
    const name = waterProfileNameInput.value.trim();
    if (!name) {
      notifications.reportError(null, t("errors.profileNameRequired"));
      return false;
    }
    try {
      const saved = await api.saveWaterProfileData({
        name,
        source: "Horticalc UI",
        mg_per_l: getPayload(),
        ...(!useMeasuredRo.checked ? {} : { ro_mg_per_l: getRoPayload() }),
        osmosis_percent: requireOsmosisPercent(),
      }, t("errors.saveFailed"));
      setProfiles(await api.fetchWaterProfiles(t("errors.loadWaterProfiles")));
      if (saved?.filename && [...waterProfileSelect.options].some(option => option.value === saved.filename)) {
        waterProfileSelect.value = saved.filename;
        dispatchControlEvent(waterProfileSelect, "change");
        onDraftChange();
      }
      return true;
    } catch (error) {
      notifications.reportError(error, t("errors.saveFailed"));
      return false;
    }
  }

  // Draft storage already runs on edits. Persist a named measured sample
  // to the existing bank before applying the form or replacing it.
  async function saveNamedDraft() {
    const name = waterProfileNameInput.value.trim();
    if (!name || !Object.keys(waterValues).length) return true;
    // A built-in assay is a draft. Only a renamed copy belongs in the user bank.
    if (waterExamples.some(example => exampleProfile(example, key => i18n.t("nutritionWorkspace." + key)).name === name)) return true;
    return saveProfile();
  }

  function mount() {
    if (mounted) return;
    mounted = true;
    loadWaterProfileButton.addEventListener("click", loadSelectedProfile);
    waterProfileSelect.addEventListener("change", () => {
      waterProfileRequests.invalidate();
      syncSelectedOptionTitle(waterProfileSelect);
    });
    resetWaterProfileButton.addEventListener("click", resetProfile);
    saveWaterProfileButton.addEventListener("click", saveProfile);
    waterProfileNameInput.addEventListener("input", onDraftChange);
    osmosisPercentInput.addEventListener("input", () => {
      waterProfileRequests.invalidate();
      showOsmosisValidity();
      scheduleRecalculate();
    });
    osmosisPercentInput.addEventListener("change", () => {
      const percent = readOsmosisPercent();
      if (percent !== null) osmosisPercentInput.value = String(percent);
      showOsmosisValidity();
    });
    useMeasuredRo.addEventListener("change", () => {
      waterProfileRequests.invalidate();
      syncRoEditor();
      scheduleRecalculate();
    });
    waterUnitToggle.addEventListener("change", (event) => setInputUnit(event.target.checked ? "mol_l" : "mg_l"));
    summary.mount();
  }

  function setInputUnit(unit) {
    if (!inputUnits.includes(unit) || waterUnit === unit) return;
    waterUnit = unit;
    waterUnitToggle.checked = waterUnit === "mol_l";
    renderWaterTable();
    summary.refreshUnit();
    dispatchControlEvent(waterUnitToggle, "water-unit-changed");
    onDraftChange();
  }

  function refreshLocalized() {
    renderWaterProfileOptions();
    renderWaterTable();
    refreshAnalyticalBasis();
  }

  return {
    applyProfile: applyWaterProfile,
    resetProfile,
    buildWaterPayload: getPayload,
    buildRoPayload: getRoPayload,
    buildCalculationWaterPayload: () => calculationAnalysis(waterValues, molarMasses),
    buildCalculationRoPayload: () => useMeasuredRo.checked ? calculationAnalysis(roValues, molarMasses) : null,
    analyticalBasisValid: refreshAnalyticalBasis,
    formatOxideValue: summary.formatOxideValue,
    get osmosisPercent() { return readOsmosisPercent(); },
    get inputUnit() { return waterUnit; },
    setInputUnit,
    requireOsmosisPercent,
    get sampleName() { return waterProfileNameInput.value.trim(); },
    get selectedProfile() { return waterProfileSelect.value || ""; },
    getSnapshot,
    loadSelectedProfile,
    saveNamedDraft,
    loadProfile: (filename) => api.fetchWaterProfileData(filename, t("errors.loadWaterProfile")),
    mount,
    refreshLocalized,
    renderCalculation: summary.renderCalculation,
    renderEmptyCalculation: summary.renderEmptyCalculation,
    renderTable: renderWaterTable,
    restoreSnapshot,
    setResources,
    setOsmosisPercent,
    setRoEditorVisible,
    setSelectedProfile(filename) {
      waterProfileSelect.value = filename || "";
      syncSelectedOptionTitle(waterProfileSelect);
    },
  };
}

