export const temperatureFields = [
  ["temperature_min_c", "stock.temperatureMin"],
  ["temperature_c", "stock.temperatureCurrent"],
  ["temperature_max_c", "stock.temperatureMax"],
];
export const chemistryFields = [
  ["solvent_kg_per_l", "stock.chemistrySolvent"],
  ["inorganic_carbon_mmol_per_l", "stock.chemistryCarbon"],
  ["measured_ph", "stock.chemistryPh"],
  ["residual_charge_eq_per_kg_water", "stock.chemistryCharge"],
];

export function stockNumericDraftValid(settings) {
  const numeric = (value) => value == null || Number.isFinite(value);
  const fieldsValid = (record, fields) => fields.every(key => numeric(record?.[key]));
  const liquidValid = (liquid) => fieldsValid(liquid, temperatureFields.map(([key]) => key))
    && fieldsValid(liquid?.chemistry_evidence, chemistryFields.map(([key]) => key));
  return numeric(settings.final_flow_l_per_h)
    && liquidValid(settings.carrier_temperature) && liquidValid(settings.final_temperature)
    && Object.values(settings.tanks || {}).every(tank => liquidValid(tank)
      && fieldsValid(tank, ["liters", "factor", "preparation_water_mass_kg", "preparation_water_liters", "injection_flow_l_per_h"])
      && fieldsValid(tank.prepared, ["actual_liters", "available_liters"])
      && Object.values(tank.prepared?.amounts_per_l || {}).every(numeric));
}

// Same analytical component names as the existing equilibrium model.
// Blank is not zero; explicit carbon and charge must be entered.
export const CHEMISTRY_BASES = ["Ca+2","Mg+2","K+","Na+","Cl-","NO3-","NH4+","SO4-2","CO3-2","PO4-3","Fe+3","Fe+2","Mn+2","Zn+2","Cu+2","H3BO3","MoO4-2","Edta-4","Citrate-3","Dtp-5","Edd-4","Ure"];
export function explicitChemistryPointsValid(points) {
  if (points == null) return true;
  if (typeof points !== "object" || Array.isArray(points) || Object.keys(points).length > 16) return false;
  return Object.values(points).every(point => point != null && Number.isFinite(point.temperature_c)
    && point.temperature_c >= 5 && point.temperature_c <= 45
    && (point.measured_ph == null || Number.isFinite(point.measured_ph) && point.measured_ph >= 0 && point.measured_ph <= 14)
    && ["selected", "all_supported"].includes(point.phase_scope)
    && Array.isArray(point.streams) && point.streams.length >= 1 && point.streams.length <= 13
    && point.streams.every(stream => stream != null && Number.isFinite(stream.solvent_kg) && stream.solvent_kg > 0
      && Number.isFinite(stream.residual_charge_eq_per_kg_water)
      && Number.isFinite(stream.totals_mol_per_kg_water?.["CO3-2"])
      && Object.entries(stream.totals_mol_per_kg_water).every(([key, value]) =>
        CHEMISTRY_BASES.includes(key) && Number.isFinite(value) && value >= 0)));
}
