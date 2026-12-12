const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");
const folder = process.env.HORTICALC_NUTRITION_SCREENSHOTS;
const routes = [
  ["water","#waterProfileSelect"],["ro","#osmosisPercent"],
  ...["cultivation","substrates","crop","stage"].map(key=>[key,"#cropFilter-"+key]),
  ["formula",".nutrition-formula-list"],["fertilizer","#solverAllowedFertilizers"],
  ["targets","#solverTargetsTable"],["volume","#configLiters"],
  ["acid",'select[data-acid-bank="irrigation"]'],["temperature",".stock-form-section"],
  ["method","#stockDeliveryMode"],["checks","button"],["comparison","#solverTargetsResultsTable"],
  ["inventory","#solverInventory"],["chemistry","#solverSolutionChemistry"],["history","#solverHistoryCard"],
  ["report",".nutrition-report-content, .hint"],
  ["waterBank",".nutrition-formula-list button"],["labs","input[role=switch]"],
  ["mode","#solverRecommend"],["output","[data-nutrition-output]"],
  ["economics","#solverEconomics"],["prepPlan","button"],
];
async function openStep(page,key){
  const panel=page.locator("#nutritionDetailPanel");
  if(!await panel.isVisible()) await page.locator('#nutritionOverview [data-nutrition-action="water"]').click();
  await page.locator("#nutritionStepMenu").selectOption(key);
  assert.equal(await panel.getAttribute("data-navigation-key"),key);
  assert.equal(await page.locator("dialog[open]").count(),0);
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
async function exerciseDelivery(page){
  const panel=await openStep(page,"method");
  const mode=panel.locator("#stockDeliveryMode");
  for(const value of ["ab","multi","direct"]){
    await mode.selectOption(value);
    if(value==="multi"){
      await panel.locator("#stockTankCount").selectOption("12");
      assert.equal(await panel.locator('#stockTankSettings input[data-field="liters"]').count(),12);
      assert.equal(await panel.locator('#stockTankSettings input[data-tank="L"][data-field="liters"]').count(),1);
    }
    if(value==="ab")assert.equal(await panel.locator('#stockTankSettings input[data-field="liters"]').count(),2);
    await capture(page,"fa-method-"+value);
  }
}
async function exerciseDrawers(page) {
  const panel = page.locator("#nutritionDetailPanel");
  const shellPosition = () => page.evaluate(() => ["#mobileSharedHeader", "#mobileAppNavigation"].map(id =>
    document.querySelector(id).getBoundingClientRect().top));
  const baseline = await shellPosition();
  await openStep(page, "labs");
  const links = panel.getByRole("switch");
  assert.equal(await links.count(), 2);
  assert.equal(await links.first().isChecked(), false);
  await links.first().check();
  await links.last().check();
  assert.equal(await page.locator("#soilNutritionEnabled").isChecked(), false);
  assert.equal(await page.locator("#tissueNutritionEnabled").isChecked(), false);
  await panel.getByRole("button", { name: "تأیید" }).click();
  assert.equal(await page.locator("#soilNutritionEnabled").isChecked(), true);
  assert.equal(await page.locator("#tissueNutritionEnabled").isChecked(), true);
  await openStep(page, "labs");
  assert.equal(await links.first().isChecked(), true);
  await links.first().uncheck();
  assert.equal(await links.last().isChecked(), true);
  await links.last().uncheck();
  await panel.getByRole("button", { name: "تأیید" }).click();
  assert.equal(await page.locator("#soilNutritionEnabled").isChecked(), false);
  assert.equal(await page.locator("#tissueNutritionEnabled").isChecked(), false);

  const tile = page.locator('[data-nutrition-action="mode"]');
  await tile.scrollIntoViewIfNeeded();
  const scroll = () => page.locator(".app-shell").evaluate(el => el.scrollTop);
  const position = await scroll();
  await tile.click();
  assert.equal(await panel.getAttribute("data-navigation-key"), "mode");
  assert.equal(await page.locator("#nutritionWorkbench").evaluate(el => el.inert), true);
  await panel.getByRole("button", { name: "پیشنهاد خودکار", exact: true }).click();
  assert.equal(await page.locator("#solverAutoRecommend").isChecked(), true);
  assert.equal(await scroll(), position);
  await tile.click();
  await panel.getByRole("button", { name: "انتخاب دستی", exact: true }).click();
  assert.equal(await page.locator("#solverAutoRecommend").isChecked(), false);
  assert.equal(await page.locator("#nutritionWorkbench").evaluate(el => el.inert), false);
  assert.deepEqual(await shellPosition(), baseline);
}
async function exerciseRecipe(page){
  let panel=await openStep(page,"water");
  await panel.locator('#waterValuesTable input[data-water-key="Ca"]').fill("30");
  await openStep(page,"ro");
  await panel.locator("#osmosisPercent").fill("0");
  await openStep(page,"formula");
  const formula=panel.locator('[data-formula-id="AGR001_Yara2026_p53_Base.yml"]');
  await formula.waitFor();await formula.click();
  await page.locator('#nutritionDetailPanel[data-navigation-key="fertilizer"]').waitFor();
  await panel.locator("#solverAllowedClear").click();
  for(const name of ["KNO₃","KH₂PO₄","MgSO₄·7H₂O","K₂SO₄"]){
    await panel.locator('#solverAllowedFertilizers input[value="'+name+'"]').check();
  }
  await openStep(page,"volume");
  await panel.locator("#configLiters").fill("1000");
  await panel.locator("#configLiters").press("Tab");
  await exerciseDelivery(page);
  await page.locator("#nutritionReturn").click();
  const response=page.waitForResponse(res=>res.url().endsWith("/solve")&&res.request().method()==="POST");
  await page.locator('#nutritionOverview [data-nutrition-action="calculate"]').click();
  const solved=await response;assert.equal(solved.status(),200);
  const payload=solved.request().postDataJSON();
  assert.equal(payload.liters,1000);assert.equal(payload.targets.N_total,131);
  assert.equal(payload.stock_settings.mode,"direct");
  const result=await solved.json();assert.ok(result.fertilizers.length);
  assert.equal(result.delivery_plan.mode,"direct");
  assert.equal(result.delivery_plan.precipitation_chemistry.recipe_linked.physical_approval,false);
  await page.locator('#nutritionDetailPanel[data-navigation-key="report"]').waitFor();
  panel=page.locator("#nutritionDetailPanel");
  await panel.locator('[data-nutrition-report="pdf"]').waitFor();
  await download(page,panel.locator('[data-nutrition-report="pdf"]'),".pdf");
  await download(page,panel.locator('[data-nutrition-report="text"]'),".txt");
  await page.evaluate(()=>globalThis.navigator.clipboard.writeText(""));
  await panel.locator('[data-nutrition-report="copy"]').click();
  await page.waitForFunction(async()=> (await globalThis.navigator.clipboard.readText()).length>20);
  await page.evaluate(()=>{globalThis.__nutritionPrint="";globalThis.print=()=>{globalThis.__nutritionPrint=document.querySelector("#sciencePrintableSheet")?.textContent||"";};});
  await panel.locator('[data-nutrition-report="print"]').click();
  assert.ok((await page.evaluate(()=>globalThis.__nutritionPrint)).length>20);
  await page.evaluate(()=>globalThis.dispatchEvent(new globalThis.Event("afterprint")));
  await capture(page,"fa-recipe-report");
  console.log("NUTRITION_REAL_SOLVE",JSON.stringify({targets:payload.targets,mode:payload.stock_settings.mode,doses:result.fertilizers}));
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
    await page.locator('#mobileModules [data-dashboard-route="solver"]').click();
    if(folder){
      await saveScreenshot(page,"fa-nutrition-start");
      await page.locator('#nutritionOverview [data-nutrition-action="mode"]').evaluate(el => el.scrollIntoView({block:"start"}));
      await saveScreenshot(page,"fa-nutrition-middle");
      await page.locator('#nutritionOverview [data-nutrition-action="calculate"]').scrollIntoViewIfNeeded();
      await saveScreenshot(page,"fa-nutrition-end");
    }
    await exerciseDrawers(page);
    await exerciseRecipe(page);
    for(const key of ["N_total","P","K","Ca","Mg","S","Fe","Mn","Zn","Cu","B","Mo"]){
      if(await page.locator("#nutritionDetailPanel").isVisible())await page.locator("#nutritionReturn").click();
      await page.locator('#nutritionOverview [data-target-element="'+key+'"]').click();
      await page.locator('#nutritionDetailBody input[data-target-key="'+key+'"]').waitFor();
    }
    for(const [locale,width] of [["fa",320],["en",430],["de",390],["es",390],["nl",390],["zh",390],["fa",1024]]){
      await page.setViewportSize({width,height:844});
      await page.evaluate(async locale=>{const {setLocale}=await import("/i18n/runtime.js");setLocale(locale,{persist:false});await document.fonts.ready;},locale);
      for(const [key,selector] of routes){
        const panel=await openStep(page,key);
        await panel.locator(selector).first().waitFor({state:"visible"});
        await capture(page,locale+"-"+width+"-"+key);
      }
    }
    assert.deepEqual(errors,[]);
    console.log("NUTRITION_BROWSER_ACCEPTANCE PASS");
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
