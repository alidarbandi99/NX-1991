const { URL } = require("node:url");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");

// Isolated real UI + real API; no mocked measurements, solver or hardware.
(async () => {
  const executablePath = process.env.HORTICALC_BROWSER_PATH || ["/usr/bin/google-chrome","/usr/bin/chromium","/usr/bin/chromium-browser"].find(p=>fs.existsSync(p));
  const browser = await chromium.launch({headless:true,executablePath});
  const folder = process.env.HORTICALC_NUTRITION_SCREENSHOTS;
  try {
    const page = await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,acceptDownloads:true});
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    const panel = page.locator("#nutritionDetailPanel");
    const overview = page.locator("#nutritionOverview");
    async function capture(name) {
      assert.deepEqual(errors,[]);
      if(folder){fs.mkdirSync(folder,{recursive:true});await page.screenshot({path:path.join(folder,"manual-e2e-"+name+".png"),animations:"disabled"});}
      console.log("MANUAL E2E STEP",name);
    }
    async function close() {
      if(await panel.isVisible()){await page.goBack();await panel.waitFor({state:"hidden"});}
    }
    async function open(key) {
      await close();
      await overview.locator('[data-nutrition-action="'+key+'"]:not([data-target-element])').first().click();
      await panel.waitFor({state:"visible"});
      assert.equal(await panel.getAttribute("data-navigation-key"),key);
    }
    async function choose(key,value) {
      await open(key);
      await panel.locator('[data-choice-value="'+value+'"]').click();
      await panel.waitFor({state:"hidden"});
    }
    await page.goto(process.env.HORTICALC_TEST_URL,{waitUntil:"domcontentloaded"});
    await page.locator('#apiStatus[data-state="ready"]').waitFor({state:"attached"});
    await page.evaluate(async()=>{const {setLocale}=await import("/i18n/runtime.js");setLocale("fa",{persist:false});await document.fonts.ready;});
    await page.locator('#mobileAppNavigation [data-dashboard-route="modules"]').click();
    await page.locator('#mobileModules [data-dashboard-route="solver"]').click();
    await capture("01-workspace");
    assert.equal(await overview.locator('[data-nutrition-action="waterBank"]').count(),0);
    await open("water");
    await panel.locator(".nutrition-water-choose").click();
    await page.locator('#nutritionDetailPanel[data-navigation-key="waterBank"]').waitFor({state:"visible"});
    assert.equal(await panel.locator("#nutritionDetailBody button").count(),1);
    await panel.locator('[data-water-example="agrinest_test_well.yml"]').click();
    await page.locator('#nutritionDetailPanel[data-navigation-key="water"]').waitFor({state:"visible"});
    await panel.locator("#nutritionWaterInputUnit").selectOption("mg_l");
    const measured={Ca:56,Mg:16.8,Na:104,Cl:128,CO3:0,HCO3:220,SO4:72,NO3:12.4,P:0.011,K:3.8,Fe:0.09,Zn:0.073,Mn:0.019,Cu:0.003,B:0.32};
    for(const [key,value] of Object.entries(measured)){
      const field=panel.locator('[data-water-key="'+key+'"]');
      assert.notEqual(await field.inputValue(),"",key);
      assert.equal(Number(await field.inputValue()),value,key);
    }
    // Edit actual observed values through the fields; restore the reported value exactly.
    const calcium=panel.locator('[data-water-key="Ca"]');
    await calcium.fill("56");
    for(const key of ["NH4","Mo","SiO2"]) assert.equal(await panel.locator('[data-water-key="'+key+'"]').inputValue(),"",key);
    for(const [key,id] of [["soil","soilNutritionEnabled"],["tissue","tissueNutritionEnabled"]]){
      const toggle=panel.locator('[data-lab-switch="'+key+'"]');
      if(await toggle.getAttribute("aria-checked")==="true") await toggle.click();
      assert.equal(await toggle.getAttribute("aria-checked"),"false");
      assert.equal(await page.locator("#"+id).isChecked(),false);
    }
    await capture("02-water-and-links");
    await open("ro");
    assert.equal(Number(await panel.locator("#nutritionRoDraft").inputValue()),0);
    await capture("03-ro");
    assert.equal(await panel.locator("#nutritionRoSwitch").getAttribute("aria-checked"),"false");
    assert.equal(await panel.locator('[data-ro-water-key="Ca"]').isVisible(),true);
    assert.equal(await panel.locator('[data-ro-water-key="Ca"]').isDisabled(),true);
    assert.equal(await overview.locator('[data-nutrition-action="roAnalysis"]').count(),0);
    await capture("04-ro-analysis");
    await choose("cultivation","soil");
    await open("substrates");await capture("05-substrate");await close();
    await choose("crop","pepper");
    await open("stage");await capture("06-growth-stage");await close();
    await open("formula");
    const formula=panel.locator('[data-formula-id="AGR001_Yara2026_p53_Base.yml"]');
    await formula.click();await panel.waitFor({state:"hidden"});
    await open("formula");
    assert.equal(await formula.getAttribute("aria-pressed"),"true");
    await capture("07-formula");await close();
    await open("fertilizer");
    if (await panel.locator("#nutritionFertilizerMode").getAttribute("aria-checked")==="false") await panel.locator("#nutritionFertilizerMode").click();
    await panel.locator("#nutritionFertilizerConfirm").click();
    await panel.waitFor({state:"hidden"});
    for(const key of ["fertilizer","economics","overrides","prepAcid"]){
      await open(key);await capture("08-"+key);await close();
    }
    // Measured inlet temperature remains in Water Analysis; advanced policy belongs to industry.
    assert.equal(await overview.locator('[data-nutrition-action="temperature"]').count(),0);
    await open("water");
    const inletTemperature=panel.locator('[data-liquid-scope="carrier_temperature"][data-liquid-field="temperature_c"]');
    assert.equal(await inletTemperature.count(),1);
    assert.equal(await inletTemperature.isVisible(),true);
    assert.equal(await inletTemperature.isEnabled(),true);
    assert.equal(await panel.locator("[data-stock-temperature-policy], .nutrition-temperature-more").count(),0);
    const previousTemperature=await inletTemperature.inputValue();
    await inletTemperature.fill("21");
    await close();
    await open("water");
    assert.equal(await inletTemperature.inputValue(),"21");
    await capture("08-temperature");
    await inletTemperature.fill(previousTemperature);
    await close();
    // The method is the sole entry point for preparation and final volume.
    assert.equal(await overview.locator('[data-nutrition-action="volume"]').count(),0);
    assert.equal(await overview.locator('[data-nutrition-action="method"]').count(),1);
    await overview.locator('[data-nutrition-action="method"]').click();
    await panel.locator("#stockDeliveryMode").waitFor({state:"visible"});
    assert.equal(await panel.getAttribute("data-navigation-key"),"method");
    assert.equal(await panel.locator("#stockDeliveryMode").count(),1);
    await panel.locator("#stockDeliveryMode").selectOption("direct");
    await panel.locator("#nutritionVolumeUnit").selectOption("liter");
    await panel.locator("#nutritionVolumeDraft").fill("1000");
    await panel.locator("[data-volume-apply]").click();
    await panel.waitFor({state:"hidden"});
    await open("method");
    await panel.locator("#stockDeliveryMode").selectOption("direct");
    assert.equal(Number(await panel.locator("#nutritionVolumeDraft").inputValue()),1000);
    await capture("09-tanks");await close();
    await open("output");
    await panel.locator("#nutritionDetailBody > button").first().click();
    await panel.waitFor({state:"hidden"});
    await open("targets");await capture("10-targets");await close();
    const response=page.waitForResponse(r=>r.url().endsWith("/solve")&&r.request().method()==="POST",{timeout:120000});
    await overview.locator('[data-nutrition-action="calculate"]').click();
    const solved=await response;
    assert.equal(solved.status(),200);
    const payload=solved.request().postDataJSON();
    assert.deepEqual(payload.water_profile.mg_per_l,measured);
    assert.equal(payload.water_profile.osmosis_percent,0);
    assert.equal(payload.liters,1000);
    assert.equal(payload.targets.N_total,131);
    assert.equal(payload.targets.N_NO3,118);
    assert.equal(payload.targets.N_NH4,13);
    assert.equal(payload.stock_settings.mode,"direct");
    assert.equal(payload.stock_settings.chemistry_screen_enabled,true);
    assert.equal(Object.hasOwn(payload,"inventory_uncertainty"),false);
    assert.equal(Object.hasOwn(payload,"solution_chemistry"),false);
    const result=await solved.json();
    assert.ok(result.fertilizers.length>0);
    assertUnifiedInventory(result);
    assert.equal(result.delivery_plan.precipitation_chemistry.recipe_linked.physical_approval,false);
    assert.equal(await page.locator("#soilNutritionEnabled").isChecked(),false);
    assert.equal(await page.locator("#tissueNutritionEnabled").isChecked(),false);
    await panel.locator('[data-nutrition-report="pdf"]').waitFor({state:"visible"});
    assert.equal(await panel.locator(".nutrition-report-more").count(),0);
    assert.equal(await panel.locator("[data-nutrition-report]").count(),2);
    assert.equal(await panel.getAttribute("data-navigation-key"),"report");
    const report=await panel.locator(".nutrition-printable").textContent();
    assert.ok(report.length>100);
    await capture("11-report");
    console.log("MANUAL E2E REAL REQUEST",JSON.stringify(payload));
    console.log("MANUAL E2E REAL RESULT",JSON.stringify({fertilizers:result.fertilizers,targets:result.targets_mg_per_l,achieved:result.achieved_elements_mg_per_l,diagnostics:result.nutrient_diagnostics,delivery_checks:result.delivery_checks}));
    console.log("MANUAL E2E REPORT BEGIN\n"+report+"\nMANUAL E2E REPORT END");
    if(folder){
      fs.writeFileSync(path.join(folder,"manual-e2e-report.txt"),report);
      fs.writeFileSync(path.join(folder,"manual-e2e-request-result.json"),JSON.stringify({payload,result},null,2));
      const download=page.waitForEvent("download");
      await panel.locator('[data-nutrition-report="pdf"]').click();
      const pdf=await download;
      await pdf.saveAs(path.join(folder,"manual-e2e-report.pdf"));
      assert.equal(fs.readFileSync(path.join(folder,"manual-e2e-report.pdf")).subarray(0,5).toString(),"%PDF-");
    }
    function assertUnifiedInventory(result){
      const reconciliation=result.nutrient_diagnostics.delivery_water_reconciliation;
      assert.equal(reconciliation.status,"converged");
      const final=result.delivery_plan.final_solution;
      assert.ok(Math.abs(reconciliation.solver_carrier_fraction-result.delivery_plan.delivery.carrier_water_liters/result.liters)<1e-10);
      for(const [key,value] of Object.entries(final.elements_mg_per_l)){
        assert.ok(Math.abs(value-(result.achieved_elements_mg_per_l[key]??0))<1e-7,key+" solver/delivery inventory");
      }
      assert.equal(result.delivery_plan.delivery.mass_balance.status,"balanced");
    }
    // Repeat the same bank water and Yara pepper target in A/B and all supported multi-tank layouts.
    // 10 L per stock tank at 100-fold dilution represents 1,000 L of final nutrient solution.
    for(const n of [2,3,4,5,6,7,8,9,10,11,12]){
      await open("method");
      const mode=n===2?"ab":"multi";
      await panel.locator("#stockDeliveryMode").selectOption(mode);
      if(n>2)await panel.locator("#stockTankCount").selectOption(String(n));
      if(await panel.locator("#stockIndependent").isChecked())await panel.locator("#stockIndependent").uncheck();
      await panel.locator("#stockVolume").fill("10");
      await panel.locator("#stockFactor").fill("100");
      await panel.locator("[data-volume-apply]").click();
      await panel.waitFor({state:"hidden"});
      const pending=page.waitForResponse(r=>r.url().endsWith("/solve")&&r.request().method()==="POST",{timeout:120000});
      await overview.locator('[data-nutrition-action="calculate"]').click();
      const solved=await pending;
      assert.equal(solved.status(),200);
      const request=solved.request().postDataJSON();
      assert.equal(request.liters,1000);
      assert.deepEqual(request.targets,payload.targets);
      assert.deepEqual(request.water_profile,payload.water_profile);
      assert.equal(request.stock_settings.mode,mode);
      assert.equal(Object.keys(request.stock_settings.tanks).length,n);
      assert.ok(Object.values(request.stock_settings.tanks).every(tank=>tank.liters===10&&tank.factor===100));
      const actual=await solved.json();
      assert.ok(actual.fertilizers.length>0);
      assert.ok(actual.fertilizers.every(row=>Number.isFinite(row.grams)&&row.grams>=0));
      const carrierFraction=actual.delivery_plan.delivery.carrier_water_liters/request.liters;
      assert.ok(carrierFraction<1&&carrierFraction>0);
      assert.ok(actual.achieved_elements_mg_per_l.B>=measured.B*carrierFraction-1e-8,"No fertilizer can remove source-water boron");
      assertUnifiedInventory(actual);
      assert.equal(actual.delivery_checks.can_apply,false,"Source-water boron exceeds the selected target");
      await panel.locator('[data-nutrition-report="pdf"]').waitFor({state:"visible"});
      console.log("YARA STOCK BENCHMARK",JSON.stringify({n,request,targets:actual.targets_mg_per_l,achieved:actual.achieved_elements_mg_per_l,fertilizers:actual.fertilizers,checks:actual.delivery_checks,plan:actual.delivery_plan}));
      if(folder)fs.writeFileSync(path.join(folder,"yara-stock-"+n+".json"),JSON.stringify({request,result:actual},null,2));
    }
    // Independent benchmark: no measured farm water, 1000 L stocks and 100x.
    // The published page has no source water assay. Explicit zero water is a controlled reference.
    const referenceGrams={
      "Yara Tera CALCINIT":43000,
      "Yara Tera KRISTA K PLUS":41000,
      "K+S EPSO Top Bittersalz 16-39":25000,
      "Yara Tera KRISTA MAP":6000,
      "Biolchim Eisenchelat Fe EDDHA 6%":465,
      "Biolchim Manganchelat Mn EDTA 13%":85,
      "Biolchim Zinkchelat Zn EDTA 15%":44,
      "Biolchim Kupferchelat Cu EDTA 15%":13,
      "Na2B4O7·10H2O (theoretical)":96
    };
    const referenceWater={mg_per_l:Object.fromEntries([...new Set([...Object.keys(measured),"NH4","Mo","SiO2"])].map(k=>[k,0])),osmosis_percent:0};
    const referenceSettings={mode:"ab",tanks:{A:{liters:1000,factor:100},B:{liters:1000,factor:100}},assignments:{},source_water:referenceWater};
    const base={liters:100000,targets:payload.targets,water_profile:referenceWater,stock_settings:referenceSettings,solver_config:payload.solver_config,balance_farmer_draft:true,auto_stock_acid:false,fixed_grams:{}};
    async function realPost(endpoint,request){
      const response=await page.request.post(new URL(endpoint,solved.url()).href,{data:request,timeout:180000});
      assert.equal(response.status(),200,await response.text());
      return response.json();
    }
    const automatic=await realPost("/solve/recommend",{...base,fertilizers_allowed:[]});
    assert.ok(automatic.recommended_names.length>0);
    for(const [label,names] of [["automatic",automatic.recommended_names],["same_grades",Object.keys(referenceGrams)]]){
      const request={...base,fertilizers_allowed:names};
      const actual=await realPost("/solve",request);
      assert.ok(actual.fertilizers.length>0);
      assert.ok(actual.fertilizers.every(row=>names.includes(row.name)&&Number.isFinite(row.grams)&&row.grams>=0));
      const plan=actual.delivery_plan;
      const comparison={label,referenceGrams,request,achieved:actual.achieved_elements_mg_per_l,final:plan?.final_solution?.elements_mg_per_l,fertilizers:actual.fertilizers,tanks:plan?.tanks?.map(t=>({id:t.id,ingredients:t.ingredients.map(i=>({name:i.name,stock_amount:i.stock_amount,unit:i.unit}))})),checks:actual.delivery_checks,reconciliation:actual.nutrient_diagnostics.delivery_water_reconciliation};
      console.log("YARA ZERO WATER STOCK COMPARISON",JSON.stringify(comparison));
      if(folder)fs.writeFileSync(path.join(folder,"yara-zero-water-"+label+".json"),JSON.stringify(comparison,null,2));
      assert.ok(plan?.complete,"A/B assignment must be complete");
      assertUnifiedInventory(actual);
    }
    assert.deepEqual(errors,[]);
    console.log("MANUAL NUTRITION E2E PASS");
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
