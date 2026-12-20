const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");
const { assertNutritionDirect } = require("./nutrition_direct_smoke.cjs");
const { exerciseDelivery, exerciseLiquidTemperature, exerciseAcidPopups } = require("./nutrition_preparation_smoke.cjs");
const folder = process.env.HORTICALC_NUTRITION_SCREENSHOTS;
const routes = [
  ["water","#waterValuesTable input"],["ro","#nutritionRoDraft"],
  ...["cultivation","substrates","crop","stage"].map(key=>[key,"[data-choice-value]"]),
  ["formula",".nutrition-formula-list"],["fertilizer","#solverAllowedFertilizers"],
  ["targets","#solverTargetsTable"],["nutrientLimits","#solverNutrientLimitsTable"],
  ["prepAcid",'[data-acid-edit="chemical"]'],
  ["method","#stockDeliveryMode:visible"],["comparison","[data-farmer-summary-comparison]:visible, .hint:visible"],
  ["inventory","#solverInventory"],["lot","#fertLotReview"],["chemistry","#solverSolutionChemistry"],["history","#solverHistoryCard"],
  ["report",".nutrition-report-content, .hint"],["guide",".nutrition-guide-lab"],
  ["waterBank",".nutrition-formula-list"],
  ["waterBreakdown",".table-wrap, .hint"],["output","button"],
  ["economics","#solverEconomics"],["overrides","#solverOverrides"],["advanced","#solverConfigModel"],["prepPlan","button"],
];
const specialistRoutes = { advanced: ["General","nutritionExpert"], nutrientLimits: ["General","nutritionLimits"], chemistry: ["General","nutritionChemistry"], inventory: ["Devices","nutritionUncertainty"] };
const reportRoutes = new Set(["comparison","waterBreakdown","prepPlan"]);
// The UI shows locale digits (Persian/Arabic-Indic); compare numbers by value.
const latinDigits = text => String(text).replace(/[۰-۹]/g,d=>"۰۱۲۳۴۵۶۷۸۹".indexOf(d)).replace(/[٠-٩]/g,d=>"٠١٢٣٤٥٦٧٨٩".indexOf(d));
async function closeStep(page) {
  const panel=page.locator("#nutritionDetailPanel");
  if (await panel.isVisible()) {
    if (await panel.getAttribute("data-navigation-key") === "waterBank") {
      await page.goBack();
      await page.locator('#nutritionDetailPanel[data-navigation-key="water"]').waitFor({state:"visible"});
    }
    await page.goBack();
    await panel.waitFor({state:"hidden"});
  }
  if (await page.locator("#settingsOverview").isVisible()) {
    await page.goBack();
    await page.locator("#nutritionWorkbench").waitFor({state:"visible"});
  }
}
async function openStep(page,key){
  const panel=page.locator("#nutritionDetailPanel");
  await closeStep(page);
  if (key === "waterBank") {
    await page.locator('#nutritionOverview [data-nutrition-action="water"]').click();
    await panel.locator(".nutrition-water-choose").click();
  } else if (Object.hasOwn(specialistRoutes,key)) {
    const mobileProfile = page.locator('#mobileSharedHeader [data-dashboard-route="settings"]');
    if (await mobileProfile.isVisible()) await mobileProfile.click();
    else await page.locator("#nutritionDesktopSettings").click();
    const settings=page.locator("#settingsOverview");
    await settings.waitFor();
    const [tab, route]=specialistRoutes[key];
    await settings.locator('[data-tab="'+tab+'"]').click();
    await settings.locator('[data-open="'+route+'"]').click();
  } else if (reportRoutes.has(key)) {
    await page.locator('#nutritionOverview [data-nutrition-action="report"]').click();
    await panel.waitFor({state:"visible"});
    const link=panel.locator('[data-report-detail="'+key+'"]');
    if (!(await panel.locator(".nutrition-report-content").count())) {
      await panel.locator("#nutritionDetailBody > button").click();
    }
     await link.waitFor({state:"visible"});
    await link.click();
  } else {
    await page.locator(`#nutritionOverview [data-nutrition-action="${key}"]:not([data-target-element])`).first().click();
  }
  await page.locator(`#nutritionDetailPanel[data-navigation-key="${key}"]`).waitFor({state:"visible"});
  assert.equal(await panel.getAttribute("data-navigation-key"),key);
  assert.equal(await page.locator("dialog[open]").count(),0);
  assert.equal(await panel.locator("#nutritionStepMenu, #nutritionJourney").count(),0);
  return panel;
}
async function capture(page,name){
  const panel=page.locator("#nutritionDetailPanel");
  const metrics=await panel.evaluate(el=>{
    const rect=el.getBoundingClientRect();
    const overflow=el.scrollWidth-el.clientWidth;
    const offenders=overflow>2?[...el.querySelectorAll("*")].filter(node=>node.getClientRects().length&&!node.closest(".table-wrap, .solver-target-wrap")).map(node=>({name:node.id||node.className||node.tagName,rect:node.getBoundingClientRect()})).filter(node=>node.rect.right>rect.right+1||node.rect.left<rect.left-1).slice(0,12).map(node=>node.name):[];
    return {left:rect.left,right:rect.right,viewport:globalThis.innerWidth,overflow,offenders};
  });
  assert.ok(metrics.left>=-1&&metrics.right<=metrics.viewport+1,JSON.stringify(metrics));
  assert.ok(metrics.overflow<=2,JSON.stringify(metrics));
  await saveScreenshot(page,name);
  console.log("NUTRITION_RENDER",name,JSON.stringify(metrics));
}
async function saveScreenshot(page,name){
  if(!folder)return;
  fs.mkdirSync(folder,{recursive:true});
  await page.screenshot({path:path.join(folder,name+".png"),animations:"disabled"});
}
async function download(page,button,extension){
  const pending=page.waitForEvent("download");await button.click();
  const file=await pending;assert.ok(file.suggestedFilename().endsWith(extension));
  const bytes=await fs.promises.readFile(await file.path());assert.ok(bytes.length>20);
  if(extension===".pdf")assert.equal(bytes.subarray(0,5).toString(),"%PDF-");
}
async function assertDirectPage(page, key) {
  const panel = page.locator("#nutritionDetailPanel");
  assert.equal(await panel.getAttribute("data-navigation-key"), key);
  const compact=["waterBank","soilLink","tissueLink","cultivation","substrates","crop","stage","formula","fertilizer","acid","prepAcid","method","output","prepPlan"].includes(key);
  assert.equal(await page.locator('#nutritionOverview [role="dialog"]:visible').count(), Number(compact));
  assert.equal(await page.locator("#nutritionDetailPanel:visible").count(), 1);
  assert.equal(await page.locator("#nutritionWorkbench").isVisible(), compact);
  if(compact){
    const bounds=await panel.boundingBox();
    const viewport=page.viewportSize();
    assert.ok(bounds.width<viewport.width&&bounds.height<viewport.height,"Compact panel must leave overview visible");
    assert.equal(await panel.getAttribute("aria-modal"),"true");
    const surface = await panel.evaluate(el => {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 1;
      const context = canvas.getContext("2d");
      context.fillStyle = "transparent";
      context.fillStyle = globalThis.getComputedStyle(el).backgroundColor;
      context.fillRect(0, 0, 1, 1);
      return context.getImageData(0, 0, 1, 1).data[3];
    });
    assert.equal(surface, 255, "Opaque compact panel: " + key);
    assert.equal(await page.locator(".nutrition-popup-backdrop").isVisible(),true);
  }
  assert.equal(await page.locator("#nutritionShade").count(), 0);
  assert.equal(await page.locator("dialog[open]").count(), 0);
  assert.equal(Boolean(await page.evaluate(() => globalThis.history.state?.agrinestWorkspace?.dialog)), false);
  return panel;
}
async function exerciseMainButtons(page) {
  const cards = page.locator('#nutritionOverview button[data-nutrition-action]:not([data-target-element])');
  const actions = await cards.evaluateAll(buttons => buttons.map(button => button.dataset.nutritionAction));
  const controls = new Map(routes);
  const shortcuts=page.locator("#nutritionOverview .nutrition-quick-actions .nutrition-toolbar-button");
  assert.equal(await shortcuts.count(),3);
  const shortcutStyles=await shortcuts.evaluateAll(buttons=>buttons.map(button=>{
    const rect=button.getBoundingClientRect();
    const icon=button.querySelector(".dash-icon");
    return {width:rect.width,height:rect.height,tint:button.ownerDocument.defaultView.getComputedStyle(icon).color};
  }));
  assert.ok(shortcutStyles.every(s=>s.width>=44&&s.height>=44));
  assert.ok(shortcutStyles.every(s=>Math.abs(s.width-shortcutStyles[0].width)<2));
  assert.ok(shortcutStyles.every(s=>s.tint!=="rgba(0, 0, 0, 0)")); console.log(actions);
  assert.deepEqual(actions, [
    "guide", "history", "report", "water", "ro",
    "cultivation", "substrates", "crop", "stage", "method", "formula", "fertilizer", "economics", "overrides",
    "advanced", "chemistry", "inventory", "lot", "prepAcid", "targets",
    "checks", "calculate",
  ]);
  for (const action of actions.filter(action => !["calculate","checks"].includes(action))) {
    assert.equal(await page.locator("#nutritionIndustrial").count(),0);
    const panel = await openStep(page, action);
    await assertDirectPage(page, action);
    console.log("NUTRITION_DIRECT_CARD", action);
    if(action==="guide") {
      assert.equal(await panel.locator(".nutrition-guide-step").count(),9);
      assert.match(await panel.locator(".nutrition-guide-lab").textContent(),/HCO₃.*CO₃/);
      assert.match(await panel.locator(".nutrition-guide-lab").textContent(),/Mo/);
      assert.match(await panel.locator(".nutrition-guide-lab").textContent(),/Trace/);
      assert.equal(await panel.locator("input,select").count(),0);
      assert.match(await panel.locator(".nutrition-guide").textContent(),/۳ تا ۱۲ مخزن/);
      // Approved architecture: fixed LTR application layout with natural (plaintext) text direction.
      assert.equal(await panel.locator(".nutrition-guide").getAttribute("dir"),"ltr");
      assert.equal(await panel.locator(".nutrition-guide").getAttribute("lang"),"fa");
      assert.equal(await panel.locator(".nutrition-guide p").first().evaluate(e=>e.ownerDocument.defaultView.getComputedStyle(e).unicodeBidi),"plaintext");
      await capture(page,"fa-nutrition-guide");
    }
    await panel.locator("#nutritionDetailBody").locator(controls.get(action)).first().waitFor();
    const title=panel.locator("header.detail-dialog-heading");
    assert.equal(await title.evaluate(e=>e.ownerDocument.defaultView.getComputedStyle(e).position),"static",action);
    await closeStep(page);
  }
  await cards.and(page.locator('[data-nutrition-action="checks"]')).click();
  const review=page.locator("#nutritionDetailPanel");
  await review.waitFor({state:"visible"});
  assert.equal(await review.getAttribute("data-navigation-key"),"report");
  assert.equal(await review.locator("[data-report-detail]").count(),0);
  await closeStep(page);
  for(const key of Object.keys(specialistRoutes)){
    const panel=await openStep(page,key);
    await panel.locator(controls.get(key)).waitFor();
    await closeStep(page);
  }
  // The Nutrition output/industrial cards were retired with the Nutrition-to-Industrial interface.
  assert.equal(await page.locator('#nutritionOverview [data-nutrition-action="output"]').count(),0);
  assert.equal(await page.locator("#nutritionIndustrial").count(),0);
}
async function exercisePersonalWaterBank(page) {
  const panel = await openStep(page,"waterBank");
  assert.match(await panel.locator("h2").textContent(),/انتخاب نمونه/);
  assert.equal(await page.locator('#nutritionSections [data-nutrition-action="waterBank"]').count(),0);
  assert.equal(await panel.locator("#nutritionReturn").isVisible(),false);
  assert.equal(await panel.locator("#nutritionDetailBody input, #nutritionDetailBody button").count(),0);
  // Empty bank: only the single "no saved sample" message; the test-only example sample no longer ships.
  assert.equal(await panel.locator("#nutritionDetailBody p").count(),1);
  assert.equal(await panel.locator("[data-water-profile]").count(),0);
  assert.equal(await panel.locator("#nutritionDetailBody button").count(),0);
  const pickerBounds = await panel.boundingBox();
  const viewport = page.viewportSize();
  assert.ok(pickerBounds.width <= 341 && pickerBounds.width <= viewport.width - 47,
    "Water picker must be narrow");
  assert.ok(pickerBounds.height <= Math.min(viewport.height * .45, 320) + 1,
    "Water picker must remain short");
  assert.doesNotMatch(await panel.textContent(),/Rheingauwasser|default/);
  const title=await panel.locator("header").boundingBox(),body=await panel.locator("#nutritionDetailBody").boundingBox();
  assert.ok(title.y+title.height<=body.y+1,"Detail title must not overlap body");
  assert.equal(await panel.locator("[data-water-example]").count(),0);
  await page.goBack();
  await page.locator('#nutritionDetailPanel[data-navigation-key="water"]').waitFor({state:"visible"});
  await panel.locator("#nutritionWaterInputUnit").selectOption("mg_l");
  const measured={"Ca":56,"Mg":16.8,"Na":104,"Cl":128,"CO3":0,"HCO3":220,"SO4":72,"NO3":12.4,"P":0.011,"K":3.8,"Fe":0.09,"Zn":0.073,"Mn":0.019,"Cu":0.003,"B":0.32};
  for(const [key,value] of Object.entries(measured)){
    const input=panel.locator(`[data-water-key="${key}"]`);
    await input.fill(String(value));
    assert.equal(Number(await input.inputValue()),value,key);
    assert.notEqual(await input.inputValue(),"",key);
  }
  for(const key of ["NH4","Mo","SiO2"])assert.equal(await panel.locator(`[data-water-key="${key}"]`).inputValue(),"",key);
  await openStep(page,"ro");
  // RO settings and concentrations below are explicit test-only edits, not
  // measured values from the original well-water report.
  await panel.locator("#nutritionRoDraft").fill("101");
  await panel.locator("#nutritionDetailBody > button").last().click();
  assert.equal(await panel.locator("#nutritionRoDraft").getAttribute("aria-invalid"),"true");
  await panel.locator("#nutritionRoDraft").fill("30");
  await panel.locator("#nutritionDetailBody > button").last().click();
  await panel.waitFor({state:"hidden"});
  await openStep(page,"ro");
  const roSwitch = panel.locator("#nutritionRoSwitch");
  const roCalcium = panel.locator('[data-ro-water-key="Ca"]');
  assert.equal(await roSwitch.getAttribute("aria-checked"),"false");
  assert.equal(await roCalcium.isVisible(),true);
  assert.equal(await roCalcium.isDisabled(),true);
  await roSwitch.click();
  assert.equal(await roSwitch.getAttribute("aria-checked"),"true");
  assert.equal(await roCalcium.isEnabled(),true);
  await roCalcium.fill("2");
  await panel.locator('[data-ro-water-key="Na"]').fill("4");
  await roSwitch.click();
  assert.equal(await roCalcium.isDisabled(),true);
  assert.equal(await roCalcium.inputValue(),"2");
  assert.equal(Number(await panel.locator("#nutritionRoDraft").inputValue()),30);
  await roSwitch.click();
  assert.equal(await roCalcium.isEnabled(),true);
  assert.equal(await roCalcium.inputValue(),"2");
  const unit = panel.locator("#nutritionWaterInputUnit");
  await unit.selectOption("mol_l");
  assert.ok(Math.abs(Number(await roCalcium.inputValue())-2/40.078)<1e-6);
  await roSwitch.click();
  assert.equal(await roCalcium.isDisabled(),true);
  await unit.selectOption("mg_l");
  assert.equal(await roCalcium.isDisabled(),true);
  await roSwitch.click();
  assert.ok(Math.abs(Number(await roCalcium.inputValue())-2)<1e-9);
  await panel.locator("#nutritionDetailBody > button").last().click();
  await panel.waitFor({state:"hidden"});
  await openStep(page,"water");
  await panel.locator("#waterProfileName").fill("نمونه تست ذخیره و اختلاط");
  const saved=page.waitForResponse(r=>r.url().endsWith("/water-profiles")&&r.request().method()==="POST");
  await panel.locator(".nutrition-water-choose").click();
  const response=await saved;
  assert.equal(response.status(),200);
  const payload=response.request().postDataJSON();
  assert.deepEqual(payload.mg_per_l,measured);
  assert.equal(payload.osmosis_percent,30);
  assert.deepEqual(payload.ro_mg_per_l,{Ca:2,Na:4});
  await page.waitForFunction(()=>[...document.querySelector("#waterProfileSelect").options].some(o=>o.textContent==="نمونه تست ذخیره و اختلاط"&&o.dataset.userWater==="true"));
  const file=(await response.json()).filename;
  await page.waitForFunction(filename=>document.querySelector("#waterProfileSelect").value===filename,file);
  // The bank now holds only the user's saved analysis (no shipped example); recover it through the only picker.
  await page.locator('#nutritionDetailPanel[data-navigation-key="waterBank"]').waitFor({state:"visible"});
  assert.equal(await panel.locator("[data-water-profile]").count(),1);
  assert.equal(await panel.locator("[data-water-example]").count(),0);
  assert.equal(await panel.locator("#nutritionDetailBody button").count(),1);
  await panel.getByRole("button",{name:"نمونه تست ذخیره و اختلاط",exact:true}).click();
  await page.locator('#nutritionDetailPanel[data-navigation-key="water"]').waitFor({state:"visible"});
  for(const [key,value] of Object.entries(measured))assert.equal(Number(await panel.locator(`[data-water-key="${key}"]`).inputValue()),value,key);
  await openStep(page,"ro");
  assert.equal(Number(await panel.locator("#nutritionRoDraft").inputValue()),30);
  await panel.locator("#nutritionRoDraft").fill("55");
  await closeStep(page);
  await openStep(page,"ro");
  assert.equal(Number(await panel.locator("#nutritionRoDraft").inputValue()),30);
  assert.equal(await panel.locator("#nutritionRoSwitch").getAttribute("aria-checked"),"true");
  assert.equal(await page.locator("#useMeasuredRo").isChecked(),true);
  assert.equal(Number(await panel.locator('[data-ro-water-key="Ca"]').inputValue()),2);
  assert.equal(Number(await panel.locator('[data-ro-water-key="Na"]').inputValue()),4);
  await openStep(page,"waterBank");
  assert.equal(await panel.getByRole("button",{name:"نمونه تست ذخیره و اختلاط",exact:true}).getAttribute("aria-pressed"),"true");
  await page.keyboard.press("Escape");
  await page.locator('#nutritionDetailPanel[data-navigation-key="water"]').waitFor({state:"visible"});
  assert.equal(await page.locator("#waterProfileSelect").inputValue(),file);
  await closeStep(page);
  console.log("NUTRITION PERSONAL WATER BANK REAL SAMPLE AND RO ROUNDTRIP PASS");
}

async function exerciseDrawers(page) {
  const panel = page.locator("#nutritionDetailPanel");
  const shellPosition = () => page.evaluate(() => ["#mobileSharedHeader", "#mobileAppNavigation"].map(id =>
    document.querySelector(id).getBoundingClientRect().top));
  const baseline = await shellPosition();
  // Nutrition has no live soil/tissue switches or cross-domain navigation (private-block independence).
  await openStep(page,"water");
  assert.equal(await panel.locator("[data-lab-switch], .nutrition-lab-label").count(),0);
  assert.equal(await page.locator("#soilNutritionEnabled, #tissueNutritionEnabled").count(),0);
  await closeStep(page);
  await openStep(page,"water");
  const calcium = panel.locator('[data-water-key="Ca"]');
  await calcium.fill("40.078");
  const unitPicker = panel.locator("#nutritionWaterInputUnit");
  assert.deepEqual(await unitPicker.locator("option").evaluateAll(rows => rows.map(row => row.textContent)), ["mg/L","g/L","mmol/L","mol/L","meq/L"]);
  for (const [unit, expected] of [["mol_l",1],["mole_l",0.001],["meq_l",2],["g_l",0.040078],["mg_l",40.078]]) {
    await unitPicker.selectOption(unit);
    assert.ok(Math.abs(Number(await calcium.inputValue())-expected)<Math.max(1e-9,expected*0.0005),unit);
  }
  await unitPicker.selectOption("meq_l");
  const phosphorus = panel.locator('[data-water-key="P"]');
  assert.equal(await phosphorus.locator("xpath=ancestor::tr").locator("td").last().textContent(),"mg/L");
  assert.equal(await panel.locator('[data-water-key="KH"]').locator("xpath=ancestor::tr").locator("td").last().textContent(),"°dKH");
  await calcium.fill("4");
  await unitPicker.selectOption("mg_l");
  assert.ok(Math.abs(Number(await calcium.inputValue())-80.156)<0.05);
  await calcium.fill("40.078");
  await panel.locator("#waterProfileName").fill("آب گلخانه ۱");
  await page.waitForFunction(() => {
    const snapshot = JSON.parse(globalThis.localStorage.getItem("last_solution_calculated.draft.v1") || globalThis.localStorage.getItem("last_solution_calculated") || "{}");
    return snapshot.water_profile_name === "آب گلخانه ۱";
  });
  await closeStep(page);
  await openStep(page,"water");
  assert.equal(await panel.locator("#waterProfileName").inputValue(),"آب گلخانه ۱");
  await closeStep(page);
  console.log("NUTRITION WATER INLINE LINKS, UNIT ROUNDTRIP AND NAME AUTOSAVE PASS");
  assert.equal(await page.locator('[data-nutrition-action="mode"]').count(),0);
  await openStep(page,"fertilizer");
  const mode = panel.locator("#nutritionFertilizerMode");
  assert.equal(await panel.locator("#nutritionReturn").isVisible(),false);
  assert.equal(await page.locator("#nutritionWorkbench").evaluate(el => el.inert),true);
  if (await mode.getAttribute("aria-checked")==="true") await mode.click();
  await mode.click();
  assert.equal(await page.locator("#solverAutoRecommend").isChecked(),true);
  assert.equal(await panel.isVisible(),true);
  await mode.click();
  assert.equal(await page.locator("#solverAutoRecommend").isChecked(),false);
  assert.equal(await mode.getAttribute("aria-checked"),"false");
  await panel.locator("#nutritionFertilizerConfirm").click();
  await panel.waitFor({state:"hidden"});
  assert.equal(await page.locator("#nutritionWorkbench").evaluate(el => el.inert),false);
  assert.deepEqual(await shellPosition(), baseline);
}
async function exerciseCompleteFormulaBank(page) {
  const fullBank = await page.evaluate(async () => {
    const response = await globalThis.fetch("/nutrient-solutions");
    if (!response.ok) throw new Error("Formula catalogue failed: " + response.status);
    return response.json();
  });
  assert.ok(fullBank.length >= 88, "The existing formula catalogue must be retained");
  let panel = await openStep(page, "cultivation");
  await panel.locator('[data-choice-value="soil"]').click();
  await panel.waitFor({state:"hidden"});
  panel = await openStep(page, "crop");
  for (const crop of ["pepper","lettuce","tomato","arugula","basil","rice","zucchini","spinach","raspberry","chrysanthemum"]) {
    assert.equal(await panel.locator('[data-choice-value="'+crop+'"]').count(), 1, crop);
  }
  await panel.locator('[data-choice-value="pepper"]').click();
  await panel.waitFor({state:"hidden"});
  panel = await openStep(page, "stage");
  await panel.locator('[data-choice-value="seedling"]').click();
  await panel.waitFor({state:"hidden"});
  assert.equal(await page.locator("#profileSelect option").count(), 1, "Reproduce the no-match filter state");
  panel = await openStep(page, "formula");
  const visibleIds = await panel.locator("[data-formula-id]").evaluateAll(nodes => nodes.map(node => node.dataset.formulaId));
  assert.deepEqual([...visibleIds].sort(), fullBank.map(profile => profile.filename).sort());
  assert.equal(await panel.locator("#nutritionDetailBody > :not(.nutrition-formula-list)").count(), 0);
  const id = "AGR001_Yara2026_p53_Base.yml";
  // Current contract: a non-matching formula is not offered in the main list. The no-match
  // state shows the hint and keeps the complete bank reachable in the collapsed "all formulas" section.
  assert.equal(await panel.locator('[data-formula-id="'+id+'"]').isVisible(), false, "unrelated formula stays hidden by the filter");
  assert.equal(await panel.locator("#nutritionDetailBody > .nutrition-formula-list > .hint").isVisible(), true);
  const allFormulas = panel.locator("details.nutrition-bank-controls");
  assert.equal(await allFormulas.evaluate(el => el.open), false);
  await allFormulas.locator("summary").click();
  assert.equal(await panel.locator('[data-formula-id="'+id+'"]').isVisible(), true, "complete bank remains reachable");
  await closeStep(page);
  // Now choose the conditions that belong to this formula (soil, pepper, base stage).
  panel = await openStep(page, "stage");
  await panel.locator('[data-choice-value="base"]').click();
  await panel.waitFor({state:"hidden"});
  panel = await openStep(page, "formula");
  const row = panel.locator('[data-formula-id="'+id+'"]');
  assert.equal(await row.isVisible(), true, "matching formula is offered in the main list");
  const label = await row.innerText();
  await row.click();
  await panel.waitFor({state:"hidden"});
  assert.equal(await page.locator('#nutritionOverview [data-nutrition-action="formula"] small').innerText(), label.replaceAll(" — ", " | "));
  panel = await openStep(page, "formula");
  assert.equal(await panel.locator('[data-formula-id="'+id+'"]').getAttribute("aria-pressed"), "true");
  assert.equal(await panel.locator('[data-formula-id][aria-pressed="true"]').count(), 1);
  await closeStep(page);
  console.log("NUTRITION COMPLETE FORMULA BANK AND PERSISTENT SELECTION PASS");
}
async function exerciseFertilizerLabelForm(page) {
  const panel = await openStep(page,"fertilizer");
  await panel.locator('[data-bank-add="fertilizer"]').click();
  await page.locator('#nutritionDetailPanel[data-navigation-key="newFertilizer"]').waitFor({state:"visible"});
  const rows = panel.locator("#fertLabelValues .fert-label-assay-row");
  assert.equal(await rows.count(),20);
  assert.match(await rows.nth(1).locator("label").textContent(),/نیتروژن نیتراتی/);
  const phosphorus = rows.nth(4);
  assert.equal(await phosphorus.locator("label").textContent(),"فسفر");
  assert.deepEqual(await phosphorus.locator("select option").evaluateAll(options=>options.map(o=>o.value)),["P2O5","P"]);
  await phosphorus.locator("input").fill("12.5");
  await phosphorus.locator("select").selectOption("P");
  assert.equal(await phosphorus.locator("input").inputValue(),"");
  await phosphorus.locator("input").fill("5.46");
  assert.equal(await phosphorus.locator("input").inputValue(),"5.46");
  const originalViewport = page.viewportSize();
  await page.setViewportSize({width:320,height:844});
  const layout = await rows.evaluateAll(items=>items.map(row=>{
    const [label,select,input] = row.children;
    const a=label.getBoundingClientRect(), b=select.getBoundingClientRect(), c=input.getBoundingClientRect(), r=row.getBoundingClientRect();
    return a.bottom<=Math.min(b.top,c.top)+1 && (b.right<=c.left+1 || c.right<=b.left+1) &&
      Math.min(b.left,c.left)>=r.left-1 && Math.max(b.right,c.right)<=r.right+1;
  }));
  assert.ok(layout.every(Boolean),"Assay captions, basis and value fields must not overlap on narrow mobile");
  await capture(page,"fa-320-fertilizer-label");
  await page.setViewportSize(originalViewport);
  await page.goBack();
  await page.locator('#nutritionDetailPanel[data-navigation-key="fertilizer"]').waitFor({state:"visible"});
  await panel.locator("#nutritionFertilizerConfirm").click();
  await panel.waitFor({state:"hidden"});
  console.log("NUTRITION FERTILIZER LABEL READABLE MOBILE FORM AND REAL BASIS INPUT PASS");
}
async function exerciseFixedDoseBank(page) {
  let panel = await openStep(page, "fertilizer");
  const bank = await panel.locator("#solverAllowedFertilizers [data-fertilizer-name]").evaluateAll(rows => rows.map(row => row.dataset.fertilizerName));
  assert.ok(bank.length > 0);
  await panel.locator(".nutrition-bank-controls summary").click();
  await panel.locator("#solverAllowedClear").click();
  await closeStep(page);
  panel = await openStep(page, "overrides");
  assert.equal(await panel.locator("#solverFixedTable [data-fixed-for]").count(), 0);
  const picker = panel.locator("#nutritionFixedFertilizer");
  assert.deepEqual((await picker.locator("option").evaluateAll(options => options.map(option => option.value).filter(Boolean))).sort(), bank.sort());
  const name = "KNO₃";
  await picker.selectOption(name);
  const dose = panel.locator('[data-fixed-for="'+name+'"]');
  await dose.waitFor({state:"visible"});
  await dose.fill("12.5");
  await dose.press("Tab");
  assert.match(await panel.locator("#solverOverrideSummary").textContent(), /[1۱]/);
  await picker.selectOption(name);
  assert.equal(await dose.count(), 1);
  await closeStep(page);
  panel = await openStep(page, "overrides");
  assert.equal(Number(await dose.inputValue()), 12.5);
  await picker.selectOption("KH₂PO₄");
  const other = panel.locator('[data-fixed-for="KH₂PO₄"]');
  await other.fill("7");
  assert.equal(await panel.locator("#solverFixedTable .fertilizer-entry-assay").count(),0);
  await panel.locator('[data-remove-fixed-dose="'+name+'"]').click();
  assert.equal(await dose.count(),0);
  assert.equal(await other.inputValue(),"7");
  await closeStep(page);
  panel = await openStep(page,"overrides");
  assert.equal(await dose.count(),0);
  assert.equal(await other.inputValue(),"7");
  await picker.selectOption(name);
  assert.equal(await dose.inputValue(),"0");
  await panel.locator('[data-remove-fixed-dose="'+name+'"]').click();
  await panel.locator('[data-remove-fixed-dose="KH₂PO₄"]').click();
  assert.equal(await panel.locator("#solverFixedTable [data-fixed-for]").count(),0);
  await closeStep(page);
  panel = await openStep(page, "fertilizer");
  assert.equal(await panel.locator('[data-fertilizer-name="'+name+'"]').getAttribute("aria-selected"), "true");
  await panel.locator(".nutrition-bank-controls summary").click();
  await panel.locator("#solverAllowedClear").click();
  await closeStep(page);
  console.log("NUTRITION FIXED DOSE BANK EMPTY SELECTION, REAL CATALOGUE AND DOSE RETENTION PASS");
}
async function exerciseAutomaticFertilizers(page) {
  const overview=page.locator("#nutritionOverview");
  const panel=page.locator("#nutritionDetailPanel");
  const order=await overview.locator("[data-nutrition-action]").evaluateAll(nodes=>nodes.map(n=>n.dataset.nutritionAction));
  assert.ok(order.indexOf("stage")<order.indexOf("method")&&order.indexOf("method")<order.indexOf("formula")&&order.indexOf("formula")<order.indexOf("fertilizer"));
  assert.equal(order.includes("mode"),false);
  assert.equal(order.includes("fertilizerTools"),false);
  await openStep(page,"formula");
  await panel.locator('[data-formula-id="AGR001_Yara2026_p53_Base.yml"]').click();
  await panel.waitFor({state:"hidden"});
  await openStep(page,"fertilizer");
  assert.equal(await panel.locator(".nutrition-bank-controls").getAttribute("open"),null);
  await panel.locator(".nutrition-bank-controls summary").click();
  for(const id of ["solverRecommend","solverAllowedFromRecipe","solverAllowedAll","solverAllowedClear"]) assert.equal(await panel.locator("#"+id).isVisible(),true,id);
  await panel.locator("#solverAllowedClear").click();
  await closeStep(page);
  await openStep(page,"fertilizer");
  const recommend=page.waitForResponse(r=>r.url().endsWith("/recommend")&&r.request().method()==="POST",{timeout:120000});
  await panel.locator("#nutritionFertilizerMode").click();
  assert.equal(await panel.isVisible(),true);
  await panel.locator("#nutritionFertilizerConfirm").click();
  await panel.waitFor({state:"hidden"});
  const proposed=await recommend;
  assert.equal(proposed.status(),200);
  const proposal=await proposed.json();
  assert.ok(proposal.recommended_names.length>0);
  await openStep(page,"fertilizer");
  await panel.locator('#solverAllowedFertilizers [aria-selected="true"]').first().waitFor();
  const selected=await panel.locator('#solverAllowedFertilizers [aria-selected="true"]').evaluateAll(rows=>rows.map(r=>r.dataset.fertilizerName));
  assert.deepEqual([...selected].sort(),[...proposal.recommended_names].sort());
  await closeStep(page);
  await openStep(page,"fertilizer");
  await panel.locator(".nutrition-bank-controls summary").click();
  await panel.locator("#solverAllowedClear").click();
  await closeStep(page);
  // Calculation must request a fresh recommendation even with an empty bank selection.
  const next=page.waitForResponse(r=>r.url().endsWith("/recommend")&&r.request().method()==="POST",{timeout:120000});
  const solved=page.waitForResponse(r=>r.url().endsWith("/solve")&&r.request().method()==="POST",{timeout:180000});
  await overview.locator('[data-nutrition-action="calculate"]').click();
  const fresh=await next;assert.equal(fresh.status(),200);
  const names=(await fresh.json()).recommended_names;
  const response=await solved;assert.equal(response.status(),200);
  assert.deepEqual([...response.request().postDataJSON().fertilizers_allowed].sort(),[...names].sort());
  assert.ok((await response.json()).fertilizers.length>0);
  await panel.locator(".nutrition-report-content").waitFor();
  await closeStep(page);
  await openStep(page,"fertilizer");
  await panel.locator("#nutritionFertilizerMode").click();
  await panel.locator("#nutritionFertilizerConfirm").click();
  await panel.waitFor({state:"hidden"});
  assert.equal(await page.locator("#solverAutoRecommend").isChecked(),false);
  console.log("NUTRITION AUTOMATIC FERTILIZER BANK AND REAL SOLVE PASS",JSON.stringify(names));
}
async function exerciseFertilizerNumericFields(page) {
  const panel = await openStep(page,"economics");
  const row = panel.locator("#solverEconomics tbody tr").first();
  const identity = row.locator(".fertilizer-entry-name");
  assert.ok((await identity.textContent()).trim().length>0);
  assert.equal(await identity.evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
  for (const [selector,step] of [["input[data-price-for]",1],["input[data-stock-for]",0.1]]) {
    const field = row.locator(selector);
    const original = await field.inputValue();
    const control = field.locator("..");
    await field.fill("");
    await control.locator('[data-numeric-step="minus"]').click();
    assert.equal(await field.inputValue(),"");
    await control.locator('[data-numeric-step="plus"]').click();
    assert.equal(Number(await field.inputValue()),step);
    await control.locator('[data-numeric-step="minus"]').click();
    assert.equal(Number(await field.inputValue()),0);
    await field.fill(original);
    await field.press("Tab");
  }
  await closeStep(page);
  await openStep(page,"overrides");
  if (!(await panel.locator("#solverFixedTable input[data-fixed-for]").count())) await panel.locator("#nutritionFixedFertilizer").selectOption("KNO₃");
  const fixed = panel.locator("#solverFixedTable input[data-fixed-for]").first();
  await fixed.waitFor();
  const previous = await fixed.inputValue();
  const control = fixed.locator("..");
  await fixed.fill("0");
  await control.locator('[data-numeric-step="plus"]').click();
  assert.ok(Number(await fixed.inputValue())>0);
  await control.locator('[data-numeric-step="minus"]').click();
  assert.equal(Number(await fixed.inputValue()),0);
  await fixed.fill(previous);
  await fixed.press("Tab");
  await closeStep(page);
  console.log("NUTRITION FERTILIZER FULL NAMES AND NUMERIC STEPS PASS");
}
// Measure the actual synchronous click handler, not browser automation latency.
async function timedNutritionStep(field, direction, times) {
  const button = field.locator("..").locator('[data-numeric-step="'+direction+'"]');
  await button.evaluate(el => {
    let start;
    el.addEventListener("click", () => { start = globalThis.performance.now(); }, {capture:true,once:true});
    el.addEventListener("click", () => { el.dataset.testHandlerMs = String(globalThis.performance.now()-start); }, {once:true});
  });
  await button.click();
  const elapsed = Number(await button.getAttribute("data-test-handler-ms"));
  assert.ok(Number.isFinite(elapsed) && elapsed>=0 && elapsed<250, "Numeric click handler (ms): "+elapsed);
  times.push(elapsed);
}
async function configureEconomicRoundtrip(page) {
  const names = ["KNO₃","KH₂PO₄","MgSO₄·7H₂O","K₂SO₄"];
  const prices = {}, stock = {}, times = [];
  let panel = await openStep(page,"economics");
  await panel.locator("#solverEconomicsEnabled").check();
  for (const [i,name] of names.entries()) {
    const price = panel.locator('[data-price-for="'+name+'"]');
    const quantity = panel.locator('[data-stock-for="'+name+'"]');
    await price.fill(String((i+1)*1000));
    await timedNutritionStep(price,"plus",times);
    prices[name]=(i+1)*1000+1;
    assert.equal(Number(await price.inputValue()),prices[name],name);
    await quantity.fill("25");
    await timedNutritionStep(quantity,"plus",times);
    stock[name]=25.1;
    assert.equal(Number(await quantity.inputValue()),stock[name],name);
  }
  await closeStep(page);
  panel = await openStep(page,"economics");
  for (const name of names) {
    assert.equal(Number(await panel.locator('[data-price-for="'+name+'"]').inputValue()),prices[name]);
    assert.equal(Number(await panel.locator('[data-stock-for="'+name+'"]').inputValue()),stock[name]);
  }
  panel = await openStep(page,"overrides");
  if (!(await panel.locator('[data-fixed-for="KNO₃"]').count())) await panel.locator("#nutritionFixedFertilizer").selectOption("KNO₃");
  const fixed = panel.locator('[data-fixed-for="KNO₃"]');
  assert.match(await fixed.getAttribute("aria-label"),/\(g\)$/);
  await fixed.fill("20");
  await timedNutritionStep(fixed,"plus",times);
  assert.equal(Number(await fixed.inputValue()),20.01);
  await closeStep(page);
  panel = await openStep(page,"overrides");
  assert.equal(Number(await panel.locator('[data-fixed-for="KNO₃"]').inputValue()),20.01);
  await closeStep(page);
  return {prices,stock,fixed:{"KNO₃":20.01},times};
}
async function exerciseRecipe(page){
  let panel=await openStep(page,"water");
  await panel.locator('#waterValuesTable input[data-water-key="Ca"]').fill("30");
  await openStep(page,"ro");
  await panel.locator("#nutritionRoDraft").fill("0");
  await panel.locator("#nutritionDetailBody > button").last().click();
  await panel.waitFor({state:"hidden"});
  await openStep(page,"formula");
  const formula=panel.locator('[data-formula-id="AGR001_Yara2026_p53_Base.yml"]');
  await formula.waitFor();await formula.click();
  await panel.waitFor({state:"hidden"});
  await openStep(page,"fertilizer");
  assert.equal(await panel.locator("#solverAllowedFertilizers input[type=checkbox]").count(), 0);
  const selected = await panel.locator('#solverAllowedFertilizers [aria-selected="true"]').evaluateAll(rows => rows.map(row => row.dataset.fertilizerName));
  for (const name of selected) {
    await panel.locator('#solverAllowedFertilizers [data-fertilizer-name="'+name+'"]').click();
    assert.equal(await panel.isVisible(),true);
  }
  for(const name of ["KNO₃","KH₂PO₄","MgSO₄·7H₂O","K₂SO₄"]){
    const row = panel.locator('#solverAllowedFertilizers [data-fertilizer-name="'+name+'"]');
    assert.equal(await row.getAttribute("aria-selected"), "false");
    await row.click();
    assert.equal(await row.getAttribute("aria-selected"), "true");
    assert.equal(await panel.isVisible(),true);
  }
  assert.equal(await panel.locator('#solverAllowedFertilizers [aria-selected="true"]').count(), 4);
  await panel.locator("#nutritionFertilizerConfirm").click();
  await panel.waitFor({state:"hidden"});
  await openStep(page,"fertilizer");
  assert.equal(await panel.locator('#solverAllowedFertilizers [aria-selected="true"]').count(), 4);
  assert.equal(await page.locator('#nutritionOverview [data-nutrition-action="volume"]').count(),0);
  const methodCard=page.locator('#nutritionOverview [data-nutrition-action="method"]');
  assert.equal(await methodCard.count(),1);
  await openStep(page,"method");
  await panel.waitFor({state:"visible"});
  await page.keyboard.press("Escape");
  await panel.waitFor({state:"hidden"});
  await methodCard.click();
  await panel.locator("#stockDeliveryMode").waitFor({state:"visible"});
  assert.equal(await panel.getAttribute("data-navigation-key"),"method");
  await panel.locator("#stockDeliveryMode").selectOption("direct");
  const volume = panel.locator("#nutritionVolumeDraft");
  const volumeUnit = panel.locator("#nutritionVolumeUnit");
  const volumeCard = page.locator('#nutritionOverview [data-nutrition-action="method"] small');
  const original = await page.locator("#configLiters").inputValue();
  assert.equal(await panel.locator("#nutritionReturn").isVisible(), true);
  await volumeUnit.selectOption("liter");
  await volume.fill("0");
  await panel.locator("[data-volume-apply]").click();
  assert.equal(await volume.getAttribute("aria-invalid"),"true");
  await volume.fill("1000");
  await volumeUnit.selectOption("cubic_meter");
  assert.equal(Number(await volume.inputValue()),1);
  await page.keyboard.press("Escape");
  await panel.waitFor({state:"hidden"});
  assert.equal(await page.locator("#configLiters").inputValue(),original);
  await openStep(page,"method");
  await volumeUnit.selectOption("liter");
  await panel.locator('[data-volume-preset="500"]').click();
  await panel.waitFor({state:"hidden"});
  assert.equal(Number(await page.locator("#configLiters").inputValue()),500);
  await openStep(page,"method");
  await volume.fill("1000");
  await volumeUnit.selectOption("cubic_meter");
  assert.equal(Number(await volume.inputValue()),1);
  await volumeUnit.selectOption("milliliter");
  assert.equal(Number(await volume.inputValue()),1000000);
  await volumeUnit.selectOption("liter");
  assert.equal(Number(await volume.inputValue()),1000);
  await volume.press("Enter");
  await panel.waitFor({state:"hidden"});
  assert.equal(Number(await page.locator("#configLiters").inputValue()),1000);
  assert.match(latinDigits(await volumeCard.textContent()), /1000.*L/);
  await openStep(page,"method");
  await volumeUnit.selectOption("milliliter");
  await volume.fill("250");
  await panel.locator("[data-volume-apply]").click();
  await panel.waitFor({state:"hidden"});
  assert.equal(Number(await page.locator("#configLiters").inputValue()),250);
  assert.equal(await page.locator("#configVolumeUnit").inputValue(),"milliliter");
  assert.match(latinDigits(await volumeCard.textContent()), /250.*mL/);
  await openStep(page,"method");
  await volumeUnit.selectOption("liter");
  assert.equal(Number(await volume.inputValue()),0.25);
  await volume.fill("1000");
  await panel.locator("[data-volume-apply]").click();
  await panel.waitFor({state:"hidden"});
  assert.equal(Number(await page.locator("#configLiters").inputValue()),1000);
  console.log("NUTRITION FINAL SOLUTION VOLUME DRAFT, PRESETS AND UNIT ROUNDTRIP PASS");
  await exerciseDelivery(page,{openStep,closeStep,capture});
  await closeStep(page);
  const economics=await configureEconomicRoundtrip(page);
  const calculate=page.locator('#nutritionOverview [data-nutrition-action="calculate"]');
  await calculate.scrollIntoViewIfNeeded();
  const response=page.waitForResponse(res=>res.url().endsWith("/solve")&&res.request().method()==="POST");
  const request=page.waitForRequest(req=>req.url().endsWith("/solve")&&req.method()==="POST");
  const dispatchStart=globalThis.performance.now();
  await calculate.click();
  await request;
  const dispatchMs=globalThis.performance.now()-dispatchStart;
  assert.ok(dispatchMs<2000,"Manual calculation dispatch (ms): "+dispatchMs);
  const solved=await response;assert.equal(solved.status(),200);
  const payload=solved.request().postDataJSON();
  assert.equal(payload.liters,1000);assert.equal(payload.targets.N_total,131);
  assert.equal(payload.stock_settings.mode,"direct");
  assert.equal(payload.stock_settings.chemistry_screen_enabled,true);
  assert.equal(Object.hasOwn(payload,"inventory_uncertainty"),false);
  assert.equal(Object.hasOwn(payload,"solution_chemistry"),false);
  assert.equal(await page.locator('#nutritionOverview [data-nutrition-action="temperatureEvidence"]').count(),0);
  assert.deepEqual(payload.fertilizer_prices_per_kg,economics.prices);
  for(const [name,value] of Object.entries(economics.stock))assert.equal(payload.fertilizer_stock_kg[name],value,name);
  assert.deepEqual(payload.fixed_grams,economics.fixed);
  const result=await solved.json();assert.ok(result.fertilizers.length);
  const fixedDose=result.fertilizers.find(item=>item.name==="KNO₃");
  assert.ok(fixedDose && Math.abs(fixedDose.grams-20.01)<1e-8,"Fixed dose must reach the actual solver");
  const cost=result.fertilizers.reduce((sum,item)=>sum+item.grams/1000*economics.prices[item.name],0);
  assert.ok(Number.isFinite(cost));
  assert.ok(Math.abs(result.nutrient_diagnostics.economics.total_cost-cost)<1e-6);
  console.log("NUTRITION ECONOMICS FIXED ROUNDTRIP PASS",JSON.stringify({
    prices:payload.fertilizer_prices_per_kg,stock:economics.stock,fixed:payload.fixed_grams,
    returnedFixedGrams:fixedDose.grams,totalCost:cost,clickHandlerMs:economics.times,
    maxClickHandlerMs:Math.max(...economics.times),dispatchMs
  }));
  assert.equal(result.delivery_plan.mode,"direct");
  assert.equal(result.delivery_plan.precipitation_chemistry.recipe_linked.physical_approval,false);
  assert.ok(result.delivery_plan.precipitation_chemistry.recipe_linked.carrier);
  assert.ok(result.delivery_plan.precipitation_chemistry.recipe_linked.fully_mixed_final);
  console.log("NUTRITION AUTOMATIC MIXTURE CHEMISTRY WITHOUT SETUP CARD PASS");
  await page.locator('#nutritionDetailPanel[data-navigation-key="report"]').waitFor();
  panel=page.locator("#nutritionDetailPanel");
  await panel.locator('[data-nutrition-report="pdf"]').waitFor();
  assert.equal(await panel.locator(".nutrition-report-more").count(),0);
  assert.equal(await panel.locator("[data-nutrition-report]").count(),2);
  assert.ok(await panel.locator(".nutrition-report-table tbody tr").count()>0);
  assert.equal(await panel.locator("[data-report-detail]").count(),3);
  // Current contract: the farmer report is a practical document (summary, comparison, doses, preparation);
  // technical diagnostics are no longer a section of it, and the practical sections must be present.
  assert.equal(await panel.locator("[data-report-diagnostics]").count(),0);
  for(const key of ["comparisonSummary","preparation"])await panel.locator('[data-report-section="'+key+'"]').first().waitFor();
  // Switch languages while the solved report remains open, not just between routes.
  let localeSolves = 0;
  const countLocaleSolve = req => { if (req.url().endsWith("/solve") && req.method() === "POST") localeSolves++; };
  page.on("request", countLocaleSolve);
  try {
    for (const [locale, pdfLabel] of [["en","Download PDF report"],["de","PDF-Bericht herunterladen"],["es","Descargar informe PDF"],["nl","PDF-rapport downloaden"],["zh","下载 PDF 报告"],["fa","دانلود گزارش PDF"]]) {
      const heading = await page.evaluate(async locale => {
        const i18n = await import("/i18n/runtime.js");
        await i18n.setLocale(locale,{persist:false});
        // The farmer report title is the practical-recipe title; solver.clipboardTitle belongs to the old technical text.
        return i18n.t("solver.farmer.formulaTitle");
      },locale);
      await page.waitForFunction(heading => document.querySelector(".nutrition-printable")?.textContent.includes(heading),heading);
       await panel.getByRole("button",{name:pdfLabel,exact:true}).waitFor();
      assert.equal(await panel.getAttribute("data-navigation-key"),"report");
      assert.equal(await panel.locator("[data-report-detail]").count(),3);
      await page.evaluate(()=>globalThis.navigator.clipboard.writeText(""));
      await panel.locator('[data-nutrition-report="copy"]').click();
      await page.waitForFunction(async heading => (await globalThis.navigator.clipboard.readText()).includes(heading),heading);
    }
    assert.equal(localeSolves,0,"Language changes must not generate a new nutrient recipe");
  } finally { page.off("request",countLocaleSolve); }
  await download(page,panel.locator('[data-nutrition-report="pdf"]'),".pdf");
   await page.evaluate(()=>globalThis.navigator.clipboard.writeText(""));
  await panel.locator('[data-nutrition-report="copy"]').click();
  await page.waitForFunction(async()=> (await globalThis.navigator.clipboard.readText()).length>20);
  assert.equal(await panel.locator('[data-nutrition-report="print"],[data-nutrition-report="text"]').count(),0);
  await capture(page,"fa-recipe-report");
  await panel.locator('[data-report-detail="prepPlan"]').click();
  await assertDirectPage(page,"prepPlan");
  await panel.locator('[data-report-section="preparation"]').waitFor();
  await panel.locator("#nutritionDetailBody > button").click();
  await panel.locator('[data-report-detail="comparison"]').waitFor();
  await panel.locator(".nutrition-report-actions").getByRole("button", {name:"مقایسه عناصر",exact:true}).click();
  await assertDirectPage(page, "comparison");
  await panel.locator("#solverTargetsResultsTable").waitFor({state:"attached"});
  // Current contract: element, target, water share, final, deficit, surplus.
  assert.equal(await panel.locator("[data-farmer-summary-comparison] thead th").count(),6);
  const compactWidth=await panel.locator("[data-farmer-summary-comparison]").evaluate(table=>({scroll:table.parentElement.scrollWidth,client:table.parentElement.clientWidth}));
  assert.ok(compactWidth.scroll<=compactWidth.client+1,"compact comparison must fit mobile width");
  await closeStep(page);
  console.log("NUTRITION_REAL_SOLVE",JSON.stringify({targets:payload.targets,mode:payload.stock_settings.mode,doses:result.fertilizers}));
}
async function exerciseHistory(page){
  const panel = page.locator("#nutritionDetailPanel");
  if(await panel.isVisible())await closeStep(page);
  await page.setViewportSize({width:390,height:844});
  await page.locator('#nutritionOverview [data-nutrition-action="history"]').click();
  await assertDirectPage(page, "history");
  const entry = panel.locator("#solverHistoryList [data-history-id]").first();
  await entry.click();
  const inline = panel.locator(".nutrition-history-detail");
  await inline.locator("#copySolverHistoryEntry:not([disabled])").waitFor();
  await assertDirectPage(page, "history");
  assert.equal(await entry.isVisible(), false);
  await saveScreenshot(page,"fa-history-entry");
  await inline.locator("#copySolverHistoryEntry").click();
  assert.ok((await inline.locator("#solverHistoryDialogOutput").textContent()).length > 20);
  await inline.locator('form[method="dialog"] button').click();
  await entry.waitFor();
  assert.equal(await inline.isVisible(), false);
  await entry.click();
  await inline.locator("#restoreSolverHistoryEntry:not([disabled])").click();
  await entry.waitFor();
  assert.equal(await inline.isVisible(), false);
  await assertDirectPage(page, "history");
  await closeStep(page);
  assert.equal(await page.locator("#solverHistoryDialog #solverHistoryDialogOutput").count(), 1);

}
(async()=>{
  const executablePath=process.env.HORTICALC_BROWSER_PATH||["/usr/bin/google-chrome","/usr/bin/chromium","/usr/bin/chromium-browser"].find(file=>fs.existsSync(file));
  const browser=await chromium.launch({headless:true,executablePath});
  try{
    const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,acceptDownloads:true});
    await page.context().grantPermissions(["clipboard-read","clipboard-write"]);
    const errors=[];page.on("pageerror",error=>errors.push(error.message));
    await page.goto(process.env.HORTICALC_TEST_URL,{waitUntil:"domcontentloaded"});
    await page.locator('#apiStatus[data-state="ready"]').waitFor({state:"attached"});
    await page.evaluate(async()=>{const {setLocale}=await import("/i18n/runtime.js");setLocale("fa",{persist:false});await document.fonts.ready;});
    await page.locator('#mobileAppNavigation [data-dashboard-route="modules"]').click();
    await page.locator('#mobileModules [data-route-view="nutrition"]').click();
    await page.setViewportSize({width:412,height:915});
    await page.locator("#nutritionOverview").waitFor();
    const chrome=await page.evaluate(()=>({background:globalThis.getComputedStyle(document.documentElement).backgroundColor,theme:document.querySelector('meta[name="theme-color"]').content,icon:document.querySelector('#mobileAppNavigation [data-dashboard-route="map"] use').getAttribute("href"),hero:document.querySelector(".nutrition-hero-art").getAttribute("viewBox")}));
    assert.deepEqual(chrome,{background:"rgb(14, 21, 18)",theme:"#0E1512",icon:"#home-satellite",hero:"0 0 1920 1080"});
    if(folder){
      await saveScreenshot(page,"fa-nutrition-start");
      await page.locator(".app-shell").evaluate(shell => {
        shell.scrollTop = (shell.scrollHeight - shell.clientHeight) / 2;
      });
      await saveScreenshot(page,"fa-nutrition-middle");
      await page.locator('#nutritionOverview [data-nutrition-action="calculate"]').scrollIntoViewIfNeeded();
      await saveScreenshot(page,"fa-nutrition-end");
    }
    await require("./scientific_dark_smoke.cjs").assertScientificDark(page);
    await exerciseMainButtons(page);
    await exercisePersonalWaterBank(page);
    await exerciseDrawers(page);
    await exerciseCompleteFormulaBank(page);
    await exerciseFertilizerLabelForm(page);
    await exerciseFixedDoseBank(page);
    await exerciseAutomaticFertilizers(page);
    await exerciseRecipe(page);
    await exerciseFertilizerNumericFields(page);
    await exerciseAcidPopups(page,{openStep,closeStep});
    await exerciseLiquidTemperature(page,{openStep,closeStep});
    for(const key of ["N_total","P","K","Ca","Mg","S","Fe","Mn","Zn","Cu","B","Mo"]){
      if(await page.locator("#nutritionDetailPanel").isVisible())await closeStep(page);
      await page.locator('#nutritionOverview [data-target-element="'+key+'"]').click();
      const input=page.locator("#nutritionTargetDraft");
      await input.waitFor();
      assert.equal(await page.locator("#nutritionDetailPanel").getAttribute("data-navigation-key"),"target-"+key);
      const before=await input.inputValue();
      await input.fill("-1");
      await page.locator("#nutritionDetailBody > button").last().click();
      assert.equal(await input.getAttribute("aria-invalid"),"true");
      await closeStep(page);
      assert.equal(await page.locator('#solverTargetsTable input[data-target-key="'+key+'"]').inputValue(),before);
    }
    for(const [locale,width] of [["fa",320],["en",430],["de",390],["es",390],["nl",390],["zh",390],["fa",1024]]){
      await page.setViewportSize({width,height:844});
      await page.evaluate(async locale=>{const {setLocale}=await import("/i18n/runtime.js");setLocale(locale,{persist:false});await document.fonts.ready;},locale);
      for(const [key,selector] of routes){
        const panel=await openStep(page,key);
        await panel.locator("#nutritionDetailBody").locator(selector).first().waitFor({state:"visible"});
        await capture(page,locale+"-"+width+"-"+key);
      }
    }
    await exerciseHistory(page);
    assert.deepEqual(errors,[]);
    await assertNutritionDirect(browser, process.env.HORTICALC_TEST_URL);
    console.log("NUTRITION_BROWSER_ACCEPTANCE PASS");
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});

