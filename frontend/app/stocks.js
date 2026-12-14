import { downloadFarmerText } from "./farmer_report.js";
import { renderTankPreparationVisual } from "./industrial_visuals.js";
import { acidAccountingQuantities, irrigationAcidLines, appendAcidTransfer, createAcidReceiptView, renderStockAcidControls } from "./stock_acid_view.js";
import { qs, qsa } from "./dom.js";
import { installCompactAcidFields } from "./acid_compact_editor.js";
import { buildAlignedRows, buildDoseTable, numericDraft } from "./formatting.js";
import { createLatestRequestGate } from "../request_gate.js";
import { renderStockRoleAndInventory, manualECReportLines, renderManualECObservations } from "./stock_inventory_view.js";
import { createInjectionDraftView } from "./injection_draft_view.js";
import { createSensorMonitorView } from "./sensor_monitor_view.js";
import { mountIndustrialOverview } from "./industrial_overview.js";
import { stockMassBalanceLines } from "./stock_mass_balance_view.js";
import { stockChemistryLines, renderExplicitChemistryPoints, explicitChemistryPointsValid, stockNumericDraftValid, temperatureFields, chemistryFields } from "./stock_explicit_chemistry_view.js";

export { stockChemistryLines } from "./stock_explicit_chemistry_view.js";

const liquidTemperatureWords = {
  en: ["Solubility assessment method","25 °C calculation reference","Actual temperature range","The model screens at 25 °C, not a measured irrigation or root-zone temperature. Temperature changes may affect solubility and precipitation.","Enter measured temperatures and the expected minimum and maximum to check the available reference range. This is not proof that a mixture cannot precipitate.","Inlet irrigation water (before fertilizer)","Final nutrient solution (after mixing)","Measured temperature (°C)","Expected minimum (°C)","Expected maximum (°C)","Optional: enter measured temperatures only. Leave unknown values blank."],
  fa: ["روش بررسی حلالیت کودها","دمای مرجع ۲۵ درجه سانتی‌گراد","بررسی حلالیت در بازه دمای واقعی","محاسبه حلالیت بر مبنای ۲۵ درجه انجام می‌شود؛ این عدد دمای اندازه‌گیری‌شده یا دمای مطلوب آبیاری نیست. تغییر دما می‌تواند بر حلالیت و رسوب اثر بگذارد.","دمای اندازه‌گیری‌شده و کمینه و بیشینه مورد انتظار را وارد کنید تا بازه موجود در منابع بررسی شود. این بررسی تضمین نبود رسوب در مخلوط نیست.","آب ورودی آبیاری (قبل از افزودن کود)","محلول غذایی نهایی (پس از اختلاط)","دمای اندازه‌گیری‌شده (درجه سانتی‌گراد)","کمترین دمای مورد انتظار (درجه سانتی‌گراد)","بیشترین دمای مورد انتظار (درجه سانتی‌گراد)","اختیاری: فقط دمای اندازه‌گیری‌شده را ثبت کنید. اگر نمی‌دانید، خالی بگذارید."],
  de: ["Methode zur Löslichkeitsprüfung","25 °C Rechenreferenz","Tatsächlicher Temperaturbereich","Die Prüfung erfolgt bei 25 °C, nicht bei einer gemessenen Bewässerungs- oder Wurzeltemperatur. Temperaturänderungen können Löslichkeit und Ausfällung beeinflussen.","Messwert und erwartetes Minimum und Maximum eingeben, um den verfügbaren Referenzbereich zu prüfen. Keine Garantie gegen Ausfällungen.","Bewässerungswasser vor Düngergabe","Nährlösung nach dem Mischen","Gemessene Temperatur (°C)","Erwartetes Minimum (°C)","Erwartetes Maximum (°C)","Optional: Nur gemessene Temperaturen eintragen. Unbekannte Werte leer lassen."],
  es: ["Método de evaluación de solubilidad","Referencia de cálculo de 25 °C","Intervalo real de temperaturas","La evaluación usa 25 °C, no una temperatura medida de riego o de raíces. Los cambios de temperatura pueden afectar a la solubilidad y la precipitación.","Introduzca la temperatura medida y los límites previstos para comprobar el intervalo de referencia disponible. No garantiza ausencia de precipitación.","Agua de riego antes del fertilizante","Solución nutritiva después de mezclar","Temperatura medida (°C)","Mínima prevista (°C)","Máxima prevista (°C)","Opcional: introduzca solo temperaturas medidas. Deje en blanco los valores desconocidos."],
  nl: ["Methode voor oplosbaarheidscontrole","Rekenreferentie van 25 °C","Werkelijk temperatuurbereik","De controle gebruikt 25 °C, niet een gemeten irrigatie- of worteltemperatuur. Temperatuurveranderingen kunnen oplosbaarheid en neerslag beïnvloeden.","Vul de gemeten temperatuur en het verwachte minimum en maximum in om het beschikbare referentiebereik te toetsen. Geen garantie tegen neerslag.","Irrigatiewater vóór toevoeging van meststof","Voedingsoplossing na mengen","Gemeten temperatuur (°C)","Verwacht minimum (°C)","Verwacht maximum (°C)","Optioneel: vul alleen gemeten temperaturen in. Laat onbekende waarden leeg."],
  zh: ["溶解度评估方法","25 °C 计算参考温度","实际温度范围","以25 °C为计算参考，并非实测灌溉水温或根区温度。温度变化可能影响溶解度和沉淀。","输入实测温度及预计最低和最高温度，以核查可用参考范围。不能保证混合液无沉淀。","施肥前的灌溉进水","混合后的最终营养液","实测温度（°C）","预计最低温度（°C）","预计最高温度（°C）","可选：仅填写实测温度，未知值留空。"],
};
const tankIds = "ABCDEFGHIJKL".split("");
const instructionKeys = ["stock.waterAssumption", "stock.prepare", "stock.store", "stock.dilute", "stock.smallBatch"];
const readingSources = [
  { name: "Science in Hydroponics", url: "https://scienceinhydroponics.com/2017/09/five-things-you-should-know-when-mixing-your-own-hydroponic-liquid-nutrients.html" },
  { name: "Frontiers in Agronomy", url: "https://www.frontiersin.org/journals/agronomy/articles/10.3389/fagro.2026.1823187/full" },
];

function defaultStockSettings() {
  return { schema_version: 2, temperature_policy: "research_range", tanks: { A: { liters: 1, factor: 100 }, B: { liters: 1, factor: 100 } }, assignments: {}, material_fingerprints: {} };
}

function findingMessage(finding, t) {
  return finding.code === "pair_risk"
    ? finding.risks.map((risk) => t(`stock.risk.${risk}`)).join(" ") : t(`stock.finding.${finding.code}`);
}

function findingText(finding, t) {
  const details = finding.limit_g_per_l == null ? "" : `${Number(finding.actual_g_per_l.toPrecision(6))} / ${Number(finding.limit_g_per_l.toPrecision(6))} g/L · ${finding.temperature_c} °C`;
  return [finding.tank, finding.materials.join(", "), findingMessage(finding, t), details].filter(Boolean).join(" · ");
}

function stockAmount(item, amount, units) {
  return `${units.formatDoseDisplay(amount, item.name)} ${units.doseUnitDefinition(item.name).symbol}`;
}

function stockVolumeValue(liters, units) {
  if (liters == null) return "";
  if (typeof liters === "string") return liters;
  const value = liters / units.getVolumeUnitDefinition().liters_per_unit;
  const formatted = units.formatVolumeValue(value);
  return Number(formatted) === 0 && value !== 0 ? value.toExponential(4) : formatted;
}

function volume(liters, units) {
  return `${stockVolumeValue(liters, units)} ${units.getVolumeUnitDefinition().symbol}`;
}

function batchDose(plan, t) {
  return plan.tanks.map((tank) => `${Number(tank.dose_ml.toPrecision(6))} mL ${tank.id}`).join(" + ") || t("stock.separate");
}

function appendPreparationGuidance(rows, screen, t, format) {
  if (screen.stock_preparation_guidance) {
    const guidance = screen.stock_preparation_guidance;
    rows.push([t("stock.solubilityDetail.preparationGuidance"), format(guidance.value, t(`stock.solubilitySourceBasis.${guidance.basis}`)) + " · " + guidance.source]);
    rows.push([t("stock.solubilityDetail.preparationGuidanceNormalized"), format(guidance.normalized_g_per_l, "g/L")]);
    rows.push([t("stock.solubilityDetail.preparationGuidanceStatus"), t(guidance.above_recommendation == null ? "stock.preparationGuidance.unknown" : guidance.above_recommendation ? "stock.preparationGuidance.above" : "stock.preparationGuidance.within")]);
  }
}

function appendAssayAndLiquidDetails(rows, screen, t, format) {
  if (screen.npk_assay_comparison) {
    const comparison = screen.npk_assay_comparison;
    const differences = Object.entries(comparison.difference_percentage_points)
      .map(([key, value]) => `${key}: ${Number(value.toPrecision(6))}`).join(" · ");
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
  rows.push([t("stock.temperatureRange"), t(`stock.solubility.${range.status}`) + " · " + t(`stock.temperatureCoverage.${range.coverage}`)]);
  if (range.qualified_coverage) {
    rows.push([t("stock.solubilityDetail.qualifiedCoverage"), t(`stock.temperatureCoverage.${range.qualified_coverage}`)]);
  }
  for (const sample of range.samples || []) {
    const detail = [format(sample.limit_g_per_l, "g/L"), t(`stock.solubility.${sample.status}`)];
    if (sample.reference_headroom_g_in_tank != null) detail.push(`${t("stock.solubilityDetail.tankHeadroom")}: ${format(sample.reference_headroom_g_in_tank, "g")}`);
    if (sample.reason) detail.push(t(`stock.solubilityReason.${sample.reason}`));
    rows.push([format(sample.temperature_c, "°C"), detail.join(" · ")]);
  }
  if (range.worst_checked) rows.push([t("stock.worstTemperature"), format(range.worst_checked.temperature_c, "°C")]);
  const guidance = range.temperature_guidance;
  if (guidance) {
    rows.push([t(`stock.temperatureGuidance.${guidance.direction}`), `${format(guidance.from_temperature_c, "°C")} → ${format(guidance.checked_temperature_c, "°C")} · ${format(guidance.from_limit_g_per_l, "g/L")} → ${format(guidance.checked_limit_g_per_l, "g/L")} · ${t(`stock.solubilitySourceBasis.${guidance.basis}`)} · ${guidance.source} · ${t("stock.temperatureGuidance.condition")}`]);
  }
}

export function stockSolubilityDetails(screen, t) {
  if (!screen) return [];
  const format = (value, unit) => value == null ? "—" : `${Number(value.toPrecision(6))} ${unit}`;
  const rows = [
    [t("stock.solubilityDetail.status"), t(`stock.solubility.${screen.status}`)],
    [t("stock.solubilityDetail.temperature"), format(screen.temperature_c, "°C")],
    [t("stock.solubilityDetail.concentration"), format(screen.concentration_per_l, screen.concentration_unit)],
    [t("stock.solubilityDetail.limit"), format(screen.limit_g_per_l, "g/L")],
    [t("stock.solubilityDetail.occupancy"), format(screen.reference_occupancy_percent, "%")],
    [t("stock.solubilityDetail.headroom"), format(screen.reference_headroom_g_per_l, "g/L")],
    [t("stock.solubilityDetail.product"), screen.reference_product ?? "—"],
    [t("stock.solubilityDetail.grade"), screen.reference_grade ?? "—"],
    [t("stock.solubilityDetail.basis"), screen.basis ? t(`stock.solubilityBasis.${screen.basis}`) : "—"],
    [t("stock.solubilityDetail.source"), screen.source ?? "—"],
  ];
  if (screen.reference_limit_kind) {
    rows.push([t("stock.solubilityDetail.kind"), t(`stock.solubilityKind.${screen.reference_limit_kind}`)]);
  }
  if (screen.reference_temperature_method) {
    rows.push([t("stock.solubilityDetail.method"), t(`stock.solubilityMethod.${screen.reference_temperature_method}`)]);
  }
  if (screen.reference_limit_g_in_tank != null) {
    rows.push([t("stock.solubilityDetail.tankLimit"), format(screen.reference_limit_g_in_tank, "g")]);
    rows.push([t("stock.solubilityDetail.tankHeadroom"), format(screen.reference_headroom_g_in_tank, "g")]);
  }
  if (screen.density_assumed_g_per_ml != null) {
    rows.push([t("stock.solubilityDetail.densityAssumption"), format(screen.density_assumed_g_per_ml, "g/mL")]);
    rows.push([t("stock.solubilityDetail.historicalWarning"), t("stock.solubilityHistoricalWarning")]);
    for (const reason of screen.historical_reference_requirements || []) {
      rows.push([t("stock.solubilityDetail.reason"), t(`stock.solubilityReason.${reason}`)]);
    }
  }
  if (screen.analogue_review) {
    rows.push([t("stock.solubilityDetail.analogueRelation"), t(`stock.solubilityAnalogueRelation.${screen.analogue_review.relation}`)]);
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
    const basis = t(`stock.solubilitySourceBasis.${evidence.basis}`);
    rows.push([t("stock.solubilityDetail.comparison"), `${evidence.value} ${basis} · ${evidence.temperature_c} °C · ${evidence.source}`]);
    if (screen.comparison_limit_g_per_l != null) {
      rows.push([t("stock.solubilityDetail.comparisonNormalized"), format(screen.comparison_limit_g_per_l, "g/L")]);
      rows.push([t("stock.solubilityDetail.comparisonHeadroom"), format(screen.comparison_headroom_g_per_l, "g/L")]);
    }
  }
  if (screen.basis_review) {
    rows.push([t("stock.solubilityDetail.basisReview"), screen.basis_review.source_check]);
    rows.push([t("stock.solubilityDetail.missingSourceInputs"), screen.basis_review.missing.map(key => t(`stock.solubilityMissingSource.${key}`)).join(" · ")]);
  }
  appendPreparationGuidance(rows, screen, t, format);
  appendAssayAndLiquidDetails(rows, screen, t, format);
  if (screen.unqualified_source_value != null) {
    const basis = t(`stock.solubilitySourceBasis.${screen.reference_source_basis}`);
    rows.push([t("stock.solubilityDetail.unqualified"), format(screen.unqualified_source_value, basis)]);
  }
  if (screen.reference_source_points?.length) {
    rows.push([t("stock.solubilityDetail.sourcePoints"), screen.reference_source_points.map(([temp, value]) => `${temp} °C: ${value}`).join(" · ") + " (" + t(`stock.solubilitySourceBasis.${screen.reference_source_basis}`) + ")"]);
  }
  if (screen.reason) rows.push([t("stock.solubilityDetail.reason"), t(`stock.solubilityReason.${screen.reason}`)]);
  if (screen.reference_notes) rows.push([t("stock.solubilityDetail.notes"), screen.reference_notes]);
  appendTemperatureRangeDetails(rows, screen.temperature_range, t, format);
  return rows;
}

function stockPerCubicMeter(value) {
  return value >= 1 ? `${Number(value.toPrecision(6))} L/m³` : `${Number((value * 1000).toPrecision(6))} mL/m³`;
}

function stockPreparationRows(tank, t) {
  const rows = [[t("stock.concentrateEc"), t("stock.concentrateEcUnavailable")]];
  if (tank.dose_l_per_final_m3 != null) rows.push([t("stock.perFinalM3"), stockPerCubicMeter(tank.dose_l_per_final_m3)]);
  if (tank.dose_l_per_carrier_m3 != null) rows.push([t("stock.perCarrierM3"), stockPerCubicMeter(tank.dose_l_per_carrier_m3)]);
  if (tank.capacity_final_m3 != null) rows.push([t("stock.stockYieldM3"), `${Number(tank.capacity_final_m3.toPrecision(6))} m³`]);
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
    .map(([temp, value]) => Number(temp) + " °C · " + Number(value.toPrecision(6)) + " mS/cm");
  lines.push(t("stock.estimatedFinalEc") + " · " + (estimates.join(" / ") || "—"));
  if (solution.water_calculation_provisional) lines.push(t("stock.provisionalEc"));
  if (ec?.coverage?.ignored_ions?.length) lines.push(t("stock.omittedEc") + " · " + ec.coverage.ignored_ions.join(", "));
  for (const warning of ec?.warnings || []) lines.push(String(warning));
  lines.push(t("stock.verifyMixedEc"));
  const elements = Object.entries(solution.elements_mg_per_l || {});
  if (elements.length) {
    lines.push(t("stock.finalConcentrations") + " (mg/L) · " + elements.map(([name, value]) =>
      name + " " + (Number.isFinite(value) ? Number(value.toPrecision(6)) : "—")).join(" · "));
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
    return t(label) + ": " + (Number.isFinite(value) && value >= 0 ? Number(value.toPrecision(6)) + " L/m³" : "—");
  });
  if (prep.limiting_stock_final_m3 != null) lines.push(`${t("stock.limitingYieldM3")}: ${Number(prep.limiting_stock_final_m3.toPrecision(6))} m³`);
  lines.push(...finalSolutionLines(plan.final_solution, t), ...stockMassBalanceLines(plan, t), ...manualECReportLines(plan, t), ...irrigationAcidLines(plan, t));
  if (plan.delivery.manual_ph) {
    lines.push(t("stock.manualPhBefore"));
    for (const [tank, reading] of Object.entries(plan.delivery.manual_ph)) {
      const advice = reading.water_treatment;
      if (advice?.status === "unavailable") lines.push(`${tank} · ${advice.chemical}: ${t("stock.acidCompare.unavailable")} · ${advice.reason}`);
      else if (advice) lines.push(`${tank} · ${advice.chemical}: ${Number(advice.estimated_product_ml.toPrecision(5))} mL · ${advice.element} ${Number(advice.estimated_final_mg_l.toPrecision(5))} mg/L · ${t("stock.acidAdviceBasis")}${advice.accounted_in_stock ? " · " + t("stock.acidEmbedded") : ""}`);
      const temperature = reading.temperature_c == null ? "" : ` (${reading.temperature_c} °C)`;
      lines.push(`${tank} · ${t("stock.manualPhAfter")}: ${reading.measured_ph ?? "—"}${temperature}`);
    }
    const balance = plan.final_solution?.contribution_balance;
    for (const [product, row] of Object.entries(balance?.material_sources || {})) {
      if (row.role !== "ph_adjuster") continue;
      const amounts = Object.entries(row.contribution_mg_per_l).filter(([, value]) => value > 0);
      lines.push(`${product} · ${t("stock.adjusterFinal")}: ${amounts.map(([key, value]) => `${key} ${Number(value.toPrecision(5))} mg/L`).join(", ")}`);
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

function separateItems(plan) {
  return plan.ingredients.filter(item => item.assignment === "separate" && (item.separate_delivery_ml ?? item.recipe_amount) > 0);
}

export function buildStockClipboardText(plan, t, units) {
  if (!plan?.exportable) return "";
  const lines = [t("stock.title"), t("stock.context", { volume: volume(plan.liters, units) })];
  if (plan.delivery?.final_flow_l_per_h != null) {
    lines.push(`${t("stock.finalFlow")}: ${plan.delivery.final_flow_l_per_h}`, `${t("stock.duration")}: ${plan.delivery.duration_h} h`);
  }
  for (const tank of plan.tanks) {
    lines.push("", t("stock.tankTitle", { tank: tank.id, volume: volume(tank.liters, units), factor: tank.factor }));
    lines.push(...buildAlignedRows(null, [
      [t("stock.doseLabel"), `${Number(tank.dose_ml_per_l.toPrecision(6))} mL/L`],
      [t("stock.capacityLabel"), volume(tank.capacity_liters, units)],
      ...stockPreparationRows(tank, t),
    ], [1]));
    if (tank.preparation_water_density_kg_per_l != null) {
      lines.push(`${t("stock.preparationWaterDensity")}: ${Number(tank.preparation_water_density_kg_per_l.toPrecision(6))} kg/L`);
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
    lines.push("", t("stock.instructions"), ...instructionKeys.map((key) => `- ${t(key)}`), "", t("stock.guidance"));
  }
  if (plan.findings.length) {
    lines.push("", t("stock.checks"));
    plan.findings.forEach((item) => lines.push(
      "", `${t(`stock.${item.severity}`)}${item.tank ? `: ${item.tank}` : ""}`,
      ...item.materials.map((name) => `- ${name}`), findingMessage(item, t),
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

function textElement(tag, text, className = "") {
  const element = document.createElement(tag);
  element.textContent = text;
  element.className = className;
  return element;
}

function injectionInput(labelText, id, onInput, initial = null) {
  const label = textElement("label", labelText + " ");
  const input = document.createElement("input");
  input.type = "text";
  input.inputMode = "decimal";
  input.className = "input-field";
  input.id = id;
  input.value = initial ?? "";
  input.addEventListener("input", () => onInput(numericDraft(input.value)));
  label.append(input);
  return label;
}

export function createStocksController({ api, i18n, units, notifications, getRecipe, getWater, getTargets = () => null, onApplyAcidDoses, onReviewAcidReport, onDisplayResult, onSettingsChange, onClose, onNavigate }) {
  const t = (key, params, options) => i18n.t(key, params, options);
  let acidBank;
  const requests = createLatestRequestGate();
  const injectionRequests = createLatestRequestGate();
  const injectionPanel = document.createElement("details");
  injectionPanel.id = "stockInjectionPanel";
  const panel = qs("#stockSolutionPanel");
  const calculatorMode = qs("#calculatorMode");
  const status = qs("#stockStatus");
  const volumeInput = qs("#stockVolume");
  const factorInput = qs("#stockFactor");
  const independentInput = qs("#stockIndependent");
  const copyButton = qs("#copyStocks");
  const printButton = qs("#printStocks");
  const updateButton = qs("#updateStocks");
  const suggestButton = qs("#suggestStocks");
  const addCButton = qs("#addStockC");
  const modeControl = document.createElement("select");
  const countControl = document.createElement("select");
  modeControl.id = "stockDeliveryMode";
  countControl.id = "stockTankCount";
  const flowControl = document.createElement("input");
  const modeLabel = document.createElement("label");
  const countLabel = document.createElement("label");
  const flowLabel = document.createElement("label");
  const deliveryControls = document.createElement("div");
  const temperatureControls = document.createElement("div");
  const acidControls = document.createElement("div");
  const preparationAcidControls = document.createElement("div");
  const temperatureEvidenceControls = document.createElement("div");
  for (const controls of [deliveryControls, temperatureControls, acidControls, preparationAcidControls, temperatureEvidenceControls]) controls.className = "stock-form-section";
  let settings = defaultStockSettings();
  let plan = null;
  let current = false;
  let hasSettings = false;
  let freshStockSetup = true;
  let opened = false;
  let active = false;
  let batchRefreshPending = false;
  let chemistryEnabled = true;
  const chemistryToggle = document.createElement("input");
  chemistryToggle.type = "checkbox";
  chemistryToggle.id = "stockChemistryEnabled";
  chemistryToggle.checked = true;
  const chemistryToggleLabel = document.createElement("label");
  const previewPanel = document.createElement("section");
  previewPanel.id = "stockSeparationPreview";
  let industrialOverview;
  const sensorMonitor = createSensorMonitorView({ api, textElement, t, getLocale: i18n.getLocale, onObservation: result => industrialOverview?.updateObservation(result) });
  const acidReceiptView = createAcidReceiptView({ api, t, textElement, getRecipe, getPlan: () => plan, isCurrent: () => current, requests, getChemistryEnabled: () => chemistryEnabled });
  const renderInjectionControls = createInjectionDraftView({ api, t, notifications, injectionPanel, injectionRequests,
    getPlan: () => plan, isCurrent: () => current, getRecipe, getSettings: () => settings,
    getChemistryEnabled: () => chemistryEnabled, getConfirmedAcidReceipt: acidReceiptView.confirmed, onReviewAcidReport, textElement, injectionInput });

  function displayResult() {
    onDisplayResult(opened && active && current && plan?.complete ? plan.final_solution : null);
  }

  function invalidate() {
    document.getElementById("stockPrintableSheet")?.remove();
    requests.invalidate();
    injectionRequests.invalidate();
    injectionPanel.replaceChildren();
    previewPanel.replaceChildren();
    current = false;
    industrialOverview?.updatePlan(null);
    acidReceiptView.clear();
    printButton.disabled = copyButton.disabled = true;
    qs("#stockOutput").hidden = true;
    qsa("#stockIngredients tbody tr td:last-child").forEach((cell) => { cell.textContent = "—"; });
    if (opened) status.textContent = t("stock.stale");
    displayResult();
  }

  function validDraft() {
    return stockNumericDraftValid(settings) && explicitChemistryPointsValid(settings.chemistry_points);
  }

  function changed() {
    freshStockSetup = false;
    hasSettings = true;
    invalidate();
    onSettingsChange({ valid: validDraft() });
  }

  function allocationControl(labelText, evidence, update) {
    const label = textElement("label", `${labelText} · ${t("stock.chemistryAllocation")}`);
    const select = document.createElement("select");
    select.className = "input-field";
    for (const [value, key] of [["screen", "screen"], ["selected", "selected"], ["all_supported", "all"]]) {
      const option = textElement("option", t(`stock.chemistryAllocation.${key}`));
      option.value = value;
      select.append(option);
    }
    select.value = evidence?.allocate_solids ? evidence.phase_scope || "selected" : "screen";
    select.addEventListener("change", () => {
      update({ allocate_solids: select.value !== "screen", phase_scope: select.value === "all_supported" ? "all_supported" : "selected" });
      changed();
    });
    label.append(select);
    return label;
  }

  function renderLiquidControls(variableTemperature, liquidTemperatureFields) {
    const locale=i18n.getLocale();
    const w=liquidTemperatureWords[locale]||liquidTemperatureWords.en;
    const policyLabel = textElement("label", w[0]);
    const policy = document.createElement("select");
    policy.add(new window.Option(w[1], "fixed_25"));
    policy.add(new window.Option(w[2], "research_range"));
    policy.dataset.acidEditorKey = "temperature_policy";
    policy.dataset.compactTitle = w[0];
    policy.value = variableTemperature ? "research_range" : "fixed_25";
    policy.dataset.stockTemperaturePolicy = "";
    policy.addEventListener("change", () => {
      settings.temperature_policy = policy.value;
      changed();
      renderSettings();
    });
    policyLabel.append(policy);
    chemistryToggle.checked = chemistryEnabled;
    chemistryToggleLabel.replaceChildren(chemistryToggle, document.createTextNode(" " + t("stock.chemistryEnabled")));
    temperatureControls.replaceChildren(policyLabel);
    temperatureEvidenceControls.replaceChildren(chemistryToggleLabel);
    temperatureControls.append(textElement("p", variableTemperature ? w[4] : w[3], "hint"));
    temperatureControls.append(textElement("p", w[10], "hint"));
    for (const [scope, labelKey] of [["carrier_temperature", "stock.carrierTemperature"], ["final_temperature", "stock.finalTemperature"]]) {
      const fields = scope === "carrier_temperature" ? chemistryFields.filter(([key]) => key !== "measured_ph") : chemistryFields;
      const section = document.createElement("fieldset");
      section.className = "stock-liquid-fields";
      section.append(textElement("legend", scope === "carrier_temperature" ? w[5] : w[6]));
      const advanced = document.createElement("fieldset");
      advanced.className = "stock-liquid-fields";
      advanced.append(textElement("legend", t(labelKey)));
      for (const [key, translation] of [...liquidTemperatureFields, ...fields]) {
        const label = textElement("label", t(translation));
        const input = document.createElement("input");
        input.type = "text";
        input.className = "input-field";
        input.inputMode = "decimal";
        input.dataset.liquidScope = scope;
        input.dataset.liquidField = key;
        const isChemistry = fields.some(([name]) => name === key);
        if (!isChemistry) {
          const title = w[key === "temperature_min_c" ? 8 : key === "temperature_max_c" ? 9 : 7];
          label.textContent = title;
          input.dataset.acidEditorKey = key;
          input.dataset.compactTitle = title;
        }
        input.value = (isChemistry ? settings[scope]?.chemistry_evidence?.[key] : settings[scope]?.[key]) ?? "";
        input.placeholder = "";
        input.addEventListener("input", () => {
          const value = numericDraft(input.value);
          const existing = settings[scope] || {};
          settings[scope] = isChemistry
            ? { ...existing, chemistry_evidence: { ...existing.chemistry_evidence, [key]: value } }
            : { ...existing, [key]: value };
          changed();
        });
        label.append(input);
        (isChemistry ? advanced : section).append(label);
      }
      advanced.append(allocationControl(t(labelKey), settings[scope]?.chemistry_evidence, (choice) => {
        const existing = settings[scope] || {};
        settings[scope] = { ...existing, chemistry_evidence: { ...existing.chemistry_evidence, ...choice } };
      }));
      temperatureControls.append(section);
      temperatureEvidenceControls.append(advanced);
    }
    installCompactAcidFields(temperatureControls,{locale});
  }

  function renderSettings() {
    const first = Object.values(settings.tanks)[0] || { liters: 1, factor: 100 };
    const direct = settings.mode === "direct";
    qs("#stockDetails").hidden = direct;
    for (const caption of deliveryControls.querySelectorAll("[data-stock-delivery-label]")) caption.textContent=t(caption.dataset.stockDeliveryLabel);
    for (const option of modeControl.options) option.textContent=t("stock.mode."+option.value);
    modeControl.value = settings.mode || "legacy";
    countControl.value = Math.max(2, Object.keys(settings.tanks).length);
    countLabel.hidden = settings.mode !== "multi";
    flowControl.value = settings.final_flow_l_per_h ?? "";
    flowLabel.hidden = false;
    const variableTemperature = settings.temperature_policy === "research_range";
    const liquidTemperatureFields = variableTemperature ? temperatureFields : temperatureFields.filter(([key]) => key === "temperature_c");
    renderLiquidControls(variableTemperature, liquidTemperatureFields);
    suggestButton.disabled = direct;
    volumeInput.value = stockVolumeValue(first.liters, units);
    factorInput.value = first.factor;
    const hasPrepared = Object.values(settings.tanks).some(tank => Boolean(tank.prepared));
    if (hasPrepared) independentInput.checked = true;
    volumeInput.disabled = direct || independentInput.checked;
    factorInput.disabled = direct || independentInput.checked;
    independentInput.disabled = direct || hasPrepared;
    qsa(".stock-volume-unit").forEach((element) => { element.textContent = units.getVolumeUnitDefinition().symbol; });
    addCButton.textContent = t(settings.tanks.C ? "stock.removeC" : "stock.addC");
    addCButton.hidden = Boolean(settings.mode);
    addCButton.disabled = Boolean(settings.tanks.C) && Object.keys(settings.tanks).length === 1;
    const tankControls = qs("#stockTankSettings");
    tankControls.replaceChildren();
    tankControls.hidden = direct || (!variableTemperature && !independentInput.checked && !settings.mode);
    acidControls.replaceChildren();
    preparationAcidControls.replaceChildren();
    renderStockAcidControls({ direct, settings, container: acidControls, preparationContainer: preparationAcidControls, changed, t, textElement, bank: acidBank, locale: i18n.getLocale() });
    renderExplicitChemistryPoints({ parent: temperatureEvidenceControls, settings, t, changed, rerender: renderSettings });
    for (const [id, tank] of Object.entries(settings.tanks)) {
      for (const [key, translation] of [["liters", "stock.volume"], ["factor", "stock.factor"], ...liquidTemperatureFields, ...chemistryFields, ["preparation_water_mass_kg", "stock.preparationWaterMass"], ["preparation_water_liters", "stock.preparationWaterVolume"], ["injection_flow_l_per_h", "stock.injectorFlow"]]) {
        const label = textElement("label", `${id} · ${t(translation)}${key === "liters" ? ` (${units.getVolumeUnitDefinition().symbol})` : ""}`);
        const input = document.createElement("input");
        input.type = "text";
        input.className = "input-field";
        input.inputMode = "decimal";
        input.dataset.tank = id;
        input.dataset.field = key;
        input.disabled = (["liters", "factor"].includes(key) && !independentInput.checked) || (key === "factor" && Boolean(tank.prepared));
        const isChemistry = chemistryFields.some(([name]) => name === key);
        input.value = key === "liters" ? stockVolumeValue(tank[key], units) : (isChemistry ? tank.chemistry_evidence?.[key] : tank[key]) ?? "";
        input.placeholder = key === "temperature_min_c" ? "15" : key === "temperature_max_c" ? "40" : "";
        input.addEventListener("input", () => {
          const value = numericDraft(input.value, key === "liters" ? units.getVolumeUnitDefinition().liters_per_unit : 1);
          if (isChemistry) {
            tank.chemistry_evidence = { ...tank.chemistry_evidence, [key]: value };
          }
          else tank[key] = value;
          changed();
        });
        label.append(input);
        tankControls.append(label);
      }
      renderStockRoleAndInventory({ id, tank, parent: tankControls, settings, plan, t, textElement, injectionInput, changed, renderSettings });
      tankControls.append(allocationControl(id, tank.chemistry_evidence, (choice) => {
        tank.chemistry_evidence = { ...tank.chemistry_evidence, ...choice };
      }));
    }
  }

  function renderIngredients() {
    const body = qs("#stockIngredients tbody");
    body.replaceChildren();
    for (const item of plan?.ingredients || []) {
      const row = document.createElement("tr");
      const choice = document.createElement("select");
      choice.setAttribute("aria-label", `${t("stock.assignment")}: ${item.name}`);
      choice.dataset.material = item.name;
      choice.disabled = settings.mode === "direct";
      for (const [value, label] of [["", t("stock.choose")], ...Object.keys(settings.tanks).map((id) => [id, id]), ["separate", t("stock.separate")]]) {
        const option = textElement("option", label);
        option.value = value;
        choice.append(option);
      }
      choice.value = settings.mode === "direct" ? "separate" : settings.assignments[item.name] || "";
      choice.addEventListener("change", () => {
        settings.assignments[item.name] = choice.value || null;
        changed();
        if (Object.values(settings.tanks).some((tank) => tank.prepared)) renderSettings();
      });
      const cell = document.createElement("td");
      cell.append(choice);
      row.append(textElement("td", item.name), cell, textElement("td", !current || item.stock_amount === null ? "—" : stockAmount(item, item.stock_amount, units)));
      body.append(row);
    }
  }

  function renderChemistrySummary() {
    const linked = plan.precipitation_chemistry?.recipe_linked;
    const summary = qs("#stockChemistrySummary");
    summary.replaceChildren();
    summary.hidden = !linked;
    if (linked) {
      summary.append(textElement("h3", t("stock.chemistryTitle")));
      for (const [label, report] of [[t("stock.carrierTemperature"), linked.carrier], [t("stock.finalTemperature"), linked.fully_mixed_final]]) {
        summary.append(textElement("h4", label));
        stockChemistryLines(report, t).forEach((line) => summary.append(textElement("p", line, "hint")));
      }
      summary.append(textElement("p", t("stock.chemistryLocal"), "hint"));
      for (const [name, report] of Object.entries(plan.precipitation_chemistry?.points || {})) {
        summary.append(textElement("h4", `${t("stock.explicitPoint")}: ${name}`));
        stockChemistryLines(report, t).forEach((line) => summary.append(textElement("p", line, "hint")));
      }
    }
  }

  function renderPlan({ preserveInjectionDraft = false } = {}) {
    if (!plan) return;
    qs("#stockContext").textContent = t("stock.context", { volume: volume(plan.liters, units) });
    renderIngredients();
    const cards = qs("#stockTankCards");
    cards.replaceChildren();
    for (const tank of plan.tanks) {
      const card = textElement("section", "", "table-card stock-tank");
      card.append(textElement("h3", t("stock.tankTitle", { tank: tank.id, volume: volume(tank.liters, units), factor: tank.factor })));
      if (tank.preparation_water_density_kg_per_l != null) {
        card.append(textElement("p", `${t("stock.preparationWaterDensity")}: ${Number(tank.preparation_water_density_kg_per_l.toPrecision(6))} kg/L`));
      }
      const list = document.createElement("ul");
      tank.ingredients.forEach((item) => {
        const screen = item.solubility;
        const row = textElement("li", `${item.name}: ${stockAmount(item, item.stock_amount, units)}`);
        if (item.material_quality) row.append(textElement("p", t(`material.quality.${item.material_quality.status}`), "hint"));
        const details = stockSolubilityDetails(screen, t);
        if (details.length) {
          const report = document.createElement("ul");
          details.forEach(([label, value]) => report.append(textElement("li", `${label}: ${value}`)));
          row.append(report);
        }
        list.append(row);
      });
      if (tank.required_injection_flow_l_per_h != null) {
        card.append(textElement("p", `${t("stock.injectorFlow")}: ${tank.required_injection_flow_l_per_h.toPrecision(6)}`));
      }
      card.append(list, textElement("p", t("stock.dose", { dose: Number(tank.dose_ml_per_l.toPrecision(6)) })), textElement("p", t("stock.capacity", { volume: volume(tank.capacity_liters, units) }), "hint"));
      stockPreparationRows(tank, t).forEach(([label, value]) => card.append(textElement("p", `${label}: ${value}`)));
      renderTankPreparationVisual(card, tank, t);
      const chemistry = plan.precipitation_chemistry?.recipe_linked?.tanks?.[tank.id];
      if (chemistry) {
        card.append(textElement("h4", t("stock.chemistryTitle")));
        stockChemistryLines(chemistry, t).forEach((line) => card.append(textElement("p", line, "hint")));
      }
      cards.append(card);
    }
    renderChemistrySummary();
    const timing = plan.delivery?.duration_h != null ? ` · ${t("stock.duration")}: ${plan.delivery.duration_h.toPrecision(6)} h` : "";
    qs("#stockBatchDose").textContent = plan.complete
      ? t("stock.batchDose", { dose: batchDose(plan, t), volume: volume(plan.liters, units) }) + timing
      : t("stock.incomplete");
    qs("#stockPreparationSummary").replaceChildren(...preparationSummaryLines(plan, t).map((line) => textElement("p", line)));
    const preparationForTransfer = plan;
    renderManualECObservations({ plan, parent: qs("#stockPreparationSummary"), t, textElement, onApply: (measurements) => {
      if (!current || plan !== preparationForTransfer) return;
      if (measurements) settings.manual_ec_measurements = measurements;
      else delete settings.manual_ec_measurements;
      changed();
      update();
    } });
    appendAcidTransfer({ preparation: plan, parent: qs("#stockPreparationSummary"), api, t, textElement, notifications,
      onApplyAcidDoses, isCurrent: () => current && plan === preparationForTransfer });
    acidReceiptView.render(plan, qs("#stockPreparationSummary"));
    qs("#stockSeparate").replaceChildren(...separateItems(plan).map((item) =>
      textElement("li", `${t("stock.separate")}: ${item.name} — ${stockAmount(item, item.separate_delivery_ml ?? item.recipe_amount, units)}`)
    ));
    const instructions = plan.mode === "direct" ? [] : [...instructionKeys, "stock.mixedNotVerified"];
    if (plan.delivery?.temperature_policy === "fixed_25") instructions.unshift("stock.prepareAt25");
    qs("#stockInstructions").replaceChildren(...instructions.map((key) => textElement("li", t(key))));
    qs("#stockFindings").replaceChildren(...plan.findings.map((item) => {
      const element = textElement("li", `${t(`stock.${item.severity}`)}: ${findingText(item, t)}`);
      element.dataset.severity = item.severity;
      if (item.code === "material_changed") {
        const reassess = textElement("button", t("stock.reassessed"), "btn btn--outline");
        reassess.type = "button";
        reassess.addEventListener("click", () => {
          settings.material_fingerprints[item.materials[0]] = item.fingerprint;
          changed();
          update();
        });
        element.append(" ", reassess);
      }
      return element;
    }));
    qs("#stockFindings").hidden = !plan.findings.length;
    qs("#stockChecksTitle").hidden = !plan.findings.length;
    qs("#stockOutput").hidden = !current;
    printButton.disabled = copyButton.disabled = !current || !plan.exportable;
    status.textContent = t(!current ? "stock.stale" : !plan.complete ? "stock.incomplete" : !plan.exportable ? "stock.exportBlocked" : plan.findings.length ? "stock.review" : "stock.calculated");
    previewPanel.replaceChildren();
    if (current && plan.complete) {
      for (const [code, kind, label, id] of [
        ["pair_risk", "separation", "stock.previewSeparation", "previewStockSeparation"],
        ["solubility_exceeds_screen", "dilution", "stock.previewDilution", "previewStockDilution"],
      ]) {
        if (!plan.findings.some((item) => item.code === code)) continue;
        const button = textElement("button", t(label), "btn btn--outline");
        button.type = "button";
        button.id = id;
        button.addEventListener("click", () => previewMitigation(kind, label));
        previewPanel.append(button);
      }
    }
    renderInjectionControls(null, { preserveDraft: preserveInjectionDraft });
    industrialOverview?.updatePlan(current ? plan : null);
    displayResult();
  }

  async function previewMitigation(kind, label) {
    if (!current || !plan) return;
    const original = plan;
    const version = requests.reserve();
    previewPanel.replaceChildren(textElement("p", t("status.loadingData")));
    try {
      const reviewed = await api.planStocks({
        recipe: getRecipe(), settings, assess_chemistry: chemistryEnabled, [`preview_${kind}`]: true,
      }, t("stock.failed"));
      if (!requests.isCurrent(version) || plan !== original) return;
      const preview = reviewed[`${kind}_preview`];
      const candidate = preview?.candidate;
      previewPanel.replaceChildren(textElement("h4", t(label)));
      if (preview?.status !== "ready") {
        previewPanel.append(textElement("p", t("stock.previewUnavailable")));
        if (preview?.reason) previewPanel.append(textElement("p", preview.reason));
      }
      if (candidate) {
        if (kind === "dilution") {
          previewPanel.append(textElement("p", t("stock.previewDilutionEvidence")));
          previewPanel.append(textElement("p", `${t("stock.previewSolubilityCount")}: ${preview.solubility_findings_before} → ${preview.solubility_findings_after}`));
        } else {
          previewPanel.append(textElement("p", `${t("stock.previewPairCount")}: ${preview.pair_findings_before} → ${preview.pair_findings_after}`));
        }
        for (const [label, value] of [[t("stock.previewBefore"), original], [t("stock.previewAfter"), candidate]]) {
          previewPanel.append(textElement("h4", label));
          for (const tank of value.tanks) {
            previewPanel.append(textElement("p", `${tank.id}: ${tank.liters} L · ${tank.factor}× · ${tank.dose_ml} mL · ${tank.required_injection_flow_l_per_h ?? "—"} L/h`));
            for (const item of tank.ingredients) {
              previewPanel.append(textElement("p", `${item.name}: ${stockAmount(item, item.stock_amount, units)} · ${item.stock_amount_per_l} ${item.unit}/L`));
            }
          }
          previewPanel.append(textElement("p", `${t("stock.previewCarrier")}: ${value.delivery.carrier_water_liters} L`));
          previewPanel.append(textElement("p", `${t("stock.previewNominal")}: ${Object.entries(value.final_solution?.elements_mg_per_l || {}).map(([name, amount]) => `${name} ${Number(amount.toPrecision(6))}`).join(" · ")} mg/L`));
          for (const finding of value.findings) previewPanel.append(textElement("p", findingText(finding, t), "hint"));
        }
        const apply = textElement("button", t("stock.previewApply"), "btn btn--outline");
        apply.type = "button";
        apply.id = "applyStockSeparation";
        apply.disabled = preview.status !== "ready";
        apply.addEventListener("click", () => {
          if (!requests.isCurrent(version) || plan !== original) return;
          plan = candidate;
          settings = candidate.settings;
          hasSettings = true;
          renderSettings();
          renderPlan();
          onSettingsChange();
        });
        previewPanel.append(apply);
      }
      const reject = textElement("button", t("stock.previewReject"), "btn btn--outline");
      reject.type = "button";
      reject.id = "rejectStockSeparation";
      reject.addEventListener("click", () => { requests.invalidate(); renderPlan(); });
      previewPanel.append(reject);
    } catch (error) {
      if (requests.isCurrent(version)) {
        renderPlan();
        status.textContent = error.message;
      }
    }
  }

  async function update(suggestAssignments = false, reviewOnly = false) {
    if (updateButton.disabled) return;
    const recipe = getRecipe();
    if (!recipe || (settings.mode !== "direct" && !recipe.fertilizers.some((item) => item.grams > 0))) {
      status.textContent = t("stock.recalculate");
      return;
    }
    if (settings.mode !== "direct" && Object.values(settings.tanks).some((tank) => !Number.isFinite(tank.liters) || tank.liters <= 0 || !Number.isFinite(tank.factor) || tank.factor <= 1)) {
      status.textContent = t("stock.invalidSettings");
      return;
    }
    if (!validDraft()) { status.textContent = t("chemistry.invalidInput"); return; }
    invalidate();
    const version = requests.reserve();
    status.textContent = t("status.loadingData");
    try {
      const targets = getTargets();
      const requestedSettings = settings.irrigation_acid && targets ? { ...settings, acid_targets_mg_l: targets } : settings;
      const result = await api.planStocks({ recipe, settings: requestedSettings, suggest_assignments: suggestAssignments, assess_chemistry: chemistryEnabled }, t("stock.failed"));
      if (!requests.isCurrent(version)) return;
      plan = result;
      if (!reviewOnly) {
        settings = result.settings;
        hasSettings = true;
      }
      current = true;
      renderSettings();
      renderPlan();
      if (!reviewOnly) onSettingsChange();
    } catch (error) {
      if (requests.isCurrent(version)) status.textContent = error.message;
    }
  }

  function close() {
    panel.removeAttribute("data-lab-review");
    qs("#stockLabReview").hidden = true;
    qs("#stockLabReviewText").textContent = "";
    qs("#stockLabReviewDownload").disabled = true;
    industrialOverview?.resetDetail();
    sensorMonitor.stop();
    injectionRequests.invalidate();
    opened = false;
    batchRefreshPending = false;
    panel.classList.add("is-hidden");
    calculatorMode.classList.remove("is-stock-view");
    displayResult();
  }

  function openLabReview(report) {
    close();
    active = false;
    panel.classList.remove("is-hidden");
    calculatorMode.classList.add("is-stock-view");
    panel.dataset.labReview = "true";
    qs("#stockLabReview").hidden = false;
    qs("#stockLabReviewText").textContent = report || t("solver.noResult");
    qs("#stockLabReviewDownload").disabled = !report;
  }

  function refreshBatch() {
    const recipe = getRecipe();
    if (opened && active && recipe && batchRefreshPending) {
      batchRefreshPending = false;
      update();
    }
  }

  function canResizeTanks(count) {
    const retained = new Set(tankIds.slice(0, count));
    const protectedTanks = Object.entries(settings.tanks)
      .filter(([id, tank]) => !retained.has(id) && tank.prepared)
      .map(([id]) => id);
    if (!protectedTanks.length) return true;
    renderSettings();
    status.textContent = t("stock.invalidSettings") + " — " + protectedTanks.join(", ") + ": " + t("stock.preparedNote");
    return false;
  }

  function resizeTanks(count) {
    const first = Object.values(settings.tanks)[0] || { liters: 1, factor: 100 };
    settings.tanks = Object.fromEntries(tankIds.slice(0, count).map((id) =>
      [id, settings.tanks[id] || { liters: first.liters, factor: first.factor }]));
    for (const [name, assignment] of Object.entries(settings.assignments)) {
      if (assignment && assignment !== "separate" && !settings.tanks[assignment]) settings.assignments[name] = null;
    }
  }

  function mount() {
    void api.getJson("/schema/acid-bank", t("stock.failed")).then(bank => {
      acidBank = bank;
      // Do not replace active inputs and lose a farmer\u2019s draft; the bank is used on the next render.
      if (!acidControls.contains(document.activeElement) && !preparationAcidControls.contains(document.activeElement)) renderSettings();
    }).catch(() => { /* validated offline baseline remains available */ });
    for (const [control, label, key] of [[modeControl, modeLabel, "stock.deliveryMode"], [countControl, countLabel, "stock.tankCount"], [flowControl, flowLabel, "stock.finalFlow"]]) {
      const caption=textElement("span",t(key));
      caption.dataset.stockDeliveryLabel=key;
      label.append(caption,control);
      deliveryControls.append(label);
    }
    for (const value of ["legacy", "direct", "ab", "multi"]) modeControl.add(new window.Option(t(`stock.mode.${value}`), value));
    for (let count = 2; count <= 12; count++) countControl.add(new window.Option(String(count), String(count)));
    flowControl.id = "stockFinalFlow";
    flowControl.type = "text";
    flowControl.inputMode = "decimal";
    const stockControls = addCButton.closest(".stock-controls");
    stockControls.before(deliveryControls);
    stockControls.after(temperatureControls, temperatureEvidenceControls, acidControls, preparationAcidControls);
    qs("#stockFindings").after(previewPanel);
    const preparationSummary = document.createElement("section");
    preparationSummary.id = "stockPreparationSummary";
    qs("#stockBatchDose").after(preparationSummary);
    qs("#stockOutput").append(injectionPanel);
    qs("#stockOutput").before(sensorMonitor.panel);
    industrialOverview = mountIndustrialOverview({ panel, i18n, onNavigate });
    chemistryToggle.addEventListener("change", () => {
      const wasCurrent = current;
      chemistryEnabled = chemistryToggle.checked;
      settings.chemistry_screen_enabled = chemistryEnabled;
      changed();
      if (wasCurrent) update();
    });
    modeControl.addEventListener("change", () => {
      const nextMode = modeControl.value === "legacy" ? null : modeControl.value;
      const nextCount = nextMode === "ab" ? 2 : nextMode === "multi" ? Number(countControl.value) || 2
        : nextMode === null ? 3 : null;
      if (nextCount !== null && !canResizeTanks(nextCount)) return;
      settings.mode = nextMode;
      if (freshStockSetup && ["ab", "multi"].includes(settings.mode)) Object.values(settings.tanks).forEach((tank) => { tank.liters = 1000; });
      if (settings.mode === "ab") resizeTanks(2);
      if (!settings.mode && Object.keys(settings.tanks).length > 3) resizeTanks(3);
      if (settings.mode === "multi") resizeTanks(Number(countControl.value) || 2);
      changed();
      renderSettings();
      renderIngredients();
    });
    countControl.addEventListener("change", () => {
      if (!canResizeTanks(Number(countControl.value))) return;
      resizeTanks(Number(countControl.value));
      changed();
      renderSettings();
      renderIngredients();
    });
    flowControl.addEventListener("input", () => {
      settings.final_flow_l_per_h = numericDraft(flowControl.value);
      changed();
    });
    qs("#closeStocks").addEventListener("click", onClose);
    qs("#stockLabReviewBack").addEventListener("click", () => onNavigate("solver"));
    qs("#stockLabReviewDownload").addEventListener("click", () => {
      if (!qs("#stockLabReviewDownload").disabled) downloadFarmerText(qs("#stockLabReviewText").textContent, "nutrition");
    });
    updateButton.addEventListener("click", () => { freshStockSetup = false; update(); });
    suggestButton.addEventListener("click", () => { freshStockSetup = false; update(true); });
    const readingLink = qs("#stockReading");
    readingLink.href = readingSources[0].url;
    readingLink.addEventListener("click", (event) => {
      event.preventDefault();
      readingSources.forEach(({ url }) => window.open(url, "_blank", "noopener,noreferrer"));
    });
    document.addEventListener("copy", (event) => {
      const selection = window.getSelection();
      if (!opened || !active || !event.clipboardData || !selection?.rangeCount
        || document.activeElement?.matches("input, textarea") || !selection.getRangeAt(0).intersectsNode(panel)) return;
      const text = selection.toString();
      if (!text) return;
      event.clipboardData.setData("text/plain", text);
      event.preventDefault();
    });
    for (const [input, key] of [[volumeInput, "liters"], [factorInput, "factor"]]) {
      input.addEventListener("input", () => {
        if (input.disabled) return;
        const value = numericDraft(input.value, key === "liters" ? units.getVolumeUnitDefinition().liters_per_unit : 1);
        Object.values(settings.tanks).forEach((tank) => { tank[key] = value; });
        changed();
      });
    }
    independentInput.addEventListener("change", () => {
      if (independentInput.disabled) { renderSettings(); return; }
      if (!independentInput.checked) {
        const first = Object.values(settings.tanks)[0];
        Object.values(settings.tanks).forEach((tank) => { tank.liters = first.liters; tank.factor = first.factor; });
        changed();
      }
      renderSettings();
    });
    addCButton.addEventListener("click", () => {
      if (addCButton.disabled) return;
      if (settings.tanks.C) {
        if (settings.tanks.C.prepared) {
          status.textContent = t("stock.invalidSettings") + " — C: " + t("stock.preparedNote");
          return;
        }
        delete settings.tanks.C;
        Object.keys(settings.assignments).forEach((name) => { if (settings.assignments[name] === "C") settings.assignments[name] = null; });
      } else {
        const { liters, factor } = Object.values(settings.tanks)[0];
        settings.tanks.C = { liters, factor };
      }
      changed();
      renderSettings();
      renderIngredients();
    });
    printButton.addEventListener("click", () => {
      if (!current || !plan?.exportable) return;
      const sheet = textElement("pre", buildStockClipboardText(plan, t, units));
      sheet.id = "stockPrintableSheet";
      document.getElementById(sheet.id)?.remove();
      document.body.append(sheet);
      const cleanup = () => sheet.remove();
      window.addEventListener("afterprint", cleanup, { once: true });
      try {
        window.print();
      } catch (error) {
        cleanup();
        notifications.reportError(error, t("stock.failed"));
      }
    });
    copyButton.addEventListener("click", async () => {
      if (!current || !plan?.exportable) return;
      try {
        await notifications.copyText(buildStockClipboardText(plan, t, units));
        status.textContent = t("status.copied");
      } catch (error) { notifications.reportError(error, t("errors.copyFailed")); }
    });
    renderSettings();
  }

  return {
    mount,
    close,
    openLabReview,
    get isLabReview() { return panel.dataset.labReview === "true"; },
    invalidate,
    refreshBatch,
    onBatchVolumeChange() { batchRefreshPending = opened; },
    setActive(value) { active = value; if (!value) sensorMonitor.stop(); refreshBatch(); displayResult(); },
    refreshLocalized() { renderSettings(); renderPlan({ preserveInjectionDraft: true }); industrialOverview?.refreshLocalized(); },
    async open() {
      opened = true;
      sensorMonitor.refresh();
      panel.classList.remove("is-hidden");
      calculatorMode.classList.add("is-stock-view");
      if (!current) {
        // A recipe load or a debounced calculator request may still be in flight.
        // Refresh from the current calculator result when that request completes.
        if (!getRecipe()) batchRefreshPending = true;
        await update();
      } else renderPlan({ preserveInjectionDraft: true });
    },
    load(value) {
      close();
      invalidate();
      settings = value ? JSON.parse(JSON.stringify(value)) : defaultStockSettings();
      chemistryEnabled = settings.chemistry_screen_enabled !== false;
      hasSettings = Boolean(value);
      freshStockSetup = !value;
      plan = null;
      independentInput.checked = new Set(Object.values(settings.tanks).map((tank) => JSON.stringify(tank))).size > 1;
      renderSettings();
      qs("#stockIngredients tbody").replaceChildren();
    },
    manualSetupNodes(action) {
      if (action === "acid") return [acidControls];
      if (action === "prepAcid") return [preparationAcidControls];
      if (action === "temperature") return [temperatureControls];
      if (action === "temperatureEvidence") return [temperatureEvidenceControls];
      if (action === "tankSettings") return [countLabel, flowLabel, volumeInput.closest(".stock-controls"), qs("#stockDetails")];
      return [deliveryControls, volumeInput.closest(".stock-controls"), qs("#stockDetails")];
    },
    get attachment() {
      if (!validDraft()) throw new Error(t("chemistry.invalidInput"));
      return hasSettings ? JSON.parse(JSON.stringify({ ...settings, source_water: getWater() })) : null;
    },
  };
}

