import { buildDoseTable } from "./nutrition_report_format.js";
import { preparationFindingLabel, stockSolubilityStatusLabel, stockSolubilityReasonLabel, stockSeverityLabel, stockSolubilitySourceBasisLabel, stockTemperatureCoverageLabel } from "../../i18n/nutrition/preparation_labels_v1.js";
import { acidAccountingQuantities, irrigationAcidLines } from "./stock_acid_report.js";
import { roundDisplaySignificant } from "../formatting.js";
import { localizeCanonicalDecimal } from "./nutrition_value_format.js";
import { buildAlignedRows } from "./nutrition_report_format.js";
import { manualECReportLines } from "./stock_ec_report.js";
import { stockMassBalanceLines } from "./stock_mass_balance_report.js";
import { stockChemistryLines } from "./stock_chemistry_report.js";

export const instructionKeys = ["stock.waterAssumption", "stock.prepare", "stock.store", "stock.dilute", "stock.smallBatch"];
export const readingSources = [
  { name: "Science in Hydroponics", url: "https://scienceinhydroponics.com/2017/09/five-things-you-should-know-when-mixing-your-own-hydroponic-liquid-nutrients.html" },
  { name: "Frontiers in Agronomy", url: "https://www.frontiersin.org/journals/agronomy/articles/10.3389/fagro.2026.1823187/full" },
];

export function findingText(finding, t) {
  const details = finding.limit_g_per_l == null ? "" : `${roundDisplaySignificant(finding.actual_g_per_l, 6)} / ${roundDisplaySignificant(finding.limit_g_per_l, 6)} g/L · ${finding.temperature_c} °C`;
  return [finding.tank, finding.materials.join(", "), preparationFindingLabel(t, finding), details].filter(Boolean).join(" · ");
}

export function stockAmount(item, amount, units) {
  return `${units.formatDoseDisplay(amount, item.name)} ${units.doseUnitDefinition(item.name).symbol}`;
}

export function stockVolumeValue(liters, units, { compact = false } = {}) {
  if (liters == null) return "";
  if (typeof liters === "string") return liters;
  const value = liters / units.getVolumeUnitDefinition().liters_per_unit;
  const formatted = units.formatVolumeValue(value, { compact });
  return Number(formatted) === 0 && value !== 0 ? value.toExponential(4) : formatted;
}

export function volume(liters, units, options) {
  return `${localizeCanonicalDecimal(stockVolumeValue(liters, units, options))} ${units.getVolumeUnitDefinition().symbol}`;
}

export function batchDose(plan, t) {
  return plan.tanks.map((tank) => `${localizeCanonicalDecimal(String(roundDisplaySignificant(tank.dose_ml, 6)))} mL ${tank.id}`).join(" + ") || t("stock.separate");
}

function appendPreparationGuidance(rows, screen, t, format) {
  if (screen.stock_preparation_guidance) {
    const guidance = screen.stock_preparation_guidance;
    rows.push([t("stock.solubilityDetail.preparationGuidance"), format(guidance.value, stockSolubilitySourceBasisLabel(t, guidance.basis)) + " · " + guidance.source]);
    rows.push([t("stock.solubilityDetail.preparationGuidanceNormalized"), format(guidance.normalized_g_per_l, "g/L")]);
    rows.push([t("stock.solubilityDetail.preparationGuidanceStatus"), t(guidance.above_recommendation == null ? "stock.preparationGuidance.unknown" : guidance.above_recommendation ? "stock.preparationGuidance.above" : "stock.preparationGuidance.within")]);
  }
}

function appendAssayAndLiquidDetails(rows, screen, t, format) {
  if (screen.npk_assay_comparison) {
    const comparison = screen.npk_assay_comparison;
    const differences = Object.entries(comparison.difference_percentage_points)
      .map(([key, value]) => `${key}: ${roundDisplaySignificant(value, 6)}`).join(" · ");
    rows.push([t("stock.solubilityDetail.npkDifference"), differences]);
    rows.push([t("stock.solubilityDetail.npkSourceOnly"), comparison.source_only.join(" · ") || "—"]);
    rows.push([t("stock.solubilityDetail.npkTargetOnly"), comparison.target_only.join(" · ") || "—"]);
  }
  if (screen.aqueous_dose) {
    const dose = screen.aqueous_dose;
    rows.push([t("stock.solubilityDetail.nominalLiquidDensity"), format(dose.nominal_density_g_per_ml, "g/mL")]);
    rows.push([t("stock.solubilityDetail.liquidMass"), format(dose.nominal_mass_g_per_l, "g/L")]);
    rows.push([t("stock.solubilityDetail.liquidTankMass"), format(dose.nominal_mass_g_in_tank, "g")]);
    rows.push([t("stock.solubilityDetail.liquidVolumePercent"), format(dose.volume_percent, "%")]);
  }
}

function appendTemperatureRangeDetails(rows, range, t, format) {
  if (!range) return;
  rows.push([t("stock.temperatureRange"), stockSolubilityStatusLabel(t, range.status) + " · " + stockTemperatureCoverageLabel(t, range.coverage)]);
  if (range.qualified_coverage) {
    rows.push([t("stock.solubilityDetail.qualifiedCoverage"), stockTemperatureCoverageLabel(t, range.qualified_coverage)]);
  }
  for (const sample of range.samples || []) {
    const detail = [format(sample.limit_g_per_l, "g/L"), stockSolubilityStatusLabel(t, sample.status)];
    if (sample.reference_headroom_g_in_tank != null) detail.push(`${t("stock.solubilityDetail.tankHeadroom")}: ${format(sample.reference_headroom_g_in_tank, "g")}`);
    if (sample.reason) detail.push(stockSolubilityReasonLabel(t, sample.reason));
    rows.push([format(sample.temperature_c, "°C"), detail.join(" · ")]);
  }
  if (range.worst_checked) rows.push([t("stock.worstTemperature"), format(range.worst_checked.temperature_c, "°C")]);
  const guidance = range.temperature_guidance;
  if (guidance) {
    rows.push([t(`stock.temperatureGuidance.${guidance.direction}`), `${format(guidance.from_temperature_c, "°C")} → ${format(guidance.checked_temperature_c, "°C")} · ${format(guidance.from_limit_g_per_l, "g/L")} → ${format(guidance.checked_limit_g_per_l, "g/L")} · ${stockSolubilitySourceBasisLabel(t, guidance.basis)} · ${guidance.source} · ${
      t("stock.temperatureGuidance.condition")}`]);
  }
}

export function stockSolubilityDetails(screen, t) {
  if (!screen) return [];
  const format = (value, unit) => value == null ? "—" : `${roundDisplaySignificant(value, 6)} ${unit}`;
  const rows = [
    [t("stock.solubilityDetail.status"), stockSolubilityStatusLabel(t, screen.status)],
    [t("stock.solubilityDetail.temperature"), format(screen.temperature_c, "°C")],
    [t("stock.solubilityDetail.concentration"), format(screen.concentration_per_l, screen.concentration_unit)],
    [t("stock.solubilityDetail.limit"), format(screen.limit_g_per_l, "g/L")],
    [t("stock.solubilityDetail.occupancy"), format(screen.reference_occupancy_percent, "%")],
    [t("stock.solubilityDetail.headroom"), format(screen.reference_headroom_g_per_l, "g/L")],
    [t("stock.solubilityDetail.product"), screen.reference_product ?? "—"],
    [t("stock.solubilityDetail.grade"), screen.reference_grade ?? "—"],
    [t("stock.solubilityDetail.basis"), screen.basis ?
      t(`stock.solubilityBasis.${screen.basis}`) : "—"],
    [t("stock.solubilityDetail.source"), screen.source ?? "—"],
  ];
  if (screen.reference_limit_kind) {
    rows.push([t("stock.solubilityDetail.kind"),
      t(`stock.solubilityKind.${screen.reference_limit_kind}`)]);
  }
  if (screen.reference_temperature_method) {
    rows.push([t("stock.solubilityDetail.method"),
      t(`stock.solubilityMethod.${screen.reference_temperature_method}`)]);
  }
  if (screen.reference_limit_g_in_tank != null) {
    rows.push([t("stock.solubilityDetail.tankLimit"), format(screen.reference_limit_g_in_tank, "g")]);
    rows.push([t("stock.solubilityDetail.tankHeadroom"), format(screen.reference_headroom_g_in_tank, "g")]);
  }
  if (screen.density_assumed_g_per_ml != null) {
    rows.push([t("stock.solubilityDetail.densityAssumption"), format(screen.density_assumed_g_per_ml, "g/mL")]);
    rows.push([t("stock.solubilityDetail.historicalWarning"), t("stock.solubilityHistoricalWarning")]);
    for (const reason of screen.historical_reference_requirements || []) {
      rows.push([t("stock.solubilityDetail.reason"), stockSolubilityReasonLabel(t, reason)]);
    }
  }
  if (screen.analogue_review) {
    rows.push([t("stock.solubilityDetail.analogueRelation"),
      t(`stock.solubilityAnalogueRelation.${screen.analogue_review.relation}`)]);
    rows.push([t("stock.solubilityDetail.analogueSourceReview"), screen.analogue_review.source_check]);
  }
  if (screen.analogue_limit_g_per_l != null) {
    rows.push([t("stock.solubilityDetail.analogue"), format(screen.analogue_limit_g_per_l, "g/L")]);
    rows.push([t("stock.solubilityDetail.analogueOccupancy"), format(screen.analogue_occupancy_percent, "%")]);
    rows.push([t("stock.solubilityDetail.analogueHeadroom"), format(screen.analogue_headroom_g_per_l, "g/L")]);
    if (screen.analogue_headroom_g_in_tank != null) rows.push([t("stock.solubilityDetail.analogueTankHeadroom"), format(screen.analogue_headroom_g_in_tank, "g")]);
  }
  if (screen.comparison_evidence) {
    const evidence = screen.comparison_evidence;
    const basis = stockSolubilitySourceBasisLabel(t, evidence.basis);
    rows.push([t("stock.solubilityDetail.comparison"), `${evidence.value} ${basis} · ${evidence.temperature_c} °C · ${evidence.source}`]);
    if (screen.comparison_limit_g_per_l != null) {
      rows.push([t("stock.solubilityDetail.comparisonNormalized"), format(screen.comparison_limit_g_per_l, "g/L")]);
      rows.push([t("stock.solubilityDetail.comparisonHeadroom"), format(screen.comparison_headroom_g_per_l, "g/L")]);
    }
  }
  if (screen.basis_review) {
    rows.push([t("stock.solubilityDetail.basisReview"), screen.basis_review.source_check]);
    rows.push([t("stock.solubilityDetail.missingSourceInputs"), screen.basis_review.missing.map(key =>
      t(`stock.solubilityMissingSource.${key}`)).join(" · ")]);
  }
  appendPreparationGuidance(rows, screen, t, format);
  appendAssayAndLiquidDetails(rows, screen, t, format);
  if (screen.unqualified_source_value != null) {
    const basis = stockSolubilitySourceBasisLabel(t, screen.reference_source_basis);
    rows.push([t("stock.solubilityDetail.unqualified"), format(screen.unqualified_source_value, basis)]);
  }
  if (screen.reference_source_points?.length) {
    rows.push([t("stock.solubilityDetail.sourcePoints"), screen.reference_source_points.map(([temp, value]) => `${temp} °C: ${value}`).join(" · ") + " (" + stockSolubilitySourceBasisLabel(t, screen.reference_source_basis) + ")"]);
  }
  if (screen.reason) rows.push([t("stock.solubilityDetail.reason"), stockSolubilityReasonLabel(t, screen.reason)]);
  if (screen.reference_notes) rows.push([t("stock.solubilityDetail.notes"), screen.reference_notes]);
  appendTemperatureRangeDetails(rows, screen.temperature_range, t, format);
  return rows;
}

function stockPerCubicMeter(value) {
  return value >= 1 ? `${roundDisplaySignificant(value, 6)} L/m³` : `${roundDisplaySignificant((value * 1000), 6)} mL/m³`;
}

export function stockPreparationRows(tank, t) {
  const rows = [[t("stock.concentrateEc"), t("stock.concentrateEcUnavailable")]];
  if (tank.dose_l_per_final_m3 != null) rows.push([t("stock.perFinalM3"), stockPerCubicMeter(tank.dose_l_per_final_m3)]);
  if (tank.dose_l_per_carrier_m3 != null) rows.push([t("stock.perCarrierM3"), stockPerCubicMeter(tank.dose_l_per_carrier_m3)]);
  if (tank.capacity_final_m3 != null) rows.push([t("stock.stockYieldM3"), `${roundDisplaySignificant(tank.capacity_final_m3, 6)} m³`]);
  if (tank.actual_liters != null) rows.push([t("stock.preparedActual"), `${tank.actual_liters} L`]);
  if (tank.available_liters != null) rows.push([t("stock.preparedAvailable"), `${tank.available_liters} L`]);
  return rows;
}

function finalSolutionLines(solution, t) {
  if (!solution) return [];
  const ec = solution.ec;
  const lines = [];
  const estimates = Object.entries(ec?.ec_mS_per_cm || {})
    .filter(([temp, value]) => temp.trim() && Number.isFinite(Number(temp)) && Number.isFinite(value) && value >= 0)
    .map(([temp, value]) => Number(temp) + " °C · " + roundDisplaySignificant(value, 6) + " mS/cm");
  lines.push(t("stock.estimatedFinalEc") + " · " + (estimates.join(" / ") || "—"));
  if (solution.water_calculation_provisional) lines.push(t("stock.provisionalEc"));
  if (ec?.coverage?.ignored_ions?.length) lines.push(t("stock.omittedEc") + " · " + ec.coverage.ignored_ions.join(", "));
  for (const warning of ec?.warnings || []) lines.push(String(warning));
  lines.push(t("stock.verifyMixedEc"));
  const elements = Object.entries(solution.elements_mg_per_l || {});
  if (elements.length) {
    lines.push(t("stock.finalConcentrations") + " (mg/L) · " + elements.map(([name, value]) =>
      name + " " + (Number.isFinite(value) ? roundDisplaySignificant(value, 6) : "—")).join(" · "));
  }
  return lines;
}

export function preparationSummaryLines(plan, t) {
  const prep = plan.delivery?.preparation;
  if (!plan.complete) return stockMassBalanceLines(plan, t);
  if (!prep) return [...finalSolutionLines(plan.final_solution, t), ...stockMassBalanceLines(plan, t)];
  const lines = [
    ["carrier_water_l_per_final_m3", "stock.carrierPerFinalM3"],
    ["stock_l_per_final_m3", "stock.stockPerFinalM3"],
    ["direct_liquid_l_per_final_m3", "stock.separateLiquidPerFinalM3"],
  ].map(([key, label]) => {
    const value = prep[key];
    return t(label) + ": " + (Number.isFinite(value) && value >= 0 ? roundDisplaySignificant(value, 6) + " L/m³" : "—");
  });
  if (prep.limiting_stock_final_m3 != null) lines.push(`${t("stock.limitingYieldM3")}: ${roundDisplaySignificant(prep.limiting_stock_final_m3, 6)} m³`);
  lines.push(...finalSolutionLines(plan.final_solution, t), ...stockMassBalanceLines(plan, t), ...manualECReportLines(plan, t), ...irrigationAcidLines(plan, t));
  if (plan.delivery.manual_ph) {
    lines.push(t("stock.manualPhBefore"));
    for (const [tank, reading] of Object.entries(plan.delivery.manual_ph)) {
      const advice = reading.water_treatment;
      if (advice?.status === "unavailable") lines.push(`${tank} · ${advice.chemical}: ${t("stock.acidCompare.unavailable")} · ${advice.reason}`);
      else if (advice) lines.push(`${tank} · ${advice.chemical}: ${roundDisplaySignificant(advice.estimated_product_ml, 5)} mL · ${advice.element} ${roundDisplaySignificant(advice.estimated_final_mg_l, 5)} mg/L · ${t("stock.acidAdviceBasis")}${advice.accounted_in_stock ? " · " + t("stock.acidEmbedded") : ""}`);
      const temperature = reading.temperature_c == null ? "" : ` (${reading.temperature_c} °C)`;
      lines.push(`${tank} · ${t("stock.manualPhAfter")}: ${reading.measured_ph ?? "—"}${temperature}`);
    }
    const balance = plan.final_solution?.contribution_balance;
    for (const [product, row] of Object.entries(balance?.material_sources || {})) {
      if (row.role !== "ph_adjuster") continue;
      const amounts = Object.entries(row.contribution_mg_per_l).filter(([, value]) => value > 0);
      lines.push(`${product} · ${t("stock.adjusterFinal")}: ${amounts.map(([key, value]) => `${key} ${roundDisplaySignificant(value, 5)} mg/L`).join(", ")}`);
    }
  }
  const accounting = plan.delivery?.acid_accounting;
  if (accounting) {
    lines.push(t("stock.acidAccounting"));
    for (const row of accounting.rows) {
      const quantities = acidAccountingQuantities(row, t);
      lines.push(`${row.name || row.scope + " · " + row.chemical} · ${t("stock.acidAccounting." + row.status)}${quantities}`);
    }
    lines.push(t("stock.acidSafety"), t("stock.acidEcLimit"));
  }
  return lines;
}

export function separateItems(plan) {
  return plan.ingredients.filter(item => item.assignment === "separate" && (item.separate_delivery_ml ?? item.recipe_amount) > 0);
}

export function buildStockClipboardText(plan, t, units) {
  if (!plan?.exportable) return "";
  const lines = [t("stock.title"), t("stock.context", { volume: volume(plan.liters, units) })];
  for (const tank of plan.tanks) {
    lines.push("", t("stock.tankTitle", { tank: tank.id, volume: volume(tank.liters, units), factor: tank.factor }));
    lines.push(...buildAlignedRows(null, [
      [t("stock.doseLabel"), `${roundDisplaySignificant(tank.dose_ml_per_l, 6)} mL/L`],
      [t("stock.capacityLabel"), volume(tank.capacity_liters, units)],
      ...stockPreparationRows(tank, t),
    ], [1]));
    if (tank.preparation_water_density_kg_per_l != null) {
      lines.push(`${t("stock.preparationWaterDensity")}: ${roundDisplaySignificant(tank.preparation_water_density_kg_per_l, 6)} kg/L`);
    }
    lines.push("", ...buildDoseTable(
      tank.ingredients.map(({ name, stock_amount }) => ({ name, grams: stock_amount })), { t, units },
    ));
    for (const item of tank.ingredients) {
      if (!item.solubility) continue;
      lines.push("", item.name, ...stockSolubilityDetails(item.solubility, t).map(([label, value]) => `${label}: ${value}`));
    }
  }
  lines.push("", t("stock.batchDose", { dose: batchDose(plan, t), volume: volume(plan.liters, units) }), ...preparationSummaryLines(plan, t));
  const separate = separateItems(plan);
  if (separate.length) {
    lines.push("", t("stock.separate"), ...buildDoseTable(
      separate.map(item => ({ name: item.name, grams: item.separate_delivery_ml ?? item.recipe_amount })), { t, units },
    ));
  }
  if (plan.delivery?.temperature_policy === "fixed_25") lines.push("", t("stock.prepareAt25"));
  if (plan.mode !== "direct") {
    lines.push("", t("stock.instructions"), ...instructionKeys.map((key) => `- ${
      t(key)}`), "",
      t("stock.guidance"));
  }
  if (plan.findings.length) {
    lines.push("", t("stock.checks"));
    plan.findings.forEach((item) => lines.push(
      "", `${stockSeverityLabel(t, item.severity)}${item.tank ? `: ${item.tank}` : ""}`,
      ...item.materials.map((name) => `- ${name}`), preparationFindingLabel(t, item),
    ));
  }
  const chemistry = plan.precipitation_chemistry?.recipe_linked;
  if (chemistry) {
    lines.push("", t("stock.chemistryTitle"));
    for (const [name, report] of [
      [t("stock.carrierTemperature"), chemistry.carrier],
      ...Object.entries(chemistry.tanks || {}),
      [t("stock.finalTemperature"), chemistry.fully_mixed_final],
    ]) lines.push(name, ...stockChemistryLines(report, t));
    lines.push(t("stock.chemistryLocal"));
    for (const [name, report] of Object.entries(plan.precipitation_chemistry?.points || {})) {
      lines.push(`${t("stock.explicitPoint")}: ${name}`, ...stockChemistryLines(report, t));
    }
  }
  lines.push("", t("stock.reading"), ...readingSources.map(({ name, url }) => `${name}: ${url}`));
  return lines.join("\n");
}
