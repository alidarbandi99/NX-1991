import { roundDisplaySignificant } from "./formatting.js";
export function acidAccountingQuantities(row, t) {
  const format = value => value == null ? "—" : roundDisplaySignificant(value, 5);
  if ("recipe_g" in row) return ` · ${format(row.expected_g)} g / ${format(row.recipe_g)} g`;
  if ("recipe_ml" in row) return " · " + t("stock.acidAccountingAmounts", {
    expected: format(row.expected_ml), actual: format(row.recipe_ml),
  });
  return "";
}

function acidNutrientLine(key, values, t) {
  const format = (value) => value == null ? "—" : roundDisplaySignificant(value, 5);
  const lowerBound = (value) => !values.water_complete && value > 0 ? "≥" + format(value) : format(value);
  return `${key} · ${t("stock.acidCompareNumbers", {
    water: lowerBound(values.water_complete || values.water_known_mg_per_l > 0 ? values.water_known_mg_per_l : null),
    acid: format(values.acid_mg_per_l),
    target: format(values.target_mg_per_l),
    excess: lowerBound(values.excess_mg_per_l),
  })} · ${t("stock.acidRemainingNeed", { need: format(values.remaining_need_mg_per_l) })}`;
}

function acidComparisonLines(comparison, t) {
  if (!comparison) return [];
  const lines = [t("stock.acidCompareBasis")];
  if (comparison.water_budget) {
    lines.push(t("stock.acidCompareWaterBudget"));
    for (const [key, values] of Object.entries(comparison.water_budget)) lines.push(acidNutrientLine(key, values, t));
  }
  for (const row of comparison.candidates) {
    lines.push(`${row.chemical} · ${t("stock.acidCompare." + row.status)}${row.reason ? " · " + row.reason : ""}`);
    if (row.pure_anhydrous_g != null) lines.push(`${t("stock.citric.anhydrous")}: ${roundDisplaySignificant(row.pure_anhydrous_g, 5)} g`);
    if (row.estimated_product_g != null) lines.push(`${roundDisplaySignificant(row.estimated_product_g, 5)} g`);
    if (row.pure_acid_g != null) lines.push(t("stock.pureAcidMass", { grams: roundDisplaySignificant(row.pure_acid_g, 5) }));
    for (const [key, values] of Object.entries(row.nutrients || {})) lines.push(acidNutrientLine(key, values, t));
  }
  return lines;
}

const localAcidReasons = new Set([
  "temperature_out_of_model_range", "acid_cannot_raise_ph", "unsupported_inventory",
  "ambiguous_alkalinity", "ambiguous_carbon", "measured_pH_and_explicit_charge_disagree",
]);

export function irrigationAcidLines(plan, t) {
  const row = plan.delivery?.irrigation_acid;
  if (!row) return [];
  const basis = `${t("stock.irrigationAcid")} · ${row.chemical} · ${t("stock.finalVolume")} ${row.final_liters} L · ${t("stock.carrierVolume")} ${row.carrier_liters} L`;
  if (row.reason === "overlapping_direct_treatment") return [basis, t("stock.acidOverlap")];
  const temperature = row.temperature_source ? `${row.model_temperature_c} °C · ${t("stock.acidTemperature." + row.temperature_source)}` : "";
  if (row.status !== "estimated") {
    const reasons = (Array.isArray(row.reason) ? row.reason : [row.reason]).filter(Boolean).map((reason) => {
      const key = "stock.acidReason." + reason;
      return localAcidReasons.has(reason) ? t(key) : reason;
    });
    return [basis, temperature, t("stock.acidEvidence"), ...reasons, t("stock.acidSafety")].filter(Boolean);
  }
  const dose = row.estimated_product_liters == null
    ? `${roundDisplaySignificant(row.estimated_product_g, 5)} g${row.citric_form && row.citric_form !== "solution" ? "" : " · " + t("stock.acidMassOnly")}`
    : `${roundDisplaySignificant(row.estimated_product_liters, 5)} L`;
  const lines = [basis, temperature, `pH ${row.measured_inlet_ph} → ${row.target_ph} · ${dose} · ${row.element} ${roundDisplaySignificant(row.estimated_final_mg_l, 5)} mg/L`, t(row.acid_demand_basis === "product_specific_endpoint" ? "stock.ureaEndpointBasis" : "stock.acidModelBasis", { temperature: row.model_temperature_c })].filter(Boolean);
  const declared = row.product_declaration || plan.settings?.irrigation_acid || {};
  if (declared.concentration_wt_percent != null) lines.push(`${t("stock.acidConcentration")}: ${declared.concentration_wt_percent}`);
  if (declared.density_g_ml != null) lines.push(`${t("stock.acidDensityOptional")}: ${declared.density_g_ml}`);
  if (Number.isFinite(row.water_alkalinity_mg_l_as_caco3)) {
    lines.push(t("stock.acidInputAlkalinity", { amount: roundDisplaySignificant(row.water_alkalinity_mg_l_as_caco3, 6) }));
  }
  const treated = row.estimated_treated_water_liters;
  if (Number.isFinite(treated) && treated > 0) {
    const liquid = Number.isFinite(row.estimated_product_ml);
    const amount = liquid ? row.estimated_product_ml : row.estimated_product_g;
    if (Number.isFinite(amount) && amount >= 0) {
      lines.push(t("stock.acidPerTreatedM3", { amount: roundDisplaySignificant((1000 * amount / treated), 6), unit: liquid ? "mL" : "g" }));
    }
  }
  lines.push(t("stock.acidCheckFinalPh"), t("stock.acidSafety"));
  if (row.citric_form) lines.push(t("stock.citric." + row.citric_form));
  if (row.nutrient_additions_mg_l) for (const [key, value] of Object.entries(row.nutrient_additions_mg_l)) lines.push(`${key}: ${roundDisplaySignificant(value, 5)} mg/L`);
  if (row.transfer_available === false) lines.push(t("stock.supplementalAcidReview"));
  if (row.estimated_treated_water_liters != null) lines.push(t("stock.acidTreatedVolume", { liters: roundDisplaySignificant(row.estimated_treated_water_liters, 6) }));
  if (row.alkalinity_basis === "bicarbonate_only_approximation") lines.push(t("stock.acidApproxAlkalinity"));
  return [...lines, ...acidComparisonLines(row.nutrient_comparison, t)];
}

