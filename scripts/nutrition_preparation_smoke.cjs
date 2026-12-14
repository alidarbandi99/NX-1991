const assert = require("node:assert/strict");
async function exerciseDelivery(page,{openStep,closeStep,capture}){
  await closeStep(page);
  assert.equal(await page.locator('#nutritionOverview [data-nutrition-action="tankSettings"]').count(),0);
  const panel=await openStep(page,"method");
  const mode=panel.locator("#stockDeliveryMode");
  for(const value of ["ab","multi","direct"]){
    await mode.selectOption(value);
    assert.equal(await panel.isVisible(),true);
    assert.equal(await mode.inputValue(),value);
    if(value==="multi"){
      await panel.locator("#stockTankCount").selectOption("12");
      assert.equal(await panel.locator("[data-manual-tank]").count(),12);
      assert.equal(await panel.locator('[data-manual-tank="L"]').count(),1);
      await panel.locator("#stockIndependent").check();
      assert.equal(await panel.locator('#stockTankSettings input[data-field="liters"]:visible').count(),12);
      const last=panel.locator('[data-tank="L"][data-field="liters"]');
      await last.fill("20");
      assert.equal(await last.inputValue(),"20");
      await panel.locator("#stockIndependent").uncheck();
    }
    if(value==="ab"){
      assert.equal(await panel.locator("[data-manual-tank]").count(),2);
      const assignment=panel.locator('[data-manual-stock-assignment="KNO₃"]');
      assert.equal(await assignment.count(),1);
      await panel.locator(".nutrition-stock-assignments summary").click();
      await assignment.selectOption("A");
      assert.equal(await assignment.inputValue(),"A");
      await panel.locator("#nutritionDetailBody > button").last().click();
      await panel.waitFor({state:"hidden"});
      await openStep(page,"method");
      await panel.locator(".nutrition-stock-assignments summary").click();
      assert.equal(await assignment.inputValue(),"A");
      await assignment.selectOption("");
    }
    if(value==="direct"){
      assert.equal(await panel.locator("#stockVolume:visible, #stockFactor:visible").count(),0);
      assert.equal(await panel.locator("[data-manual-stock-assignment]:visible").count(),0);
      await panel.locator("#stockFinalFlow").fill("1200");
      await panel.locator("#nutritionDetailBody > button").last().click();
      await panel.waitFor({state:"hidden"});
      await openStep(page,"method");
      assert.equal(await panel.locator("#stockFinalFlow").inputValue(),"1200");
      await panel.locator("#stockFinalFlow").fill("");
    }
    await capture(page,"fa-method-"+value);
  }
}

async function exerciseLiquidTemperature(page,{openStep,closeStep}) {
  const panel=await openStep(page,"temperature");
  const policy=panel.locator("[data-stock-temperature-policy]");
  const original=await policy.inputValue();
  const popup=panel.locator("dialog.acid-edit-dialog");
  async function choose(value) {
    await panel.locator('[data-acid-edit="temperature_policy"]').click();
    await popup.waitFor({state:"visible"});
    assert.equal(await popup.locator("[data-acid-choice]").count(),2);
    await popup.locator('[data-acid-choice="'+value+'"]').click();
    await popup.waitFor({state:"hidden"});
    assert.equal(await policy.inputValue(),value);
  }
  async function edit(scope,key,value,confirm=true) {
    const source=panel.locator('[data-liquid-scope="'+scope+'"][data-liquid-field="'+key+'"]');
    await source.locator("xpath=ancestor::div[contains(@class,'acid-field-card')]").locator("[data-acid-edit]").click();
    await popup.waitFor({state:"visible"});
    const bounds=await popup.boundingBox();
    assert.ok(bounds.width<=321&&bounds.height<=220,"Content-sized temperature dialog");
    assert.equal(await popup.locator("[data-acid-choice]").count(),0);
    assert.equal(await popup.locator("[data-acid-confirm]").isVisible(),true);
    assert.equal(await popup.locator("[data-acid-cancel]").isVisible(),true);
    assert.equal(await popup.evaluate(el=>globalThis.getComputedStyle(el).backgroundColor),"rgb(255, 255, 255)");
    await popup.locator("[data-acid-manual]").fill(value);
    await popup.locator(confirm?"[data-acid-confirm]":"[data-acid-cancel]").click();
    await popup.waitFor({state:"hidden"});
    return source;
  }
  await choose("research_range");
  assert.equal(await panel.locator('[data-acid-edit="temperature_min_c"]:visible').count(),2);
  await edit("carrier_temperature","temperature_min_c","15");
  await edit("carrier_temperature","temperature_c","21");
  await edit("carrier_temperature","temperature_max_c","30");
  await edit("carrier_temperature","temperature_c","22",false);
  assert.equal(await panel.locator('[data-liquid-scope="carrier_temperature"][data-liquid-field="temperature_c"]').inputValue(),"21");
  await choose("fixed_25");
  assert.equal(await panel.locator('[data-acid-edit="temperature_min_c"]:visible').count(),0);
  await edit("final_temperature","temperature_c","24");
  await closeStep(page);
  await openStep(page,"temperature");
  assert.equal(await panel.locator('[data-liquid-scope="final_temperature"][data-liquid-field="temperature_c"]').inputValue(),"24");
  await closeStep(page);
  const response=page.waitForResponse(r=>r.url().endsWith("/solve")&&r.request().method()==="POST");
  await page.locator('#nutritionOverview [data-nutrition-action="calculate"]').click();
  const solved=await response;
  assert.equal(solved.status(),200);
  const settings=solved.request().postDataJSON().stock_settings;
  assert.equal(settings.temperature_policy,"fixed_25");
  assert.equal(settings.carrier_temperature.temperature_c,21);
  assert.equal(settings.final_temperature.temperature_c,24);
  const result=await solved.json();
  assert.equal(result.delivery_plan.delivery.preparation_temperature_c,25);
  assert.equal(result.delivery_plan.delivery.temperature_is_assumed,true);
  await panel.locator(".nutrition-report-content").waitFor();
  await closeStep(page);
  await openStep(page,"temperature");
  await choose("research_range");
  for(const key of ["temperature_min_c","temperature_c","temperature_max_c"])await edit("carrier_temperature",key,"");
  await edit("final_temperature","temperature_c","");
  await choose(original);
  await closeStep(page);
  console.log("NUTRITION TEMPERATURE COMPACT EDITOR AND REFERENCE PAYLOAD PASS");
}
async function exerciseAcidPopups(page,{openStep,closeStep}) {
  const panel=await openStep(page,"acid");
  assert.match(await panel.locator("h2").textContent(),/تنظیم pH آب آبیاری/);
  const popup=panel.locator("dialog.acid-edit-dialog");
  async function edit(key,value,bank=false,confirm=true,scope=panel) {
    await scope.locator('[data-acid-edit="'+key+'"]').first().click();
    await popup.waitFor({state:"visible"});
    const bounds=await popup.boundingBox();
    assert.ok(bounds.width<390&&bounds.height<844*.8,"Compact dialog bounds");
    const style=await popup.evaluate(el=>{
      const css=globalThis.getComputedStyle(el);
      return {background:css.backgroundColor,opacity:css.opacity};
    });
    assert.equal(style.background,"rgb(255, 255, 255)",key+" opaque dialog");
    assert.equal(style.opacity,"1",key+" visible dialog");
    if(["measured_ph","alkalinity_mg_l_as_caco3","density_g_ml","water_temperature_c","water_liters","alkalinity_meq_l","residual_meq_l"].includes(key)){
      assert.equal(await popup.locator("[data-acid-choice]").count(),0,key+" manual only");
      assert.equal(await popup.getAttribute("data-editor-kind"),"number");
      assert.ok(bounds.width<=321&&bounds.height<=220,key+" compact numeric rectangle");
      assert.equal(await popup.locator("[data-acid-manual]").isVisible(),true);
    }
    if(bank)await popup.locator('[data-acid-choice="'+value+'"]').click();
    else {
      await popup.locator("[data-acid-manual]").fill(value);
      await popup.locator(confirm?"[data-acid-confirm]":"[data-acid-cancel]").click();
    }
    await popup.waitFor({state:"hidden"});
  }
  const acid = panel.locator('[data-acid-chemical="irrigation"]');
  const basis = panel.locator("[data-acid-alkalinity-basis]");
  const alk = panel.locator('[data-acid-water-field="alkalinity_mg_l_as_caco3"]');
  const ph = panel.locator('[data-acid-water-field="measured_ph"]');
  const target = panel.locator('[data-acid-field="target_ph"]');
  const assay = panel.locator('[data-acid-field="concentration_wt_percent"]');
  await acid.selectOption("HNO3");
  await basis.selectOption("auto");
  assert.equal(await alk.isVisible(),false);
  assert.equal(await alk.inputValue(),"");
  await ph.fill("7.9");
  await target.fill("5.8");
  await assay.fill("38");
  await panel.locator('[data-acid-field="density_g_ml"]').fill("1.2335");
  const temperature = panel.locator('[data-acid-field="water_temperature_c"]');
  const source = panel.locator('[data-acid-editor-key="water_temperature_source"]');
  await temperature.fill("");
  assert.equal(await source.isDisabled(),true);
  await temperature.fill("25");
  assert.equal(await source.isEnabled(),true);
  await basis.selectOption("meq");
  await panel.locator("[data-acid-alkalinity-meq]").fill("2.4");
  assert.ok(Math.abs(Number(await alk.inputValue())-120.096)<1e-8);
  await basis.selectOption("mg");
  await alk.fill("120");
  assert.equal(await popup.count(),0);
  await closeStep(page);
  await openStep(page,"acid");
  assert.equal(await target.inputValue(),"5.8");
  const calculate=page.locator('#nutritionOverview [data-nutrition-action="calculate"]');
  await closeStep(page);
  const response=page.waitForResponse(r=>r.url().endsWith("/solve")&&r.request().method()==="POST");
  await calculate.click();
  const solved=await response;assert.equal(solved.status(),200);
  const settings=solved.request().postDataJSON().stock_settings;
  assert.equal(settings.irrigation_acid.chemical,"HNO3");
  assert.equal(settings.irrigation_acid.target_ph,5.8);
  assert.equal(settings.irrigation_acid.concentration_wt_percent,38);
  assert.equal(settings.irrigation_acid.density_g_ml,1.2335);
  assert.equal(settings.carrier_temperature.chemistry_evidence.measured_ph,7.9);
  assert.equal(settings.carrier_temperature.chemistry_evidence.alkalinity_mg_l_as_caco3,120);
  await panel.locator(".nutrition-report-content").waitFor();
  await closeStep(page);
  await openStep(page,"acid");
  await basis.selectOption("auto");
  assert.equal(await alk.inputValue(),"");
  await closeStep(page);
  const autoResponse=page.waitForResponse(r=>r.url().endsWith("/solve")&&r.request().method()==="POST");
  await calculate.click();
  const autoSolved=await autoResponse;
  assert.equal(autoSolved.status(),200);
  const autoSettings=autoSolved.request().postDataJSON().stock_settings;
  assert.equal(autoSettings.carrier_temperature.chemistry_evidence.alkalinity_mg_l_as_caco3??null,null);
  assert.equal(autoSettings.irrigation_acid.target_ph,5.8);
  await panel.locator(".nutrition-report-content").waitFor();
  await closeStep(page);
  await openStep(page,"acid");
  await acid.selectOption("");
  await ph.fill("");
  await closeStep(page);
  await openStep(page,"prepAcid");
  await edit("chemical","H3PO4",true);
  await edit("water_liters","100");
  await edit("alkalinity_meq_l","2.4");
  await edit("residual_meq_l","0.5");
  await edit("concentration_wt_percent","85",true);
  await edit("density_g_ml","1.68");
  await closeStep(page);
  await openStep(page,"prepAcid");
  assert.equal(await panel.locator('[data-preparation-acid-field="water_liters"]').inputValue(),"100");
  await closeStep(page);
  const prep=page.waitForResponse(r=>r.url().endsWith("/solve")&&r.request().method()==="POST");
  await calculate.click();
  const prepared=await prep;assert.equal(prepared.status(),200);
  const prepSettings=prepared.request().postDataJSON().stock_settings;
  assert.deepEqual(prepSettings.water_acid_advice.direct,{chemical:"H3PO4",water_liters:100,alkalinity_meq_l:2.4,residual_meq_l:0.5,concentration_wt_percent:85,density_g_ml:1.68});
  assert.equal(prepSettings.irrigation_acid,undefined);
  await panel.locator(".nutrition-report-content").waitFor();
  await closeStep(page);
  await openStep(page,"prepAcid");
  await edit("chemical","",true);
  await closeStep(page);
  const method=await openStep(page,"method");
  await method.locator("#stockDeliveryMode").selectOption("ab");
  await method.locator("#nutritionDetailBody > button").last().click();
  await method.waitFor({state:"hidden"});
  await openStep(page,"prepAcid");
  const tankA=panel.locator('[data-preparation-acid-scope="A"]');
  const tankB=panel.locator('[data-preparation-acid-scope="B"]');
  assert.equal(await tankA.locator("legend").textContent(),"مخزن A");
  assert.equal(await tankB.locator("legend").textContent(),"مخزن B");
  for(const tank of [tankA,tankB]){
    assert.equal(await tank.locator("[data-acid-edit]:visible").count(),6);
    assert.equal(await tank.locator(".acid-field-source:visible").count(),0);
    assert.match(await tank.locator('[data-acid-edit="alkalinity_meq_l"]').textContent(),/میلی‌اکی‌والان بر لیتر/);
  }
  const heading=panel.locator("header.detail-dialog-heading");
  await tankB.locator('[data-acid-edit="density_g_ml"]').scrollIntoViewIfNeeded();
  assert.equal(await heading.evaluate(e=>e.ownerDocument.defaultView.getComputedStyle(e).position),"static");
  await edit("chemical","HNO3",true,true,tankA);
  await edit("chemical","H3PO4",true,true,tankB);
  for(const [tank,volume,alkalinity,residual,assay,density] of [
    [tankA,"80","2.4","0.5","38","1.2335"],
    [tankB,"90","3.2","0.8","85","1.68"],
  ]){
    await edit("water_liters",volume,false,true,tank);
    await edit("alkalinity_meq_l",alkalinity,false,true,tank);
    await edit("residual_meq_l",residual,false,true,tank);
    await edit("concentration_wt_percent",assay,true,true,tank);
    await edit("density_g_ml",density,false,true,tank);
  }
  await edit("water_liters","99",false,false,tankB);
  await closeStep(page);
  await openStep(page,"prepAcid");
  assert.equal(await tankA.locator('[data-preparation-acid-field="water_liters"]').inputValue(),"80");
  assert.equal(await tankB.locator('[data-preparation-acid-field="water_liters"]').inputValue(),"90");
  await closeStep(page);
  const ab=page.waitForResponse(r=>r.url().endsWith("/solve")&&r.request().method()==="POST");
  await calculate.click();
  const abSolved=await ab;
  assert.equal(abSolved.status(),200);
  const abSettings=abSolved.request().postDataJSON().stock_settings;
  assert.equal(abSettings.mode,"ab");
  assert.deepEqual(abSettings.water_acid_advice.A,{chemical:"HNO3",water_liters:80,alkalinity_meq_l:2.4,residual_meq_l:0.5,concentration_wt_percent:38,density_g_ml:1.2335});
  assert.deepEqual(abSettings.water_acid_advice.B,{chemical:"H3PO4",water_liters:90,alkalinity_meq_l:3.2,residual_meq_l:0.8,concentration_wt_percent:85,density_g_ml:1.68});
  await panel.locator(".nutrition-report-content").waitFor();
  await closeStep(page);
  await openStep(page,"prepAcid");
  await edit("chemical","",true,true,tankA);
  await edit("chemical","",true,true,tankB);
  await closeStep(page);
  await openStep(page,"method");
  await method.locator("#stockDeliveryMode").selectOption("direct");
  await method.locator("#nutritionDetailBody > button").last().click();
  await method.waitFor({state:"hidden"});
  console.log("NUTRITION PREPARATION ACID AB INDEPENDENT PAYLOAD PASS");
  console.log("NUTRITION ACID COMPACT EDITOR AND REAL PAYLOAD PASS");
}

module.exports = { exerciseDelivery, exerciseLiquidTemperature, exerciseAcidPopups };
