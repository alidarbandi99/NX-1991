const assert = require("node:assert/strict");
const { copyResultText } = require("./stock_copy_smoke.cjs");
const fs = require("node:fs");
const { URL } = require("node:url");
const { chromium } = require("playwright");

const candidates = process.platform === "win32"
  ? ["C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe", "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe"]
  : ["/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"];
const executablePath = process.env.HORTICALC_BROWSER_PATH || candidates.find(candidate => fs.existsSync(candidate));
const baseUrl = process.env.HORTICALC_TEST_URL || "http://127.0.0.1:8765";

async function downloadText(page, selector) {
  const pending = page.waitForEvent("download");
  await page.locator(selector).click();
  const file = await pending;
  return fs.readFileSync(await file.path(), "utf8");
}

async function targets(page) {
  return page.locator("#solverTargetsTable tbody input").evaluateAll(inputs => inputs.map(input => input.value));
}

async function verifyWaterLab(page) {
  await page.locator("[data-shell-view='water']").click();
  const nutritionCalcium = page.locator("#waterValuesTable [data-water-key='Ca']");
  const originalCalcium = await nutritionCalcium.inputValue();
  await page.locator("#openWaterTest").click();
  await page.locator("#waterLab [data-water-tab=analysis]").click();
  const calcium = page.locator("#waterLabMeasure-Ca");
  await calcium.fill("۸۰");
  await page.locator("#waterLabName").fill("Irrigation sample");
  await page.locator("#waterLabUse").selectOption("surface");
  await page.locator("#waterLabMeasure-ECw").fill("1.2");
  await page.locator('#waterLab [data-water-measurement-group="all"]').click();
  await page.locator("#waterLabMeasure-Cd").fill("0.02");
  await page.locator("#waterLabMeasure-B").fill("<0.1");
  await page.locator("#waterLabInterpret").click();
  await page.locator("#waterLabAnalysisReport:not([disabled])").waitFor();
  await page.locator("#waterLabAnalysisReport").click();
  await page.locator("#waterLabReportDownload:not([disabled])").waitFor();
  const report = await downloadText(page, "#waterLabReportDownload");
  assert.match(report, /Irrigation sample/);
  assert.match(report, /1\.2 dS\/m/);
  assert.match(report, /0\.02 mg\/L/);
  assert.match(report, /0\.01 mg\/L/);
  assert.match(report, /<0\.1/);
  assert.match(report, /fao\.org/);
  await page.evaluate(() => {
    globalThis.print = () => {
      document.body.dataset.waterPrint = document.querySelector("#sciencePrintableSheet").textContent;
      globalThis.dispatchEvent(new globalThis.Event("afterprint"));
    };
  });
  await page.locator("#waterLabReportPrint").click();
  assert.match(await page.locator("body").getAttribute("data-water-print"), /Irrigation sample/);
  await page.locator("#waterLab [data-water-tab=analysis]").click();
  await page.locator("#waterLabSave").click();
  await page.locator("#waterLabReset").click();
  assert.equal(await calcium.inputValue(), "");
  assert.equal(await page.locator("#waterLabReportDownload").isDisabled(), true);
  await page.locator("#waterLab [data-water-tab=history]").click();
  await page.locator("#waterLabSamples").selectOption("0");
  await page.locator("#waterLabLoad").click();
  await page.locator("#waterLabAnalysisReport:not([disabled])").waitFor();
  await page.locator("#waterLabAnalysisReport").click();
  await page.locator("#waterLabReportDownload:not([disabled])").waitFor();
  assert.equal(await calcium.inputValue(), "80");
  await page.locator("#waterLab [data-water-tab=history]").click();
  await page.locator("#waterLabSamples").selectOption("0");
  await page.locator("#waterLabDelete").click();
  assert.equal(await page.locator("#waterLabSamples option").count(), 1);
  assert.equal(await page.locator("#waterLab [data-shell-view='water'], #waterLab [data-dashboard-route='water']").count(), 0);
  await page.locator("#waterLab .wl-desktop-rail [data-dashboard-route='home']").click();
  await page.locator("#homeDashboard .home-v7-rail [data-dashboard-route='solver']").click();
  await page.locator("[data-shell-view='water']").click();
  assert.equal(await nutritionCalcium.inputValue(), originalCalcium);
}

async function verifySoil(page) {
  await page.locator("#openSoilTest").click();
  const field = page.locator('#soilMeasurements input[aria-label="P"]');
  await field.waitFor();
  assert.equal(await page.locator("#soilNutritionEnabled").isChecked(), false);
  assert.equal(await page.locator("#soilReference").inputValue(), "iran_lab_general");
  if (await page.locator("#soilAdvancedEntry").isVisible()) await page.locator("#soilAdvancedEntry").check();
  assert.equal(await page.locator("#soilReference").isVisible(), true);
  await page.locator("#soilReference").selectOption("iran_calcareous_olsen");
  await page.locator("#soilReference").selectOption("iran_lab_general");
  if (await page.locator("#soilAdvancedEntry").isVisible()) await page.locator("#soilAdvancedEntry").check();
  await page.locator("#soilCrop").fill("pepper");
  await page.locator("#soilStage").fill("fruiting");
  await page.locator("#soilDepthStart").fill("0");
  await page.locator("#soilDepthEnd").fill("30");
  await page.locator("#soilLabNumber").fill("Lab-1");
  await page.locator("#soilField").fill("North");
  await page.locator("#soilSamplingDate").fill("2026-03-10");
  await page.locator("#soilAnalysisDate").fill("2026-03-12");
  await page.locator("#soilYield").fill("6.5");
  await page.locator('#soilMeasurements input[aria-label="pH"]').fill("7.2");
  await page.locator('#soilMeasurements tr:has(input[aria-label="pH"]) select').selectOption("water_1_2_5");
  await field.fill("5");
  if (await page.locator("#soilAdvancedEntry").isVisible()) await page.locator("#soilAdvancedEntry").check();
  await page.locator('#soilMeasurements tr:has(input[aria-label="P"]) select').selectOption("olsen");
  await page.locator("#soilCalculate").click();
  await page.locator("#soilReportDownload:not([disabled])").waitFor();
  assert.match(await downloadText(page, "#soilReportDownload"), /5 mg\/kg_dry_soil/);
  assert.equal(await page.locator("#soilReportPrint").isEnabled(), true);
  assert.match(await downloadText(page, "#soilReportPdf"), /^%PDF-1\.4/);
  await page.locator("#soilSampleName").fill("Soil acceptance sample");
  await page.locator("#soilSampleSave").click();
  assert.match(await page.locator("#soilOverview").innerText(), /7\.2/);
  await page.locator("#soilSampleName").fill("Soil second sample");
  await page.locator("#soilSampleSave").click();
  await page.locator("#soilSavedSample").selectOption("0");
  await page.locator("#soilCompareWith").selectOption("1");
  await page.locator("#soilCompare").click();
  assert.match(await page.locator("#soilComparison").innerText(), /Soil second sample/);
  await page.locator("#soilSearch").fill("second");
  assert.equal(await page.locator("#soilSavedSample option").count(), 2);
  await page.locator("#soilSearch").fill("");
  await page.locator("#soilSavedSample").selectOption("1");
  page.once("dialog", dialog => dialog.accept());
  await page.locator("#soilSampleDelete").click();
  await page.locator("#soilReset").click();
  assert.equal(await field.inputValue(), "");
  await page.locator("#soilSavedSample").selectOption("0");
  await page.locator("#soilSampleLoad").click();
  await page.locator("#soilReportDownload:not([disabled])").waitFor();
  assert.equal(await field.inputValue(), "5");
  assert.equal(await page.locator("#soilCrop").inputValue(), "pepper");
  assert.equal(await page.locator("#soilField").inputValue(), "North");
  assert.equal(await page.locator("#soilYield").inputValue(), "6.5");
  assert.equal(await page.locator("#soilAnalysisDate").inputValue(), "2026-03-12");
  assert.equal(await page.locator("#soilDepthEnd").inputValue(), "30");
  assert.equal(await page.locator('#soilMeasurements tr:has(input[aria-label="P"]) select').inputValue(), "olsen");
  page.once("dialog", dialog => dialog.accept());
  await page.locator("#soilSampleDelete").click();
  assert.equal(await page.locator("#soilSavedSample option").count(), 1);
  await page.locator("#soilNutritionEnabled").check();
  await page.locator("[data-shell-view='solver']").click();
  await page.locator("#solverSoilContext").waitFor();
  assert.match(await page.locator("#solverSoilContextRows").innerText(), /5 mg\/kg_dry_soil/);
  await page.locator("#openSoilTest").click();
  await page.locator("#soilNutritionEnabled").uncheck();
  await page.locator("[data-shell-view='solver']").click();
  assert.equal(await page.locator("#solverSoilContext").isVisible(), false);
  await page.locator("#openSoilTest").click();
  assert.equal(await page.locator("#soilReportDownload").isEnabled(), true);
  await page.locator("#soilNutritionEnabled").check();
  await field.fill("6");
  assert.equal(await page.locator("#soilReportDownload").isDisabled(), true);
  await page.locator("[data-shell-view='solver']").click();
  assert.equal(await page.locator("#solverSoilContext").isVisible(), false);
  await page.locator("#openSoilTest").click();
  await page.locator("#soilReset").click();
  assert.equal(await field.inputValue(), "");
}

async function verifyTissue(page) {
  await page.locator("#openPlantTissue").click();
  await page.locator('#tissueProfile option[value^="f:"]').first().waitFor({ state: "attached" });
  assert.equal(await page.locator("#tissueNutritionEnabled").isChecked(), false);
  await page.locator("#tissueHistoryOpen").click();
  assert.equal(await page.locator("#tissueHistorySearch").isVisible(), true);
  await page.locator("#tissueNewSample").click();
  assert.equal(await page.locator("#tissueMode").inputValue(), "diagnosis");
  await page.locator("#tissueDiagnosisReference").selectOption("pepper_veg");
  await page.locator("#tissueSampleMatch").check();
  const field = page.locator('[data-tissue-element="N"]');
  await field.fill("2");
  await page.locator('[data-tissue-element="P"]').fill("0.3");
  await page.locator('[data-tissue-element="K"]').fill("4");
  await page.locator("#tissueCalculate").click();
  await page.locator("#tissueReportDownload:not([disabled])").waitFor();
  assert.match(await downloadText(page, "#tissueReportDownload"), /DRIS/);
  for (const kind of ["bars", "radar", "distribution", "gauge"]) assert.equal(await page.locator(`[data-tissue-chart="${kind}"] svg`).count(), 1);
  assert.equal(await page.locator('[data-tissue-chart="bars"] rect[data-element]').count(), 3);
  const pdfPending = page.waitForEvent("download");
  await page.locator("#tissueReportPdf").click();
  const pdf = await pdfPending;
  assert.match(pdf.suggestedFilename(), /tissue-report\.pdf$/);
  assert.equal(fs.readFileSync(await pdf.path()).subarray(0, 8).toString(), "%PDF-1.4");
  await page.locator("#tissueDiagnosisName").fill("Acceptance sample");
  await page.locator("#tissueSampleDate").fill("2026-03-10");
  await page.locator("#tissueSampleGroup").fill("North field");
  await page.locator("#tissueDiagnosisSave").click();
  await page.locator("#tissueNutritionEnabled").check();
  await page.locator("#tissueReset").click();
  assert.equal(await page.locator("#tissueNutritionEnabled").isChecked(), false);
  assert.equal(await field.inputValue(), "");
  await page.locator("#tissueSavedDiagnosis").selectOption("0");
  await page.locator("#tissueNutritionEnabled").check();
  await page.locator("#tissueDiagnosisLoad").click();
  assert.equal(await page.locator("#tissueNutritionEnabled").isChecked(), false);
  await page.locator("#tissueReportDownload:not([disabled])").waitFor();
  assert.equal(await field.inputValue(), "2");
  assert.equal(await page.locator("#tissueSampleMatch").isChecked(), true);
  assert.equal(await page.locator("#tissueDiagnosisName").inputValue(), "Acceptance sample");
  assert.equal(await page.locator("#tissueSampleDate").inputValue(), "2026-03-10");
  assert.equal(await page.locator("#tissueSampleGroup").inputValue(), "North field");
  await field.fill("3");
  assert.equal(await page.locator("#tissueReportPdf").isDisabled(), true);
  assert.equal(await page.locator("#tissueViewReport").isDisabled(), true);
  await page.locator("#tissueDiagnosisName").fill("Second sample");
  await page.locator("#tissueSampleDate").fill("2026-03-20");
  await page.locator("#tissueCalculate").click();
  await page.locator("#tissueDiagnosisSave:not([disabled])").waitFor();
  await page.locator("#tissueDiagnosisSave").click();
  assert.equal(await page.locator("#tissueHistoryTrend svg circle").count(), 2);
  assert.equal(await page.locator("#tissueHistoryTrend svg polyline").count(), 1);
  assert.equal(await page.locator("#tissueHistoryMultiTrend svg polyline").count(), 3);
  assert.equal(await page.locator("#tissueOverviewSamples").innerText(), "2");
  assert.equal(await page.locator("#tissueOverviewDate").innerText(), "2026-03-20");
  assert.match(await page.locator("#tissueHistoryTrend").innerText(), /2026-03-10/);
  assert.match(await page.locator("#tissueHistoryTrend").innerText(), /2026-03-20/);
  await page.locator("#tissueHistorySearch").fill("Second sample");
  assert.equal(await page.locator("#tissueHistoryTable tbody tr").count(), 1);
  await page.locator("#tissueHistorySearch").fill("");
  await page.locator("#tissueDiagnosisName").fill("Updated sample");
  await page.locator("#tissueDiagnosisUpdate").click();
  assert.equal(await page.locator("#tissueOverviewSamples").innerText(), "2");
  assert.match(await page.locator("#tissueHistoryTable").innerText(), /Updated sample/);
  await page.locator("#tissueDiagnosisDuplicate").click();
  await page.locator("#tissueDiagnosisSave:not([disabled])").waitFor();
  assert.equal(await page.locator("#tissueDiagnosisName").inputValue(), "");
  assert.equal(await page.locator("#tissueDiagnosisUpdate").isDisabled(), true);
  page.once("dialog", dialog => dialog.accept());
  await page.locator("#tissueDiagnosisDelete").click();
  await page.locator("#tissueSavedDiagnosis").selectOption("0");
  await page.locator("#tissueDiagnosisLoad").click();
  await page.locator("#tissueReportDownload:not([disabled])").waitFor();
  page.once("dialog", dialog => dialog.accept());
  await page.locator("#tissueDiagnosisDelete").click();
  assert.equal(await page.locator("#tissueSavedDiagnosis option").count(), 1);
  assert.equal(await page.locator("#tissueReportPrint").isEnabled(), true);
  await page.locator("#tissueNutritionEnabled").check();
  await page.locator("[data-shell-view='solver']").click();
  await page.locator("#solverTissueContext").waitFor();
  assert.match(await page.locator("#solverTissueContextRows").innerText(), /pepper_veg/);
  await page.locator("#openPlantTissue").click();
  await page.locator("#tissueNutritionEnabled").uncheck();
  await page.locator("[data-shell-view='solver']").click();
  assert.equal(await page.locator("#solverTissueContext").isVisible(), false);
  await page.locator("#openPlantTissue").click();
  assert.equal(await page.locator("#tissueReportDownload").isEnabled(), true);
  await page.locator("#tissueNutritionEnabled").check();
  await field.fill("3");
  assert.equal(await page.locator("#tissueReportDownload").isDisabled(), true);
  await page.locator("[data-shell-view='solver']").click();
  assert.equal(await page.locator("#solverTissueContext").isVisible(), false);
  await page.locator("#openPlantTissue").click();
  await page.locator("#tissueMode").selectOption("tissue");
  await page.locator("#tissueProfile").selectOption("f:0");
  assert.ok(await page.locator('[data-tissue-element="N"]').inputValue());
  await page.locator("#tissueWue").fill("3");
  const baselineTargets = await targets(page);
  await page.locator('[data-tissue-element="N"]').fill("4");
  await page.locator('[data-tissue-element="K"]').fill("2");
  await page.locator('[data-tissue-element="Fe"]').fill("");
  await page.locator("#tissueNutritionEnabled").check();
  await page.locator("#tissueCalculate").click();
  await page.locator("#tissueReportDownload:not([disabled])").waitFor();
  assert.match(await downloadText(page, "#tissueReportDownload"), /WUE/);
  await page.locator("[data-shell-view='solver']").click();
  assert.equal(await page.locator('[data-target-key="N_total"]').inputValue(), "120");
  assert.equal(await page.locator('[data-target-key="K"]').inputValue(), "60");
  assert.equal(await page.locator('[data-target-key="Fe"]').inputValue(), "");
  assert.equal(await page.locator('[data-target-key="N_NO3"]').inputValue(), "");
  assert.equal(await page.locator('[data-target-key="K"]').isDisabled(), true);
  await page.locator("#solverAllowedClear").click();
  await page.locator('#solverAllowedFertilizers [data-fertilizer-name="KNO₃"]').click();
  assert.equal(await page.locator('#solverAllowedFertilizers [data-fertilizer-name="KNO₃"]').getAttribute("aria-selected"), "true");
  const wueResponse = page.waitForResponse(response => new URL(response.url()).pathname === "/solve" && response.request().method() === "POST");
  await page.locator("#solveBtn").click();
  const solved = await wueResponse;
  assert.equal(solved.status(), 200, await solved.text());
  assert.equal(solved.request().postDataJSON().tissue_wue.wue_g_dry_per_l, 3);
  assert.equal(solved.request().postDataJSON().targets.N_total, 120);
  assert.equal(solved.request().postDataJSON().targets.K, 60);
  assert.equal((await solved.json()).nutrient_diagnostics.tissue_wue_draft.field_use_approved, false);
  await page.locator("#copySolverResults:not([disabled])").waitFor();
  assert.equal(await page.locator("#applySolverToCalculatorInline").isDisabled(), true);
  assert.equal(await page.locator("#makeSolverStocks").isDisabled(), true);
  await page.locator("#openPlantTissue").click();
  await page.locator("#tissueNutritionEnabled").uncheck();
  assert.equal(await page.locator("#tissueReportDownload").isEnabled(), true);
  await page.locator("[data-shell-view='solver']").click();
  assert.deepEqual(await targets(page), baselineTargets);
  assert.equal(await page.locator("#copySolverResults").isDisabled(), true);
  await page.locator("#openPlantTissue").click();
  await page.locator("#tissueReset").click();
  assert.equal(await page.locator("#tissueReportDownload").isDisabled(), true);
  assert.equal(await page.locator("#tissueReportPdf").isDisabled(), true);
}

async function copyNutritionReport(page) {
  const confirmation = page.locator("#copySolverResultsStatus", { hasText: "Copied" });
  return copyResultText(page, "#copySolverResults", { confirmation, normalize: false });
}

async function solveLinkedReport(page) {
  const pending = page.waitForResponse(response => new URL(response.url()).pathname === "/solve" && response.request().method() === "POST");
  await page.locator("#solveBtn").click();
  const response = await pending;
  assert.equal(response.status(), 200, await response.text());
  await page.locator("#copySolverResults:not([disabled])").waitFor();
  return response;
}

async function verifyCombinedNutritionReport(page) {
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.locator("#openSoilTest").click();
  const phosphorus = page.locator('#soilMeasurements input[aria-label="P"]');
  await phosphorus.waitFor();
  if (await page.locator("#soilAdvancedEntry").isVisible()) await page.locator("#soilAdvancedEntry").check();
  await page.locator("#soilCrop").fill("pepper");
  await page.locator("#soilStage").fill("fruiting");
  await page.locator("#soilDepthStart").fill("0");
  await page.locator("#soilDepthEnd").fill("30");
  await phosphorus.fill("5");
  if (await page.locator("#soilAdvancedEntry").isVisible()) await page.locator("#soilAdvancedEntry").check();
  await page.locator('#soilMeasurements tr:has(input[aria-label="P"]) select').selectOption("olsen");
  await page.locator("#soilNutritionEnabled").check();
  await page.locator("#soilCalculate").click();
  await page.locator("#soilReportDownload:not([disabled])").waitFor();
  await page.locator("#openPlantTissue").click();
  await page.locator("#tissueMode").selectOption("diagnosis");
  await page.locator("#tissueDiagnosisReference").selectOption("pepper_veg");
  await page.locator("#tissueSampleMatch").check();
  await page.locator('[data-tissue-element="N"]').fill("2");
  await page.locator("#tissueNutritionEnabled").check();
  await page.locator("#tissueCalculate").click();
  await page.locator("#tissueReportDownload:not([disabled])").waitFor();
  await page.locator("[data-shell-view='solver']").click();
  await page.locator("#solverSoilContext").waitFor();
  await page.locator("#solverTissueContext").waitFor();
  const advanced = page.locator("details.solver-advanced-config");
  if ((await advanced.getAttribute("open")) === null) {
    await advanced.locator("summary").click();
  }
  await page.locator("#solverAutoApply").uncheck();
  await page.locator("#solverAutoRecommend").uncheck();
  await page.locator('[data-target-key="K"]').fill("50");
  await page.locator('[data-target-key="N_total"]').fill("100");
  await page.locator('[data-target-key="P"]').fill("20");
  await page.locator("#solverAllowedClear").click();
  await page.locator('#solverAllowedFertilizers [data-fertilizer-name="KNO₃"]').click();
  assert.equal(await page.locator('#solverAllowedFertilizers [data-fertilizer-name="KNO₃"]').getAttribute("aria-selected"), "true");
  const response = await solveLinkedReport(page);
  assert.ok(response.request().postDataJSON().lab_context.soil);
  assert.ok(response.request().postDataJSON().lab_context.tissue);
  assert.equal(response.request().postDataJSON().lab_context.tissue_priority, 1);
  const review = (await response.json()).nutrient_diagnostics.lab_priority_review;
  assert.equal(review.soil_linked, true);
  assert.equal(review.tissue_linked, true);
  assert.equal(review.field_use_approved, false);
  let report = await copyNutritionReport(page);
  assert.match(report, /5 mg\/kg_dry_soil/);
  assert.match(report, /pepper_veg/);
  const savedReport = await downloadText(page, "#downloadSolverReport");
  assert.match(savedReport, /5 mg\/kg_dry_soil/);
  assert.match(savedReport, /pepper_veg/);
  assert.equal(await page.locator("#makeSolverStocks").isDisabled(), true);
  await page.locator("#reviewSolverLabIndustrial").click();
  await page.locator("#stockLabReview").waitFor();
  assert.match(await page.locator("#stockLabReviewText").innerText(), /pepper_veg/);
  assert.match(await page.locator("#stockLabReviewText").innerText(), /5 mg\/kg_dry_soil/);
  assert.equal(await page.locator("#stockOutput").isVisible(), false);
  assert.equal(await page.locator("#updateStocks").isVisible(), false);
  assert.equal(await page.locator("#industrialStopDock button").isDisabled(), true);
  const industrialReport = await downloadText(page, "#stockLabReviewDownload");
  assert.equal(industrialReport, savedReport);
  await page.locator("#stockLabReviewBack").click();
  await page.locator("#solverMode").waitFor();
  await page.locator("#openSoilTest").click();
  await page.locator("#soilNutritionEnabled").uncheck();
  assert.equal(await page.locator("#soilReportDownload").isEnabled(), true);
  await page.locator("#openPlantTissue").click();
  await page.locator("#tissueNutritionPriority").selectOption("2");
  await page.locator("[data-shell-view='solver']").click();
  const tissueOnly = await solveLinkedReport(page);
  assert.equal(tissueOnly.request().postDataJSON().lab_context.soil, undefined);
  assert.equal(tissueOnly.request().postDataJSON().lab_context.tissue_priority, 2);
  const tissueReview = (await tissueOnly.json()).nutrient_diagnostics.lab_priority_review;
  assert.equal(tissueReview.tissue_linked, true);
  assert.equal(tissueReview.tissue_priority, 2);
  report = await copyNutritionReport(page);
  assert.doesNotMatch(report, /5 mg\/kg_dry_soil/);
  assert.match(report, /pepper_veg/);
  await page.locator("#openPlantTissue").click();
  await page.locator("#tissueNutritionEnabled").uncheck();
  assert.equal(await page.locator("#tissueReportDownload").isEnabled(), true);
  await page.locator("[data-shell-view='solver']").click();
  const disconnected = await solveLinkedReport(page);
  assert.equal(disconnected.request().postDataJSON().lab_context, undefined);
  assert.equal((await disconnected.json()).nutrient_diagnostics.lab_priority_review, undefined);
  report = await copyNutritionReport(page);
  assert.doesNotMatch(report, /pepper_veg|5 mg\/kg_dry_soil/);
  await page.locator("#openSoilTest").click();
  await page.locator("#soilReset").click();
  await page.locator("#openPlantTissue").click();
  await page.locator("#tissueReset").click();
}

async function verifyClimateClipboard(page) {
  await page.locator("#languageSelect").selectOption("en");
  const originWorkspace = await page.locator(".app-shell").getAttribute("data-workspace");
  await page.locator("#openClimate").click();
  const climatePanel = page.locator('#climateDetailPanel[data-navigation-key="readings"]');
  await climatePanel.waitFor({ state: "visible" });
  for (const [key, value] of Object.entries({air_temp_c: "25", rh_percent: "70", leaf_temp_c: "23"})) {
    const field = climatePanel.locator('input[aria-label="' + key + '"]');
    assert.equal(await field.count(), 1);
    await field.fill(value);
  }
  await climatePanel.locator("#climateApplyReading").click();
  await climatePanel.waitFor({ state: "hidden" });
  assert.equal(await page.locator(".app-shell").getAttribute("data-workspace"), originWorkspace);
  // The direct desktop shortcut returns to its originating workspace after Apply.
  await page.locator("#openClimate").click();
  await climatePanel.waitFor({ state: "visible" });
  await page.locator("#climateTools details").evaluate(el => { el.open = true; });
  await page.locator('#climateTools [data-cl-action="report"]').click();
  await page.locator('#climateDetailPanel[data-navigation-key="report"]').waitFor({ state: "visible" });
  await page.locator("#climateCopy:not([disabled])").waitFor();
  assert.match(await page.locator("#climateOverviewMetrics").innerText(), /CO₂|CO2/);
  assert.equal(await page.locator("#climateOverviewMetrics .lab-gauge").count(), 1);
  const nativeText = await copyResultText(page, "#climateCopy", { contains: "Agrinest NutriLab" });
  assert.match(nativeText, /0\.592/);
  const textareaCount = await page.locator("#climateDetailPanel textarea").count();
  const clipboard = await page.evaluateHandle(() => globalThis.navigator.clipboard);
  await clipboard.evaluate(device => device.writeText(""));
  try {
    // Exercise the real browser's fallback selection and copy in a modal,
    // without replacing execCommand or generating a fake clipboard result.
    await page.evaluate(() => Object.defineProperty(globalThis.navigator, "clipboard", { configurable: true, value: undefined }));
    await page.locator("#climateCopy").click();
    const copied = await clipboard.evaluate(device => device.readText());
    assert.equal(copied.replace(/\r\n?/g, "\n"), nativeText);
    assert.equal(await page.locator("#climateDetailPanel textarea").count(), textareaCount);
  } finally {
    await page.evaluate(() => { delete globalThis.navigator.clipboard; });
    await clipboard.dispose();
  }
  await page.keyboard.press("Escape");
}

if (require.main === module) (async () => {
  if (!executablePath) throw new Error("Chrome or Chromium is required");
  const browser = await chromium.launch({ headless: true, executablePath });
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
  const errors = [];
  page.on("pageerror", error => errors.push(String(error)));
  try {
    await page.goto(baseUrl, { waitUntil: "networkidle" });
    await page.locator('#apiStatus[data-state="ready"]').waitFor({ state: "attached" });
    await page.locator('#homeDashboard .home-v7-rail [data-dashboard-route="solver"]').click();
    const before = await targets(page);
    await verifyWaterLab(page);
    await verifySoil(page);
    await verifyTissue(page);
    await page.locator("[data-shell-view='solver']").click();
    assert.deepEqual(await targets(page), before);
    await verifyCombinedNutritionReport(page);
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.locator("#openWaterTest").click();
      assert.equal(await page.locator("#waterLab").isVisible(), true);
      assert.equal(await page.locator("#soilTestDialog").isVisible(), false);
      if (width < 760) {
        await page.locator('#mobileAppNavigation [data-dashboard-route="modules"]').click();
        await page.locator('#mobileModules .dash-module-card[data-dashboard-route="soil"]').click();
      } else {
        await page.locator("#waterLabSoilRoute").click();
      }
      assert.equal(await page.locator("#waterLab").isVisible(), false);
      assert.equal(await page.locator("#soilTestDialog").isVisible(), true);
      assert.equal(await page.locator("#plantTissueDialog").isVisible(), false);
      if (width < 760) {
        const tabs = page.locator("#soilTestDialog .sl-tabs button");
        assert.equal(await tabs.count(), 5);
        await page.locator("#soilTestDialog .sl-tabs [data-sl-go=overview]").click();
        const colors = await tabs.evaluateAll(items => items.map(button => ({ active: button.hasAttribute("aria-current"), background: globalThis.getComputedStyle(button).backgroundColor, image: globalThis.getComputedStyle(button).backgroundImage })));
        assert.equal(colors.filter(item => item.active).length, 1);
        const activeSurface = await tabs.first().evaluate(button => {
          const probe = document.createElement("span");
          probe.style.backgroundColor = "var(--ag-active)";
          button.append(probe);
          const expected = globalThis.getComputedStyle(probe).backgroundColor;
          probe.remove();
          return expected;
        });
        assert.equal(colors[0].active, true);
        assert.equal(colors[0].background, activeSurface);
        assert.equal(colors[0].image, "none");
        for (const item of colors.slice(1)) {
          assert.equal(item.background, "rgba(0, 0, 0, 0)");
          assert.equal(item.image, "none");
        }
        assert.equal(await page.locator("#soilTestDialog .sl-status button").evaluate(button => globalThis.getComputedStyle(button).backgroundColor), "rgba(0, 0, 0, 0)");
        for (const key of ["texture", "fertility", "history", "analysis", "overview"]) {
          const tab = page.locator(`#soilTestDialog .sl-tabs [data-sl-go="${key}"]`);
          await tab.click();
          assert.equal(await tab.getAttribute("aria-current"), "page");
          assert.equal(await page.locator("#soilTestDialog").getAttribute("data-sl-page"), key);
        }
        await page.locator("#soilTestDialog .sl-status button").click();
        const soilBank = page.locator("#soilBankPage");
        await soilBank.waitFor();
        assert.equal(await soilBank.getAttribute("data-navigation-key"), "soilReference");
        assert.equal(await soilBank.locator("[data-bank-value]").count(), await page.locator("#soilReference option:not([disabled])").count());
        await page.waitForFunction(() => document.querySelector("#soilBankPage").contains(document.activeElement));
        await page.keyboard.press("Escape");
        await soilBank.waitFor({ state: "hidden" });
        assert.equal(await page.locator("#soilTestDialog").getAttribute("data-sl-page"), "overview");
        await page.locator("#soilTestDialog .sl-tabs [data-sl-go=overview]").click();
        await page.locator("#soilTestDialog .sl-actions [data-sl-go=compare]").click();
        await page.locator("#soilSavedSample").waitFor();
        await page.locator("#soilCompareWith").waitFor();
        await page.locator("#soilTestDialog .sl-tabs [data-sl-go=overview]").click();
        await page.locator("#soilTestDialog .sl-actions [data-sl-go=report]").click();
        await page.locator("#soilReportDownload").waitFor();
        await page.locator("#soilTestDialog .sl-tabs [data-sl-go=overview]").click();
      }
      await page.locator("#openPlantTissue").click();
      assert.equal(await page.locator("#plantTissueDialog").isVisible(), true);
      assert.equal(await page.locator("#soilTestDialog").isVisible(), false);
    }
    await page.locator(".rail-settings").evaluate(element => { element.open = true; });
    const translated = new Set();
    for (const locale of ["en", "fa", "de", "es", "nl", "zh"]) {
      await page.locator("#languageSelect").selectOption(locale);
      await page.waitForFunction(value => document.documentElement.lang === value, locale);
      const label = await page.locator("#tissueReportDownload").innerText();
      assert.ok(label && label !== "tissue.reportDownload");
      translated.add(label);
      const ref = page.locator('#tissueDiagnosisReference option[value="uaf_potato_early"]');
      assert.ok(await ref.textContent());
      if (locale === "de") assert.match(await ref.textContent(), /30,48 cm/);
      assert.equal(await page.locator("html").getAttribute("dir"), locale === "fa" ? "rtl" : "ltr");
    }
    assert.equal(translated.size, 6);
    await page.locator("#languageSelect").selectOption("de");
    await page.locator("#openSoilTest").click();
    const soil = page.locator("#soilTestDialog");
    await soil.waitFor({state:"visible"});
    // The routed layout remains active after the mobile/desktop resize test.
    // Enter the actual analysis surface before editing a measurement.
    const analysisTab = soil.locator('.sl-tabs [data-sl-go="analysis"]');
    if (await analysisTab.isVisible()) {
      await analysisTab.click();
      assert.equal(await soil.getAttribute("data-sl-page"), "analysis");
    }
    if (await page.locator("#soilAdvancedEntry").isVisible()) await page.locator("#soilAdvancedEntry").check();
    const phosphorus = soil.locator('#soilMeasurements input[aria-label="P"]');
    await phosphorus.waitFor({state:"visible"});
    await phosphorus.fill("5");
    await soil.locator('#soilMeasurements tr:has(input[aria-label="P"]) select').selectOption("olsen");
    assert.equal(await phosphorus.inputValue(), "5");
    await page.locator("#soilCalculate").click();
    await page.locator("#soilReportDownload:not([disabled])").waitFor();
    assert.match(await downloadText(page, "#soilReportDownload"), /Phosphordüngung nach Pflanzenbedarf planen/);
    await verifyClimateClipboard(page);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });

module.exports = { verifyTissue };
