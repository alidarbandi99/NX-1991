import { parseNutritionOsmosisPercent } from "./nutrition_water_payload.js";
import { waterInputUnits } from "./units.js";
import { qs, syncSelectedOptionTitle } from "./dom.js";
import { parseAssayInput } from "./formatting.js";
import { createLatestRequestGate } from "../request_gate.js";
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
    ["NH4", "waterField.NH4", "Ammonium as NH4"], ["NO3", "waterField.NO3", "Nitrate as NO3"],
    ["PO4", "waterField.PO4", "Phosphate as PO4"], ["P", "waterField.P", "Phosphorus as P"],
    ["K", "waterField.K", "Potassium as K"], ["Ca", "waterField.Ca", "Calcium as Ca"],
    ["Mg", "waterField.Mg", "Magnesium as Mg"], ["Na", "waterField.Na", "Sodium as Na"],
    ["SO4", "waterField.SO4", "Sulfate as SO4"], ["S", "waterField.S", "Sulfur as S"],
    ["Fe", "waterField.Fe", "Iron as Fe"], ["Mn", "waterField.Mn", "Manganese as Mn"],
    ["Cu", "waterField.Cu", "Copper as Cu"], ["Zn", "waterField.Zn", "Zinc as Zn"],
    ["B", "waterField.B", "Boron as B"], ["Mo", "waterField.Mo", "Molybdenum as Mo"],
    ["Cl", "waterField.Cl", "Chloride as Cl"], ["HCO3", "waterField.HCO3", "Bicarbonate (as HCO3)"],
    ["CO3", "waterField.CO3", "Carbonate as CO3"], ["CaCO3", "waterField.CaCO3", "Carbonate hardness (as CaCO3)"],
    ["KH", "waterField.KH", "Carbonate hardness as °KH"], ["SiO2", "waterField.SiO2", "Silicon as SiO2"],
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

  const t = (key, params) => i18n.t(key, params);
  const scheduleRecalculate = () => onChange();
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
  body.innerHTML = "";
  waterFieldDefinitions.forEach((field) => {
    const row = document.createElement("tr");
    const labelCell = document.createElement("td");
    const label = document.createElement("span");
    label.className = "water-field-symbol";
    label.dir = "ltr";
    label.textContent = field.key.replace(/[0-9]/g, digit => "₀₁₂₃₄₅₆₇₈₉"[Number(digit)]);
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
        const raw = input.value.trim();
        const current = raw ? parseAssayInput(raw) : 0;
        // A nonnumeric laboratory observation must not silently become zero.
        if (!Number.isFinite(current) || current < 0 || (direction < 0 && !raw)) return;
        const step = Number(input.step);
        input.value = String(Math.max(0, Number((current + direction * step).toPrecision(12))));
        input.dispatchEvent(new Event("input", { bubbles: true }));
        input.dispatchEvent(new Event("change", { bubbles: true }));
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
  waterProfileSelect.innerHTML = "";
  const empty = document.createElement("option");
  empty.value = "";
  empty.textContent = t("common.selectEmpty");
  waterProfileSelect.appendChild(empty);

  waterProfiles.forEach((profile) => {
    const option = document.createElement("option");
    option.value = profile.filename;
    option.textContent = profile.name || profile.filename;
    option.dataset.userWater = String(profile.deletable === true);
    if (profile.filename === "agrinest_test_well.yml" && !profile.deletable) {
      option.dataset.waterExample = "true";
      option.textContent = i18n.t("nutritionWorkspace.wellWaterExample");
    }
    if (profile.filename === "default.yml" && !profile.deletable) option.textContent = t("common.resetDefault");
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
    waterProfileNameInput.value = typeof snapshot.water_profile_name === "string" ? snapshot.water_profile_name : (waterProfileSelect.value === "default.yml" ? "" : waterProfileSelect.selectedOptions[0]?.textContent || "");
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
      await api.persistPreferences({ last_water_profile: filename })
        .catch((error) => notifications.reportError(error, t("errors.saveFailed")));
      return true;
    } catch (error) {
      if (waterProfileRequests.isCurrent(version) && waterProfileSelect.value === filename) {
        notifications.reportError(error, t("errors.loadWaterProfile"));
      }
    }
  }

  async function resetProfile() {
    const version = waterProfileRequests.reserve();
    try {
      const profile = await api.fetchWaterProfileData("default", t("errors.loadWaterProfile"));
      if (!waterProfileRequests.isCurrent(version)) return;
      waterProfileSelect.value = "default.yml";
      syncSelectedOptionTitle(waterProfileSelect);
      applyWaterProfile(profile);
      await api.persistPreferences({ last_water_profile: "default.yml" })
        .catch((error) => notifications.reportError(error, t("errors.saveFailed")));
    } catch (error) {
      if (waterProfileRequests.isCurrent(version)) notifications.reportError(error, t("errors.loadWaterProfile"));
    }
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
        waterProfileSelect.dispatchEvent(new Event("change", { bubbles: true }));
        await api.persistPreferences({ last_water_profile: saved.filename })
          .catch(error => notifications.reportError(error, t("errors.saveFailed")));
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
    const selected = waterProfiles.find(profile => profile.filename === waterProfileSelect.value);
    // Built-in reference samples must never be copied or overwritten merely
    // by browsing; a distinct user-entered name is required.
    if (selected && !selected.deletable && selected.name === name) return true;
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
    waterUnitToggle.dispatchEvent(new Event("water-unit-changed", { bubbles: true }));
    onDraftChange();
  }

  function refreshLocalized() {
    renderWaterProfileOptions();
    renderWaterTable();
  }

  return {
    applyProfile: applyWaterProfile,
    buildWaterPayload: getPayload,
    buildRoPayload: getRoPayload,
    formatOxideValue: summary.formatOxideValue,
    get osmosisPercent() { return readOsmosisPercent(); },
    get inputUnit() { return waterUnit; },
    setInputUnit,
    requireOsmosisPercent,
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

