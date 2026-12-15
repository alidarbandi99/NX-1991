const assert = require("node:assert/strict");
async function exerciseDelivery(page,{openStep,closeStep,capture}){
  await closeStep(page);
  assert.equal(await page.locator('#nutritionOverview [data-nutrition-action="tankSettings"], #nutritionOverview [data-nutrition-action="volume"]').count(),0);
  const panel=await openStep(page,"method");
  const mode=panel.locator("#stockDeliveryMode");
  assert.equal(await panel.locator("#nutritionDetailBody > p.hint").count(),0,"Preparation starts directly with the method, not explanatory prose");
  assert.equal(await panel.locator("#nutritionDetailBody > :first-child").getAttribute("class"),"nutrition-stock-setup");
  for(const value of ["ab","multi","direct"]){
    await mode.selectOption(value);
    assert.equal(await panel.isVisible(),true);
    assert.equal(await mode.inputValue(),value);
    assert.equal(await panel.locator("#nutritionVolumeDraft").count(),Number(value==="direct"),"Only direct mode accepts a final volume");
    assert.equal(await panel.locator("#stockFinalFlow, [data-field='injection_flow_l_per_h']").count(),0,"Industrial flow must not be in the farmer form");
    if(value==="multi"){
      const count = panel.locator("#stockTankCount");
      assert.equal(await count.inputValue(),"3","A/B to multi starts with three tanks");
      assert.deepEqual(await count.locator("option").evaluateAll(options=>options.filter(o=>!o.hidden&&!o.disabled).map(o=>Number(o.value))),Array.from({length:10},(_,i)=>i+3));
      for(let n=3;n<=12;n++){
        await count.selectOption(String(n));
        assert.deepEqual(await panel.locator("[data-manual-tank]").evaluateAll(nodes=>nodes.map(node=>node.dataset.manualTank)),"ABCDEFGHIJKL".slice(0,n).split(""));
      }
      assert.equal(await panel.locator("[data-manual-tank]").count(),12);
      assert.equal(await panel.locator('[data-manual-tank="L"]').count(),1);
      await panel.locator("#stockIndependent").uncheck();
      assert.equal(await panel.locator("[data-manual-tank]:visible").count(),0);
      assert.equal(await panel.locator(".nutrition-stock-tank-advanced").count(),0);
      await panel.locator("#stockIndependent").check();
      assert.equal(await panel.locator("[data-manual-tank]:visible").count(),12);
      assert.equal(await panel.locator('#stockTankSettings input[data-field="liters"]:visible').count(),12);
      const last=panel.locator('[data-tank="L"][data-field="liters"]');
      await last.fill("20");
      assert.equal(await last.inputValue(),"20");
      await panel.locator("#stockIndependent").uncheck();
      await panel.locator("#stockVolume").fill("1000");
      await panel.locator("#stockFactor").fill("100");
      await panel.locator("[data-volume-apply]").click();
      await panel.waitFor({state:"hidden"});
      assert.equal(Number(await page.locator("#configLiters").inputValue()),100000);
      await openStep(page,"method");
      assert.equal(await mode.inputValue(),"multi");
      assert.equal(await panel.locator("#stockTankCount").inputValue(),"12");
    }
    if(value==="ab"){
      assert.equal(await panel.locator('[data-i18n="stock.volume"]').innerText(),"حجم نهایی محلول مادر");
      assert.equal(await panel.locator('[data-i18n="stock.factor"]').innerText(),"ضریب تغلیظ");
      assert.equal(await panel.locator("[data-manual-tank]").count(),2);
      assert.equal(await panel.locator(".nutrition-stock-tank-advanced").count(),0);
      assert.equal(await panel.locator("[data-manual-stock-assignment]").count(),0);
      assert.equal(await panel.locator(".nutrition-auto-assignment").isVisible(),true);
    }
    if(value==="direct"){
      assert.equal(await panel.locator("#stockVolume:visible, #stockFactor:visible").count(),0);
      assert.equal(await panel.locator("[data-manual-stock-assignment]:visible").count(),0);
      await panel.locator("#nutritionVolumeUnit").selectOption("liter");
      await panel.locator("#nutritionVolumeDraft").fill("1000");
      await panel.locator("[data-volume-apply]").click();
      await panel.waitFor({state:"hidden"});
      await openStep(page,"method");
      assert.equal(await mode.inputValue(),"direct");
      assert.equal(await panel.locator("#stockFinalFlow").count(),0);
    }
    await capture(page,"fa-method-"+value);
  }
}

async function exerciseLiquidTemperature(page,{openStep,closeStep}) {
  const panel=await openStep(page,"water");
  assert.equal(await page.locator('#nutritionOverview [data-nutrition-action="temperature"]').count(),1);
  assert.equal(await panel.locator('[data-liquid-scope="carrier_temperature"][data-liquid-field="temperature_c"]').count(),1);
  const more=panel.locator(".nutrition-temperature-more");
  const actual=panel.locator('[data-liquid-scope="carrier_temperature"][data-liquid-field="temperature_c"]');
  assert.equal(await actual.isVisible(),true);
  assert.equal(await more.count(),0);
  assert.equal(await panel.locator("[data-stock-temperature-policy]").count(),0);
  assert.equal(await panel.locator("[data-acid-edit]").count(),0);
  await actual.fill("");
  await closeStep(page);
  await openStep(page,"water");
  assert.equal(await actual.inputValue(),"");
  await actual.fill("21");
  await closeStep(page);
  await openStep(page,"temperature");
  assert.equal(await actual.inputValue(),"21");
  await more.locator("summary").click();
  const policy=panel.locator("[data-stock-temperature-policy]");
  const original=await policy.inputValue();
  await policy.selectOption("research_range");
  if(await more.getAttribute("open")===null) await more.locator("summary").click();
  await panel.locator('[data-liquid-scope="carrier_temperature"][data-liquid-field="temperature_min_c"]').fill("15");
  await panel.locator('[data-liquid-scope="carrier_temperature"][data-liquid-field="temperature_max_c"]').fill("30");
  await policy.selectOption("fixed_25");
  if(await more.getAttribute("open")===null) await more.locator("summary").click();
  await panel.locator('[data-liquid-scope="final_temperature"][data-liquid-field="temperature_c"]').fill("24");
  await closeStep(page);
  await openStep(page,"water");
  assert.equal(await actual.inputValue(),"21");
  assert.equal(await more.count(),0);
  await closeStep(page);
  await openStep(page,"temperature");
  await more.locator("summary").click();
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
  await more.locator("summary").click();
  await policy.selectOption("research_range");
  if(await more.getAttribute("open")===null) await more.locator("summary").click();
  for(const key of ["temperature_min_c","temperature_c","temperature_max_c"])await panel.locator('[data-liquid-scope="carrier_temperature"][data-liquid-field="'+key+'"]').fill("");
  await panel.locator('[data-liquid-scope="final_temperature"][data-liquid-field="temperature_c"]').fill("");
  await policy.selectOption(original);
  await closeStep(page);
  console.log("NUTRITION TEMPERATURE SHARED INLINE EDITOR AND REFERENCE PAYLOAD PASS");
}
async function exerciseAcidPopups(page,{openStep,closeStep}) {
  let panel=await openStep(page,"water");
  await panel.locator('[data-liquid-scope="carrier_temperature"][data-liquid-field="temperature_c"]').fill("25");
  await closeStep(page);
  panel=await openStep(page,"acid");
  assert.match(await panel.locator("h2").textContent(),/تنظیم pH آب آبیاری/);
  const popup=panel.locator("dialog.acid-edit-dialog");
  async function edit(key,value,bank=false,confirm=true,scope=panel) {
    await scope.locator('[data-acid-edit="'+key+'"]').first().click();
    await popup.waitFor({state:"visible"});
    const bounds=await popup.boundingBox();
    assert.ok(bounds.width<390&&bounds.height<844*.8,"Compact dialog bounds");
    const style=await popup.evaluate(el=>{
      const css=globalThis.getComputedStyle(el);
      const probe=document.createElement("span");
      probe.style.background="linear-gradient(145deg, var(--ag-stem-soft), var(--ag-stem-panel)) var(--ag-stem-panel)";
      el.append(probe);
      const expected=globalThis.getComputedStyle(probe);
      const canvas=document.createElement("canvas");
      canvas.width=canvas.height=1;
      const context=canvas.getContext("2d");
      context.fillStyle="transparent";
      context.fillStyle=css.backgroundColor;
      context.fillRect(0,0,1,1);
      const result={background:css.backgroundColor,expectedBackground:expected.backgroundColor,
        image:css.backgroundImage,expectedImage:expected.backgroundImage,opacity:css.opacity,
        alpha:context.getImageData(0,0,1,1).data[3]};
      probe.remove();
      return result;
    });
    assert.equal(style.background,style.expectedBackground,key+" canonical stem dialog");
    assert.equal(style.image,style.expectedImage,key+" canonical dialog gradient");
    assert.match(style.image,/linear-gradient/,key+" visible gradient");
    assert.equal(style.alpha,255,key+" opaque dialog");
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
  assert.equal(await temperature.isVisible(),false);
  assert.equal(await temperature.inputValue(),"25");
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
  assert.equal(settings.irrigation_acid.water_temperature_c,25);
  assert.equal(settings.irrigation_acid.water_temperature_source,"measured");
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
  assert.equal(autoSettings.irrigation_acid.water_temperature_c,25);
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
