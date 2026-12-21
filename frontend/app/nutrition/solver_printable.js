import { reportDoseRows } from "./nutrition_report_content.js";
import { deliveryBlockedText, deliveryReasonLabel, farmerReportPrefix as farmerKey } from "../../i18n/nutrition/nutrition.js"; import { preparationFindingLabel, stockChemistryStatusLabel } from "../../i18n/nutrition/preparation_labels_v1.js";
import { buildNutritionCalculationPayload } from "./nutrition_request.js";
import { inventoryRow, solverTargetRow } from "./solver_result_rows.js";
import { diagnosticWarningLines } from "./solver_diagnostic_warnings.js";
import { NUTRIENT_FORMATTER, SUMMARY_COLUMN_ORDER } from "./constants.js";
import { getLocale } from "../../i18n/runtime.js";
import { formatNumber as formatPublicNumber, formatDisplayList } from "../formatting.js";
import { buildAlignedRows, practicalMassParts } from "./nutrition_report_format.js";
import { nutrientSymbol } from "./nutrient_display.js";
import { localizeCanonicalDecimal, localizeNpkMetric } from "./nutrition_value_format.js";
import { solverResultDisplayKeys } from "./solver_payload.js";
import { solverModelLabel, targetPrioritySummary } from "./solver_presentation.js";
import { buildStockClipboardText } from "./stock_report_model.js";
import { compactFertilizerLabel } from "./fertilizer_identity.js";
import { farmerPreparationSection } from "./farmer_preparation_report.js";
import { buildDoseTable, reportNumber, reportQuantity, reportSectionText } from "./nutrition_report_format.js";
const formatNumber = (value, formatter) => formatPublicNumber(value, formatter, getLocale());

// A completed preparation plan is the relevant final inventory. Otherwise label
// the original solver estimate explicitly; unknown water never proves a deficit.
export function farmerNutrientComparison(result, t, format = value => formatNumber(value, NUTRIENT_FORMATTER)) {
  const plan = result?.delivery_plan;
  const prepared = plan?.complete && plan.final_solution ? plan.final_solution : null;
  const show = value => Number.isFinite(value) ? format(value) : "—";
  const difference=value=>Number.isFinite(value)&&value!==0&&Math.abs(value)<1e-9?"≈"+format(0):show(value);
  const lower = (value, known) => Number.isFinite(value) ? show(value) : Number.isFinite(known) ? "≥" + format(known,true) : "—";
  const rows = solverResultDisplayKeys(result, SUMMARY_COLUMN_ORDER).map(key => {
    const { target, water, waterKnown, fertilizer, final, finalKnown, deficit, surplus, knownSurplus } =
      inventoryRow(result, prepared, key);
    return [nutrientSymbol(key), show(target), lower(water, waterKnown), show(fertilizer),
      lower(final, finalKnown), difference(deficit), Number.isFinite(surplus)?difference(surplus):lower(surplus, knownSurplus)];
  });
  return {
    title: t(prepared ? "solver.farmer.prepared" : "solver.farmer.nominal"),
    headers: [t("common.element"), t("common.target"), t("solver.farmer.waterShare"), t("common.fertilizer"), t("common.achieved"), t("solver.farmer.deficit"), t("solver.farmer.surplus")],
    rows, evidence: t("solver.farmer.evidence"),
  };
}

function farmerComparisonLines(result, t, farmerReport) {
  if (!farmerReport) return [];
  const comparison = farmerNutrientComparison(result, t);
  return ["", comparison.title, ...buildAlignedRows(comparison.headers, comparison.rows, [1, 2, 3, 4, 5, 6]), comparison.evidence];
}

function farmerDoseRows(fertilizers, { t, units, fertilizerCatalogue = [], fertilizerKinds = {}, locale = "en", practical = false }) {
  const catalogue = new Map(fertilizerCatalogue.map(item => [item.name, item]));
  const rows = fertilizers.filter(item => Number.isFinite(item.grams) && item.grams > 0).map(({ name, grams }) => {
    const storedKind=fertilizerKinds[name];
    const material = catalogue.get(name) || (["solid","liquid"].includes(storedKind)?{name,liquid:storedKind==="liquid"}:null);
    const label = material ? compactFertilizerLabel(material, locale) : name;
    const identity = [...new Set([label, name])].join(" · ");
    const type = typeof material?.liquid === "boolean" ? t(material.liquid ? "common.liquid" : "common.solid") : "—";
    const definition = material || name;
    if (practical && material?.liquid===false) {
      const [value,symbol]=practicalMassParts(grams);
      return [identity,type,localizeCanonicalDecimal(value,locale),symbol];
    }
    return [identity, type, units.formatDoseDisplay(grams, definition), units.doseUnitDefinition(definition).symbol];
  });
  return rows;
}

export function farmerDoseLines(fertilizers, options) {
  const { t } = options;
  const rows = farmerDoseRows(fertilizers, options);
  return [t("solver.farmer.usedFertilizers"), ...(rows.length
    ? buildAlignedRows([t("common.fertilizer"), t("common.productType"), t("common.amount"), t("common.unit")], rows, [2])
    : [t("solver.noFertilizersCalculated")])];
}

function printableDoseLines(fertilizers, options) {
  if (!options.includeDoses) return [];
  return options.farmerReport ? farmerDoseLines(fertilizers, options) : buildDoseTable(fertilizers, options);
}

export function buildSolverPrintableText({
  result,
  calculation = {},
  liters,
  osmosisPercent,
  fertilizerKinds = {},
  fertilizerCatalogue,
  locale,
  includeDoses = true,
  farmerReport,
  t,
  units,
}) {
  const fertilizers = Array.isArray(result?.fertilizers) ? result.fertilizers : [];
  const lines = [t("solver.clipboardTitle")];
  lines.push(
    ...buildAlignedRows(
      null,
      [
        [
          t("solver.clipboardBatchVolume", { unit: units.getVolumeUnitDefinition().symbol }),
          Number.isFinite(liters) && liters > 0 ? units.formatVolumeDisplay(units.litersToDisplayVolume(liters)) : "—",
        ],
        [t("solver.clipboardOsmosis"), formatNumber(osmosisPercent)],
        [t("solver.modelLabel"), solverModelLabel(result?.solver_model, t)],
      ],
      [1],
    ),
  );
  lines.push("");
  lines.push(...printableDoseLines(fertilizers, { t, units, fertilizerKinds, fertilizerCatalogue, locale, includeDoses, farmerReport }));

  const npkMetrics = calculation?.npk_metrics || {};
  const ecValues = calculation?.water_calculation_provisional ? {} : calculation?.ec?.ec_mS_per_cm ?? {};
  const ionValues = calculation?.final_elements_verified_mg_per_l || calculation?.elements_mg_per_l || {};
  lines.push("");
  lines.push(t("solver.clipboardNpk"));
  lines.push(
    ...buildAlignedRows(
      null,
      [
        [t("live.npkTotal"), localizeNpkMetric(npkMetrics.npk_all_pct,locale)],
        [t("live.npkPNorm"), localizeNpkMetric(npkMetrics.npk_p_norm,locale)],
        [t("live.npkRatio"), localizeNpkMetric(npkMetrics.npk_npk_pct,locale)],
      ],
      [1],
    ),
  );

  lines.push("");
  lines.push(t("live.ec"));
  lines.push(
    ...buildAlignedRows(
      null,
      [
        [`${t("common.ec")} 25°C`, formatNumber(ecValues["25.0"])],
        [`${t("common.ec")} 18°C`, formatNumber(ecValues["18.0"])],
      ],
      [1],
    ),
  );

  lines.push("");
  lines.push(t("solver.clipboardTargets"));
  const solverRows = (result ? solverResultDisplayKeys(result, SUMMARY_COLUMN_ORDER) : []).map((key) => {
    const { diagnostic, hasTarget, target: targetValue, actual: achievedValue, delta } = solverTargetRow(result, key);
    return [
      [nutrientSymbol(key), targetPrioritySummary(result, key, t)]
        .filter(Boolean)
        .join(" · "),
      hasTarget ? formatNumber(targetValue, NUTRIENT_FORMATTER) : "-",
      diagnostic?.final_mg_per_l === null ? `≥${formatNumber(achievedValue, NUTRIENT_FORMATTER)}` : formatNumber(achievedValue, NUTRIENT_FORMATTER),
      diagnostic || hasTarget ? formatNumber(delta, NUTRIENT_FORMATTER) : "-",
      diagnostic ? (diagnostic.water_mg_per_l === null ? `≥${formatNumber(diagnostic.water_known_contribution_mg_per_l, NUTRIENT_FORMATTER)} (?)` : formatNumber(diagnostic.water_mg_per_l, NUTRIENT_FORMATTER)) : "-",
      diagnostic ? formatNumber(diagnostic.fertilizer_mg_per_l, NUTRIENT_FORMATTER) : "-",
    ];
  });
  lines.push(
    ...buildAlignedRows(
      [t("common.element"), t("common.target"), t("common.achieved"), t("common.delta"), "H₂O", t("common.fertilizer")],
      solverRows,
      [1, 2, 3, 4, 5],
    ),
  );
  lines.push(...farmerComparisonLines(result, t, farmerReport));
  lines.push(...diagnosticWarningLines(result, t, (value) => formatNumber(value, NUTRIENT_FORMATTER), { farmerReport }));

  lines.push("");
  lines.push(t("solver.clipboardIons"));
  const ionRows = SUMMARY_COLUMN_ORDER.map(({ element }) => [
    nutrientSymbol(element),
    formatNumber(ionValues[element], NUTRIENT_FORMATTER),
  ]);
  lines.push(...buildAlignedRows(null, ionRows, [1]));
  return lines.join("\n");
}

export function deliveryReviewText(result, t) {
  const checks = result?.delivery_checks;
  if (!checks) return "";
  const plan = result.delivery_plan;
  return checks.can_apply
    ? t("solver.recommendationDelivery", { mode: plan?.mode || "—", count: plan?.findings?.length || 0 })
    : deliveryBlockedText(t, checks.blocking_reasons) + (result.delivery_error ? ` · ${result.delivery_error}` : "");
}

export function manualReportAllowed(result) {
  const eligible = result?.nutrient_diagnostics?.feasibility?.application_status === "draft_only"
    && result.nutrient_diagnostics.manual_nutrient_limits?.can_export_with_warning === true;
  const checks = result?.delivery_checks;
  return eligible && (!checks || checks.can_export_manual === true) && (!result?.delivery_plan || result.delivery_plan.exportable);
}

function reportCalculationStatus(result, verified, t, farmerReport) {
  const diagnostics = result?.nutrient_diagnostics;
  const waterUsed = Object.values(diagnostics?.elements || {}).some(row =>
    row.water_state === "reported" || row.water_known_contribution_mg_per_l > 0,
  );
  const reportStatus = verified && result.delivery_checks?.acceptance?.scientific_conditional !== false && result.delivery_checks?.can_apply === true
    && result.delivery_plan?.exportable === true;
  const status = "solver.reportStatus.";
  const inputs = [
    ["water.title", waterUsed ? "used" : "waterUnquantified"],
  ];
  return [
    ...(farmerReport ? (reportStatus ? [] : [t(status + "applicationUnverified")]) : [
      t(status + "title", { status: t(status + (reportStatus ? "executable" : "draft")) }),
      ...(verified && !reportStatus ? [t(status + "deliveryUnverified")] : []),
    ]),
    ...inputs.map(([label, state]) => `${t(label)} — ${
      t(status + state)
    }`),
  ].join("\n");
}

// One report model for screen, archive and export; never changes approval.
function farmerReportVerified(result) {
  const plan=result?.delivery_plan, checks=result?.delivery_checks;
  return result?.nutrient_diagnostics?.feasibility?.application_status==="verified_targets"
    && checks?.acceptance?.scientific_conditional !== false && (!checks || checks.can_apply===true) && Boolean(plan?.complete && plan.exportable);
}
const targetOnly=new Set(["delivered_target_outside_bounds","delivered_targets_unverified","nutrient_targets_unverified"]);
const shortIon=key=>({N_NO3:"N–NO₃",N_NH4:"N–NH₄",N_UREA:"N–UR"}[key]||key);

export function farmerComparisonSections(result,t,locale="en") {
  const comparison=farmerNutrientComparison(result,t,(value,lower)=>reportNumber(value,locale,lower));
  const rowLabels=comparison.rows.map(row=>t(farmerKey+"ion."+row[0],{}, {optional:true}));
  const knownLabels=rowLabels.map((label,i)=>label===farmerKey+"ion."+comparison.rows[i][0]?"":label);
  const prepared=result?.delivery_plan?.complete?result.delivery_plan.final_solution:null;
  const ratios=solverResultDisplayKeys(result,SUMMARY_COLUMN_ORDER).map(key=>{
    const {target,final,finalKnown}=inventoryRow(result,prepared,key);
    const exact=Number.isFinite(final), value=exact?final:finalKnown;
    const percent=Number.isFinite(target)&&target>0&&Number.isFinite(value)?100*value/target:null;
    return {label:shortIon(nutrientSymbol(key)),percent,display:percent===null?"—":(exact?"":"≥")+reportNumber(percent,locale)+"%",exact};
  });
  const displayRows=solverResultDisplayKeys(result,SUMMARY_COLUMN_ORDER).map((key,i)=>{
    const row=comparison.rows[i];
    const {deficit,surplus,knownSurplus}=inventoryRow(result,prepared,key);
    const kind=deficit>0?"deficit":surplus>0||knownSurplus>0?"surplus":Number.isFinite(deficit)&&Number.isFinite(surplus)?"equal":"unknown";
    return {kind,values:[shortIon(row[0]),row[1],row[2],row[4],kind==="deficit"?"↓ "+row[5]:kind==="surplus"?"↑ "+row[6]:kind==="equal"?row[5]:"—"]};
  });
  return [
    {key:"comparisonSummary",title:comparison.title,
      displayHeaders:[t("common.element"),t("common.target"),t(farmerKey+"waterShare"),t(farmerKey+"finalConcentration"),t(farmerKey+"difference")],
      displayRows:displayRows.map(row=>row.values), differenceKinds:displayRows.map(row=>row.kind),
      headers:[t("common.element"),t("common.target"),t(farmerKey+"waterShare"),t(farmerKey+"finalConcentration"),t(farmerKey+"deficit"),t(farmerKey+"surplus")],
      rowLabels:knownLabels,lines:[comparison.evidence],
      rows:comparison.rows.map(row=>[shortIon(row[0]),row[1],row[2],row[4],row[5],row[6]])},
    {key:"alignment",title:t(farmerKey+"alignment"),ratios,headers:[t("common.element"),t(farmerKey+"alignment")],rows:ratios.map(r=>[r.label,r.display])},
  ];
}

// Display severity is separate from application authorization. Legacy 0.2%
// target matching is numerical, not a crop-specific toxicity/safety limit.
// A twofold excess is a presentation flag only, never a new agronomic bound.
function largeTargetExcess(result) {
  const final=result?.delivery_plan?.complete?result.delivery_plan.final_solution:null;
  const targets=result?.targets_mg_per_l||{};
  return Object.entries(targets).flatMap(([key,target])=>{
    const measured=final?.final_elements_verified_mg_per_l?.[key];
    const value=measured??final?.elements_mg_per_l?.[key];
    return Number.isFinite(target)&&target>0&&Number.isFinite(value)&&value>=2*target?[{key,value,target,ratio:value/target,lower:!Number.isFinite(measured)}]:[];
  }).sort((a,b)=>b.ratio-a.ratio);
}
function appendBlockingNotices(blockers,notices,t) {
  for (const reason of blockers) {
    const label=deliveryReasonLabel(t, reason);
    if(!notices.includes(label))notices.push(label);
  }
}
function recipeTitle(state,checks,t) {
  const ready=state==="review"&&checks.acceptance?.numerical===true&&checks.can_apply===true&&!checks.blocking_reasons?.length;
  return t(farmerKey+(ready?"formulaReady":"state_"+state));
}
export function farmerReportStatus(result,t,locale="en") {
  const checks=result?.delivery_checks||{};
  const blockers=checks.blocking_reasons||[];
  const limits=result?.nutrient_diagnostics?.feasibility?.constraint_checks||{};
  const violations=Object.keys(checks.delivered_bound_violations_mg_per_l||{});
  const declared=violations.filter(key=>limits[key]?.basis==="declared");
  const gross=largeTargetExcess(result);
  const hard=blockers.some(reason=>!targetOnly.has(reason));
  const verified=farmerReportVerified(result);
  const state=hard||declared.length?"blocked":verified&&!gross.length?"ok":"review";
  const notices=[];
  if(declared.length)notices.push(t(farmerKey+"declaredBoundNotice",{elements:formatDisplayList(declared.map(shortIon), locale)}));
  if(gross.length)notices.push(t(farmerKey+"largeExcessNotice",{elements:formatDisplayList(gross.map(row=>shortIon(row.key)), locale)}));
  if(hard)notices.push(t(farmerKey+"safetyReviewNotice"));
  if(!verified&&blockers.includes("delivered_target_outside_bounds")&&violations.some(key=>limits[key]?.basis!=="declared"))
    notices.push(t(farmerKey+"numericalToleranceNotice"));
  if(!verified&&(blockers.includes("delivered_targets_unverified")||blockers.includes("nutrient_targets_unverified")))
    notices.push(t(farmerKey+"unknownEvidenceNotice"));
  if(!verified&&!notices.length&&!checks.acceptance?.numerical)notices.push(t(farmerKey+"reviewRequired"));
  appendBlockingNotices(blockers,notices,t);
  return {state,title:recipeTitle(state,checks,t),notices,verified,gross,declared};
}

export function finalReviewLines(result,t,locale,status=farmerReportStatus(result,t,locale)) {
  const plan=result?.delivery_plan;
  const final=plan?.complete?plan.final_solution:null;
  const lines=status.gross.map(row=>t(farmerKey+"finalReviewRow",{
    element:shortIon(row.key),target:reportNumber(row.target,locale),actual:(row.lower?"≥":"")+reportNumber(row.value,locale,row.lower),
  }));
  for(const [key,target] of Object.entries(result?.targets_mg_per_l||{})) {
    const measured=final?.water_elements_verified_mg_per_l?.[key];
    const water=measured??final?.water_elements_mg_per_l?.[key];
    if(Number.isFinite(target)&&Number.isFinite(water)&&water>target+1e-9)
      lines.push(t(farmerKey+"sourceWaterExcess",{element:shortIon(key),water:(Number.isFinite(measured)?"":"≥")+reportNumber(water,locale,!Number.isFinite(measured)),target:reportNumber(target,locale)}));
  }
  for(const finding of plan?.findings||[]) {
    const label=preparationFindingLabel(t, finding, "; ", true);
    const message=label==="stock.finding."+finding.code?t(farmerKey+"reviewRequired"):label;
    lines.push([finding.tank, (finding.materials||[]).join(", "),message].filter(Boolean).join(" — "));
  }
  return [...new Set(lines)];
}
function preparationControl(result,t) {
  const actual=result?.delivery_plan?.precipitation_chemistry?.recipe_linked;
  const chemistry=result?.nutrient_diagnostics?.solution_chemistry;
  const points=actual?[[t("stock.carrierTemperature"),actual.carrier],...Object.entries(actual.tanks||{}),[t("stock.finalTemperature"),actual.fully_mixed_final]]:[];
  const lines=points.filter(([,point])=>point?.status).map(([label,point])=>label+" — "+stockChemistryStatusLabel(t, point.status));
  if(chemistry?.status)lines.push(t("solver.farmer.controlTitle")+" — "+stockChemistryStatusLabel(t, chemistry.status));
  if(!lines.length)lines.push(t(farmerKey+"chemistryUnknown"));
  lines.push(t(farmerKey+(result?.nutrient_diagnostics?.inventory_uncertainty?"uncertaintyReported":"uncertaintyUnknown")));
  return {key:"control",title:t(farmerKey+"controlTitle"),lines,expandable:true};
}

function preparationNotices(preparation,status,result,t) {
  if(status.state==="blocked") {
    // The standalone preparation panel must retain the same safety notices.
    preparation.safetyNotices=[...status.notices];
  } else if(!status.verified&&result?.delivery_plan?.mode==="direct"&&result.delivery_plan.complete
    &&result.delivery_checks?.acceptance?.numerical&&result.delivery_checks.can_apply
    &&!result.delivery_plan.delivery?.manual_ph?.direct?.water_treatment&&!result.delivery_plan.delivery?.irrigation_acid
    &&!result.delivery_plan.ingredients?.some(item=>item.unit==="mL")) {
    preparation.children.find(section=>section.key==="sequence")?.lines.unshift(t(farmerKey+"directMethod"));
  }
}

export function buildPracticalFarmerDocument({result,t,fertilizerCatalogue=[],fertilizerKinds={},locale="en",liters,waterSampleName,reportContext={}}) {
  const status=farmerReportStatus(result,t,locale);
  const [summary,details]=farmerComparisonSections(result,t,locale);
  const volume=reportQuantity(result?.delivery_plan?.liters??result?.liters??liters,"L",locale);
  const preparation=farmerPreparationSection(result?.delivery_plan,t,status.verified&&status.state==="ok",{locale,fertilizerCatalogue});
  preparationNotices(preparation,status,result,t);
  const catalogue=new Map(fertilizerCatalogue.map(item=>[item.name,item]));
  const doses=reportDoseRows((result?.fertilizers||[]).map(item=>{
    const material=catalogue.get(item.name);
    const kind=typeof material?.liquid==="boolean"?(material.liquid?"liquid":"solid"):fertilizerKinds[item.name];
    const planned=result?.delivery_plan?.ingredients?.find(row=>row.name===item.name)?.unit;
    return {name:item.name,amount:item.grams,unit:planned||(kind==="liquid"?"mL":kind==="solid"?"g":"—")};
  }),fertilizerCatalogue,locale);
  // A missing stock plan must not conceal the calculated amounts or invent a tank.
  const doseSummary = doses.length ? {
    key:"doses", title:t(farmerKey+"usedFertilizers"),
    headers:[t("common.fertilizer"),t("common.amount")],
    rows:doses.map(row=>row.values), rowMeta:doses.map(row=>row.meta),
  } : null;
  const finalWarnings=[...new Set([...status.notices,...finalReviewLines(result,t,locale,status)])];
  const sections=[summary,details];

  if (doseSummary) sections.push(doseSummary);
  sections.push(preparation);
  if(finalWarnings.length)sections.push({key:"warnings",title:t(farmerKey+"warnings"),lines:finalWarnings});
  return {title:t(farmerKey+"formulaTitle"),verified:status.verified,status:status.state,statusTitle:status.state==="blocked"?"":status.title,
    notices:[t(farmerKey+"matchLimit"),t(farmerKey+"checkWater")],header:[
    [t(farmerKey+"solutionName"),reportContext.solutionName],
    [t("cropFilter.crop"),reportContext.cropName],
    [t("nutritionWorkspace.sampleName"),waterSampleName],
    [t(farmerKey+"finalVolumeLabel"),volume],
  ].filter(([,value])=>value),expertNote:"",reviewNote:status.state==="blocked"?"":status.verified?"":status.title,context:[t("stock.context",{volume}),waterSampleName ? `${t("nutritionWorkspace.sampleName")}: ${waterSampleName}` : ""].filter(Boolean).join(" · "),sections};
}
export function farmerDocumentText(doc) {
  return [doc.title,doc.statusTitle,...doc.notices,...(doc.header?.map(([label,value])=>label+": "+value)||[doc.context]),doc.expertNote,...doc.sections.flatMap(section=>["",...reportSectionText(section)])].filter(line=>line!=null).join("\n");
}
export function buildReviewedSolverPrintableText(options) {
  const { result, t, units, allowManualReport = false, farmerReport = false } = options;
  const plan = result?.delivery_plan;
  const checks = result?.delivery_checks;
  const verified = result?.nutrient_diagnostics?.feasibility?.application_status === "verified_targets"
    && (!checks || checks.can_apply === true) && (!plan || plan.exportable);
  const manual = !verified && allowManualReport && manualReportAllowed(result);
  if (farmerReport) return farmerDocumentText(buildPracticalFarmerDocument(options));
  const text = buildSolverPrintableText({ ...options, includeDoses: verified || manual });
  const review = deliveryReviewText(result, t);
  const deliveryText = verified && plan?.exportable ? buildStockClipboardText(plan, t, units) : "";
  // Unverified output is never a stock/injection instruction, even when a manual dose report is requested.
  const heading = verified || farmerReport ? "" : manual ? t("solver.diagnostic.manualAdvisory") : t("solver.diagnostic.draft_only");
  const status = reportCalculationStatus(result, verified, t, farmerReport);
  return [status, heading, text, review, deliveryText].filter(Boolean).join("\n\n");
}

export async function buildCurrentSolverPrintableText({ result, request, api, t, units, allowManualReport, farmerReport, structured = false, isCurrent, fertilizerCatalogue, locale, reportContext }) {
  const calculateData = buildNutritionCalculationPayload({
    liters: request.liters,
    fertilizers: result.fertilizers,
    phAdjusterNames: request.ph_adjuster_names || [],
    ureaAsNh4: request.urea_as_nh4,
    waterFields: {
      water_mg_l: request.water_profile.mg_per_l,
      ro_mg_per_l: request.water_profile.ro_mg_per_l,
      osmosis_percent: request.water_profile.osmosis_percent,
    },
  });
  let calculation = result?.delivery_plan?.final_solution;
  let verificationNotice = "";
  if (!calculation) {
    try {
      calculation = await api.calculate(calculateData, t("errors.calculateFailed"));
    } catch (error) {
      if (!farmerReport) throw error;
      verificationNotice = t("solver.reportStatus.recalculationUnavailable");
    }
  }
  if (!isCurrent()) return null;
  const options = { waterSampleName: request.water_profile?.sample_name, result, calculation, liters: calculateData.liters, osmosisPercent: calculateData.osmosis_percent, t, units, allowManualReport, farmerReport, fertilizerCatalogue, locale, reportContext };
  if (structured && farmerReport) {
    const document = buildPracticalFarmerDocument(options);
    if (verificationNotice) document.notices.push(verificationNotice);
    return { document, text:farmerDocumentText(document) };
  }
  return [verificationNotice, buildReviewedSolverPrintableText(options)].filter(Boolean).join("\n\n");
}

