import { parseAssayInput } from "./formatting.js";
import { stockScientificContract, ureaSulfuricMassExceeds, acidEndpointRaisesPh, acidRaisesAlkalinity } from "./stock_scientific_contract.js";

// Generated from the backend schema; offline operation needs no network.
export const defaultAcidBank = Object.freeze({
  irrigation: Object.freeze([...stockScientificContract.acidBank.irrigation]),
  preparation: Object.freeze([...stockScientificContract.acidBank.preparation]),
});
export function acidBankChoices(bank, scope) {
  const values = bank?.[scope];
  if (!Array.isArray(values)) return defaultAcidBank[scope];
  return [...new Set(values)].filter(value => defaultAcidBank[scope].includes(value));
}
// The explicitly confirmed acid plan replaces earlier pH-adjuster doses only.
export function replaceAcidAdjusters(allowed, fixed, previousRoles, doses) {
  const previous = new Set(previousRoles);
  const roles = Object.keys(doses);
  return {
    allowed: [...new Set([...allowed.filter(name => !previous.has(name)), ...roles])],
    fixed: { ...Object.fromEntries(Object.entries(fixed).filter(([name]) => !previous.has(name))), ...doses },
    roles,
  };
}

export function confirmedAcidRows(treatments) {
  const available = treatments.filter(Boolean);
  if (!available.length) return null;
  const amount = row => row.delivered_recipe_amount ?? row.delivered_product_ml;
  if (available.some(row => row.status !== "estimated" || !Number.isFinite(amount(row)) || amount(row) < 0)) return null;
  const positive = available.filter(row => amount(row) > 0);
  return positive.every(row => row.product_declaration) ? positive : null;
}

export function manualAcidSolveSettings(settings, adjusters) {
  if (!settings || (!settings.irrigation_acid && !Object.keys(settings.water_acid_advice || {}).length)) return null;
  return { ...settings, assignments: { ...settings.assignments, ...Object.fromEntries([...adjusters].map(name => [name, settings.assignments?.[name] ?? "separate"])) } };
}

// Draft presentation keeps its own required/optional state; numeric bounds come from Python.
function withinBounds(value, rule) {
  return (rule.gt == null || value > rule.gt) && (rule.ge == null || value >= rule.ge)
    && (rule.lt == null || value < rule.lt) && (rule.le == null || value <= rule.le);
}

const fieldValidator = (group, key) => value => withinBounds(value, stockScientificContract[group][key]);

const acidFields = {
  target_ph: { valid: fieldValidator("irrigationFields", "target_ph") },
  concentration_wt_percent: { valid: fieldValidator("irrigationFields", "concentration_wt_percent") },
  density_g_ml: { optional: true, valid: fieldValidator("irrigationFields", "density_g_ml") },
  water_temperature_c: { optional: true, valid: fieldValidator("irrigationFields", "water_temperature_c") },
};

export const waterFields = {
  measured_ph: { translation: "stock.chemistryPh", valid: fieldValidator("waterFields", "measured_ph") },
  alkalinity_mg_l_as_caco3: { translation: "stock.waterAlkalinity", valid: fieldValidator("waterFields", "alkalinity_mg_l_as_caco3") },
};

export function readManualWaterInputs(raw) {
  const values = {};
  const invalid = [];
  for (const [key, rule] of Object.entries(waterFields)) {
    const value = parseAssayInput(raw[key]);
    if (value !== null && (!Number.isFinite(value) || !rule.valid(value))) {
      invalid.push(key);
      values[key] = null;
    } else values[key] = value;
  }
  return { values, invalid };
}

export const endpointKeys = [...stockScientificContract.endpointKeys];

function readUreaEndpoint(raw) {
  const endpoint = {};
  const invalid = [];
  const missing = [];
  for (const key of endpointKeys) {
    const value = parseAssayInput(raw["endpoint_" + key]);
    if (value === null) missing.push("endpoint_" + key);
    // The target pH endpoint boundary is reported as an assay error, as before.
    else if (!Number.isFinite(value) || !withinBounds(value, stockScientificContract.endpointFields[key === "target_ph" ? "inlet_ph" : key])) invalid.push("endpoint_" + key);
    else endpoint[key] = value;
  }
  if (ureaSulfuricMassExceeds(endpoint.nitrogen_wt_percent, endpoint.sulfur_wt_percent) || acidEndpointRaisesPh(endpoint.target_ph, endpoint.inlet_ph) || (endpoint.target_ph != null && !withinBounds(endpoint.target_ph, stockScientificContract.endpointFields.target_ph))) invalid.push("endpoint_assay");
  return { endpoint, invalid, missing, entered: endpointKeys.some(key => String(raw["endpoint_" + key] ?? "").trim()) };
}

export const preparationFields = Object.fromEntries(
  Object.keys(stockScientificContract.preparationFields).map(key => [key, fieldValidator("preparationFields", key)]),
);

export function readPreparationAcidInputs(chemical, raw) {
  const values = {};
  const invalid = [];
  const missing = [];
  if (!chemical) return { advice: null, invalid, missing };
  if (!defaultAcidBank.preparation.includes(chemical)) return { advice: null, invalid: ["chemical"], missing };
  for (const [key, valid] of Object.entries(preparationFields)) {
    const value = parseAssayInput(raw[key]);
    if (value === null) missing.push(key);
    else if (!Number.isFinite(value) || !valid(value)) invalid.push(key);
    else values[key] = value;
  }
  if (acidRaisesAlkalinity(values.residual_meq_l, values.alkalinity_meq_l)) invalid.push("residual_meq_l");
  return { advice: invalid.length || missing.length ? null : { chemical, ...values }, invalid, missing };
}

export function iranAcidPreset(chemical, form) {
  if (chemical === "C6H8O7" && form !== "solution") return { concentration_wt_percent: "99.5" };
  if (chemical === "urea_sulfuric") return {
    endpoint_nitrogen_wt_percent: "15",
    endpoint_sulfur_wt_percent: "18",
    density_g_ml: "1.5",
  };
  return {};
}

export function readManualAcidInputs(chemical, raw, water = {}) {
  const values = {};
  const invalid = [];
  const missing = [];
  if (!chemical) return { advice: null, invalid, missing };
  if (!defaultAcidBank.irrigation.includes(chemical)) return { advice: null, invalid: ["chemical"], missing };
  invalid.push(...readManualWaterInputs(water).invalid);
  for (const [key, rule] of Object.entries(acidFields)) {
    const value = parseAssayInput(raw[key]);
    if (key === "concentration_wt_percent" && chemical === "urea_sulfuric") continue;
    if (key === "density_g_ml" && chemical === "C6H8O7" && raw.citric_form !== "solution") continue;
    if (value === null) {
      if (!rule.optional) missing.push(key);
    } else if (!Number.isFinite(value) || !rule.valid(value)) invalid.push(key);
    else values[key] = value;
  }
  if (chemical === "C6H8O7") values.citric_form = raw.citric_form || "anhydrous";
  const endpoint = readUreaEndpoint(raw);
  if (!endpoint.invalid.length && !endpoint.missing.length) values.urea_sulfuric_endpoint = endpoint.endpoint;
  else if (chemical === "urea_sulfuric") {
    invalid.push(...endpoint.invalid);
    missing.push(...endpoint.missing);
  }
  if (values.water_temperature_c != null && ["approximate", "measured"].includes(raw.water_temperature_source)) {
    values.water_temperature_source = raw.water_temperature_source;
  }
  return {
    advice: invalid.length || missing.length ? null : { chemical, ...values }, invalid, missing,
    ...(chemical !== "urea_sulfuric" && endpoint.entered && !values.urea_sulfuric_endpoint ? { endpointIncomplete: true } : {}),
  };
}

