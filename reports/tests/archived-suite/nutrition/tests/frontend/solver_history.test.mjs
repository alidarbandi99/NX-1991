import assert from "node:assert/strict";
import test from "node:test";

import {
  compactSolverHistoryPreview,
  formatSolverHistorySummary,
} from "../../frontend/app/nutrition/history.js";
import { buildReviewedSolverPrintableText, buildSolverPrintableText, manualReportAllowed, buildPracticalFarmerDocument, farmerDocumentText } from "../../frontend/app/nutrition/solver_printable.js";
import solverReports from "../../frontend/i18n/nutrition/solver_reports.js";
import farmerNutritionMessages from "../../frontend/i18n/nutrition/farmer_nutrition_messages.js";
import { createDisplayUnits } from "../../frontend/app/units.js";
import { createRecipeUnits } from "../../frontend/app/nutrition/recipe_units.js";
// The former combined unit service is now the shared display units composed with the nutrition recipe units.
const createUnitService = () => {
  const display = createDisplayUnits();
  const recipe = createRecipeUnits(display);
  const service = Object.defineProperties({}, Object.getOwnPropertyDescriptors(display));
  for (const key of Object.keys(recipe)) {
    if (!(key in service) || typeof recipe[key] === "function") Object.defineProperty(service, key, { value: recipe[key], enumerable: true });
  }
  for (const key of ["volumeUnit", "solidDoseUnit", "liquidDoseUnit", "volumeUnits", "massUnits", "liquidVolumeUnits"]) {
    Object.defineProperty(service, key, { get: () => display[key], enumerable: true });
  }
  return service;
};

const t = (key, params = {}) => `${key}${params.unit ? ` (${params.unit})` : ""}`;

test("solver history summaries follow current volume units and retain compact NPK targets", () => {
  const units = createUnitService();
  const entry = {
    created_at: "invalid",
    liters: 10,
    targets_mg_per_l: { N_total: 100, P: 20, K: 150 },
  };

  assert.equal(
    formatSolverHistorySummary(entry, { locale: "en", units }),
    "– · 10 L · N100/P20/K150",
  );
  units.setVolumeUnit("us_gallon");
  assert.match(formatSolverHistorySummary(entry, { locale: "en", units }), /2\.6417 US gal/);
  units.setVolumeUnit("cubic_meter");
  assert.match(formatSolverHistorySummary({ ...entry, liters: 0.001 }, { locale: "en", units }), /0\.000001 m³/);
  units.setVolumeUnit("milliliter");
  assert.match(formatSolverHistorySummary({ ...entry, liters: 0.001 }, { locale: "en", units }), /· 1 mL ·/);
});

test("printable solver history uses stored fertilizer kinds and canonical calculation data", () => {
  const units = createUnitService();
  const result = {
    solver_model: "mass_nnls",
    fertilizers: [
      { name: "Solid", grams: 10 },
      { name: "Liquid", grams: 20 },
    ],
    targets_mg_per_l: { N_total: 100 },
    achieved_elements_mg_per_l: { N_total: 99 },
    errors_mg_per_l: { N_total: -1 },
  };
  const calculation = {
    npk_metrics: { npk_all_pct: "1-2-3" },
    ec: { ec_mS_per_cm: { "25.0": 1.2, "18.0": 1.1 } },
    elements_mg_per_l: { N_total: 99, K: 150 },
  };

  const text = buildSolverPrintableText({
    result,
    calculation,
    liters: 10,
    osmosisPercent: 25,
    fertilizerKinds: { Solid: "solid", Liquid: "liquid" },
    t,
    units,
  });

  assert.match(text, /Solid\s+10\s+g/);
  assert.match(text, /Liquid\s+20\s+mL/);
  assert.match(text, /1-2-3/);
  assert.match(text, /1\.200/);
  assert.match(text, /N\s+100\s+99\s+-1/);
});

test("solver printout distinguishes missing and provisional EC from measured zero", () => {
  const units = createUnitService();
  const ec = { ec_mS_per_cm: { "25.0": null, "18.0": 0 } };
  const print = (calculation) => buildSolverPrintableText({ calculation, t, units, liters: 1000 });
  assert.match(print({ ec }), /common\.ec 25°C\s+-/);
  assert.match(print({ ec }), /common\.ec 18°C\s+0\.000/);
  assert.match(print({ ec, water_calculation_provisional: true }), /common\.ec 18°C\s+-/);
});

test("solver history hover preview is a bounded excerpt with a dialog hint", () => {
  const text = Array.from({ length: 24 }, (_, index) => `line ${index + 1}`).join("\n");
  const preview = compactSolverHistoryPreview(text, "Click for the complete output", 5);

  assert.equal(
    preview,
    "line 1\nline 2\nline 3\nline 4\nline 5\n\n… Click for the complete output",
  );
  assert.equal(compactSolverHistoryPreview("line 1\nline 2", "More", 5), "line 1\nline 2");
});

test("manual report override never changes the dose or unlocks unverified stock instructions", () => {
  const units = createUnitService();
  const result = {
    liters: 1000,
    solver_model: "mass_nnls",
    fertilizers: [{ name: "Calcium material", grams: 269.078 }],
    targets_mg_per_l: { Ca: 100 },
    achieved_elements_mg_per_l: { Ca: 60 },
    nutrient_diagnostics: {
      feasibility: {
        application_status: "draft_only", status: "infeasible", warnings: [],
        constraint_checks: { Ca: { basis: "declared", status: "within", minimum_mg_per_l: null, maximum_mg_per_l: 60, final_mg_per_l: 60 } },
      },
      manual_nutrient_limits: { can_export_with_warning: true, violations: [], target_deviations: ["Ca"] },
      elements: { Ca: { target_mg_per_l: 100, final_mg_per_l: 60, delta_mg_per_l: -40, water_mg_per_l: 10, fertilizer_mg_per_l: 50 } },
    },
    delivery_checks: { can_apply: false, can_export_manual: true, blocking_reasons: ["nutrient_targets_unverified"] },
    delivery_plan: { exportable: true, mode: "direct" },
  };
  const before = JSON.stringify(result);
  const translate = (key, params = {}) => `${key} ${Object.values(params).join(" ")}`;
  const options = { result, units, t: translate, liters: 1000 };
  const strict = buildReviewedSolverPrintableText(options);
  const permissive = buildReviewedSolverPrintableText({ ...options, allowManualReport: true });
  assert.doesNotMatch(strict, /Calcium material/);
  assert.match(permissive, /Calcium material\s+269\.078/);
  assert.match(permissive, /solver\.diagnostic\.targetDeviation Ca 100 60 -40/);
  assert.match(permissive, /solver\.diagnostic\.manualAdvisory/);
  assert.equal(JSON.stringify(result), before);
  assert.equal(buildReviewedSolverPrintableText(options), strict);
  // Non-nutrient delivery blockers remain authoritative even when the farmer opts in.
  const blocked = { ...result, delivery_checks: { ...result.delivery_checks, can_export_manual: false, blocking_reasons: ["pair_risk"] } };
  assert.equal(manualReportAllowed(blocked), false);
  const farmerDraft = buildReviewedSolverPrintableText({ ...options, result: blocked, farmerReport: true });
  assert.match(farmerDraft, /solver\.farmer\.state_blocked/);
  assert.match(farmerDraft, /solver\.farmer\.safetyReviewNotice/);
  assert.match(farmerDraft, /solver\.farmer\.prepDraft/);
  assert.doesNotMatch(farmerDraft, /solver\.farmer\.(?:prepStepWater|prepStepAcid|prepStepFertilizer|prepStepFinish|prepSequence)(?:\s|$)/);
  assert.equal(farmerDraft.match(/Calcium material/g).length, 1);
  assert.doesNotMatch(farmerDraft, /draft_only|reportStatus\.draft/);
  assert.match(farmerDraft, /solver\.farmer\.pair_risk/);
  assert.doesNotMatch(buildReviewedSolverPrintableText({ ...options, result: blocked, allowManualReport: true }), /Calcium material/);
  const unknown = { ...result, nutrient_diagnostics: { ...result.nutrient_diagnostics, manual_nutrient_limits: { can_export_with_warning: false } } };
  assert.equal(manualReportAllowed(unknown), false);
  assert.doesNotMatch(buildReviewedSolverPrintableText({ ...options, result: unknown, allowManualReport: true }), /Calcium material/);
});

test("independent farmer report excludes retired external laboratory annotations", () => {
  const result = {
    nutrient_diagnostics: {
      feasibility: { application_status: "draft_only", warnings: [] },
      elements: { Ca: { water_state: "reported", water_known_contribution_mg_per_l: 0 } },
      lab_priority_review: {
        soil_linked: true,
        tissue_linked: true,
        decisions: [
          { element: "K", applied: true, direction: "over", priority: 1, evidence: [{ laboratory: "soil", value: 120, unit: "mg/kg" }] },
          { element: "N_total", applied: false, reason: "no_active_target", evidence: [{ laboratory: "tissue", value: 2, unit: "%" }] },
        ],
      },
    },
  };
  const labels = { "water.title": "آزمایش آب", "contextTools.soil": "آزمایش خاک", "contextTools.tissue": "بافت گیاه" };
  const translate = (key, params = {}) =>
    (solverReports.fa[key] ?? labels[key] ?? key).replace("{status}", params.status ?? "");
  const text = buildReviewedSolverPrintableText({ result, units: createUnitService(), t: translate, liters: 10 });
  assert.match(text, /^وضعیت نسخه — پیش‌نویس/m);
  assert.match(text, /^آزمایش آب — در محاسبه استفاده شد$/m);
  assert.doesNotMatch(text, /آزمایش خاک|بافت گیاه|tissue\.labPriority|120 mg\/kg/);
  assert.doesNotMatch(text, /نسخه قابل اجرا/);
});

test("farmer report reserves executable status for verified targets and an approved exportable delivery plan", () => {
  const units = createUnitService();
  const result = {
    nutrient_diagnostics: {
      feasibility: { application_status: "verified_targets", warnings: [] },
      elements: { Ca: { water_state: "assumed_zero_ro", water_known_contribution_mg_per_l: 0 } },
    },
    delivery_checks: { can_apply: true, blocking_reasons: [] },
    delivery_plan: { exportable: true, mode: "direct", liters: 10, tanks: [], findings: [], ingredients: [] },
  };
  const translate = (key, params = {}) => [key, params.status].filter(Boolean).join(" ");
  const status = value => buildReviewedSolverPrintableText({ result: value, units, t: translate, liters: 10 });
  assert.match(status(result), /^solver\.reportStatus\.title solver\.reportStatus\.executable/m);
  assert.match(status(result), /water\.title — solver\.reportStatus\.waterUnquantified/);
  assert.doesNotMatch(status(result), /contextTools\.(soil|tissue)/);
  const unchecked = status({ ...result, delivery_plan: undefined, delivery_checks: undefined });
  assert.match(unchecked, /^solver\.reportStatus\.title solver\.reportStatus\.draft/m);
  assert.match(unchecked, /solver\.reportStatus\.deliveryUnverified/);
  const blocked = status({ ...result, delivery_checks: { can_apply: false, blocking_reasons: ["pair_risk"] } });
  assert.match(blocked, /^solver\.reportStatus\.title solver\.reportStatus\.draft/m);
  const wue = {
    ...result,
    nutrient_diagnostics: {
      ...result.nutrient_diagnostics,
      feasibility: { application_status: "draft_only", warnings: [] },
      tissue_wue_draft: {},
    },
  };
  assert.doesNotMatch(status(wue), /contextTools\.tissue|tissue\.wueDraft/);
  assert.doesNotMatch(status(wue), /solver\.reportStatus\.executable/);
});

test("structured farmer report retains archived material units, unverified bounds and translated blocking reasons",()=>{
  const units=createUnitService();
  const result={fertilizers:[{name:"Archived liquid",grams:20},{name:"Tiny solid",grams:0.0000000047476}],
    targets_mg_per_l:{N_total:100},nutrient_diagnostics:{feasibility:{application_status:"draft_only",warnings:[]},elements:{N_total:{water_mg_per_l:null,water_known_contribution_mg_per_l:0,final_mg_per_l:null,final_known_contribution_mg_per_l:99,fertilizer_mg_per_l:99}}},
    delivery_checks:{can_apply:false,blocking_reasons:["pair_risk","delivered_targets_unverified"]}};
  const t=(key,params={})=>[farmerNutritionMessages.en[key]??key,...Object.values(params)].join(" ");
  const model=buildPracticalFarmerDocument({result,t,units,liters:1000,fertilizerKinds:{"Archived liquid":"liquid","Tiny solid":"solid"}});
  assert.equal(model.verified,false);
  const doses=model.sections.find(s=>s.key==="doses");
  assert.deepEqual(doses.rowMeta,[{name:"Archived liquid",amount:20,unit:"mL"},{name:"Tiny solid",amount:0.0000000047476,unit:"g"}]);
  assert.equal(doses.rows[0][1],"20 mL");
  assert.match(doses.rows[1][1],/^\d+(?:\.\d+)? µg$/);
  assert.ok(Number.parseFloat(doses.rows[1][1])>0);
  assert.equal(model.status,"blocked");
  assert.ok(farmerDocumentText(model).includes(farmerNutritionMessages.en["solver.farmer.delivered_targets_unverified"]));
  assert.ok(farmerDocumentText(model).includes(farmerNutritionMessages.en["solver.farmer.pair_risk"]));
  assert.match(model.sections.find(s=>s.key==="comparisonSummary").rows.find(r=>r[0]==="N")[3],/^≥/);
  assert.ok(farmerDocumentText(model).includes(farmerNutritionMessages.en["solver.farmer.prepDraft"]));
});
