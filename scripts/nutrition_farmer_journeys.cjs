const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");

// All interactions use actual rendered controls and the real HTTP engine.
// Only case data and independent arithmetic live here.
const materials = ["KNO₃","KH₂PO₄","MgSO₄·7H₂O","K₂SO₄","Yara Tera CALCINIT","NH₄NO₃","H₃BO₃","MnSO₄·H₂O","ZnSO₄·7H₂O","CuSO₄·5H₂O"];
const number = new Intl.NumberFormat("en-US",{maximumFractionDigits:2,useGrouping:false});
const show = value => Number.isFinite(value)?number.format(value):"—";
const lower = (verified,known) => Number.isFinite(verified)?show(verified):Number.isFinite(known)?"≥"+show(known):"—";
const near = (a,b,label) => {
  assert.ok(Number.isFinite(a)&&Number.isFinite(b),label+": nonfinite "+a+" / "+b);
  assert.ok(Math.abs(a-b)<=Math.max(1e-8,Math.abs(b)*1e-7),label+": "+a+" != "+b);
};
const record = (file,data) => fs.writeFileSync(file,JSON.stringify(data,null,2));
async function fetchJson(page,route) {
  return page.evaluate(async url => {
    const response=await globalThis.fetch(url);
    if(!response.ok)throw new Error(url+" HTTP "+response.status);
    return response.json();
  },route);
}
function compareWater(actual,expected,label) {
  assert.deepEqual(Object.keys(actual).sort(),Object.keys(expected).sort(),label);
  for(const [key,value] of Object.entries(expected)) {
    if(typeof value==="string")assert.equal(actual[key],value,label+" "+key);
    else near(actual[key],value,label+" "+key);
  }
}
function verifyPlan(result,payload,scenario) {
  const plan=result.delivery_plan;
  const checks=result.delivery_checks;
  assert.ok(checks,"delivery review missing");
  assert.ok(result.fertilizers.length>0,"empty fertilizer calculation");
  for(const item of result.fertilizers) {
    assert.ok(Number.isFinite(item.grams)&&item.grams>0,item.name);
    assert.ok(payload.fertilizers_allowed.includes(item.name),item.name);
  }
  if(!plan) {
    assert.equal(checks.can_apply,false);
    assert.ok(checks.blocking_reasons.length);
    return;
  }
  assert.equal(plan.mode,scenario.mode);
  near(plan.liters,scenario.liters,"finished volume");
  assert.equal(Object.keys(plan.settings.tanks).length,scenario.count);
  assert.equal(plan.delivery.final_flow_l_per_h,null);
  assert.equal(plan.precipitation_chemistry.recipe_linked.physical_approval,false);
  const delivery=plan.delivery;
  near(delivery.carrier_water_liters+delivery.stock_injected_liters+delivery.direct_liquid_liters,plan.liters,"volume balance");
  let injected=0;
  for(const tank of plan.tanks) {
    const expected=scenario.tanks[tank.id];
    assert.ok(expected,"unexpected tank "+tank.id);
    near(tank.liters,expected.liters,"tank volume");
    near(tank.factor,expected.factor,"tank factor");
    near(tank.capacity_final_m3,tank.liters*tank.factor/1000,"tank capacity");
    near(tank.dose_l_per_final_m3,1000/tank.factor,"withdrawal per cubic metre");
    near(tank.dose_ml,plan.liters/tank.factor*1000,"stock withdrawal");
    injected+=tank.dose_ml/1000;
    for(const item of tank.ingredients)near(item.stock_amount*tank.dose_ml/1000/tank.liters,item.recipe_amount,"stock mass "+item.name);
  }
  near(injected,delivery.stock_injected_liters,"sum stock aliquots");
  if(!plan.complete) {
    assert.equal(checks.can_apply,false);
    assert.ok(checks.blocking_reasons.length);
    return;
  }
  const expectedCapacity=plan.tanks.length?Math.min(...plan.tanks.map(t=>t.liters*t.factor/1000)):null;
  if(expectedCapacity!==null)near(delivery.preparation.limiting_stock_final_m3,expectedCapacity,"limiting active tank");
  else assert.equal(delivery.preparation.limiting_stock_final_m3,null);
  for(const item of result.fertilizers) {
    const row=plan.ingredients.find(r=>r.name===item.name);
    assert.ok(row,item.name);
    near(row.reconstructed_batch_amount??row.recipe_amount,item.grams,"reconstructed dose "+item.name);
  }
  const final=plan.final_solution;
  assert.ok(final);
  const fraction=delivery.carrier_water_liters/plan.liters;
  const roShare=scenario.ro_percent/100;
  for(const key of ["Ca","Mg","K","Na","Cl"]) {
    if(!Number.isFinite(scenario.water[key]))continue;
    if(scenario.ro&&roShare>0&&!Number.isFinite(scenario.ro[key]))continue;
    const expected=(scenario.water[key]*(1-roShare)+(scenario.ro?.[key]??0)*roShare)*fraction;
    near(final.water_elements_mg_per_l[key]??0,expected,"independent source contribution "+key);
  }
  for(const [key,value] of Object.entries(final.elements_mg_per_l)) {
    const water=final.water_elements_mg_per_l[key]??0;
    const fert=final.fertilizer_elements_mg_per_l[key]??0;
    near(value,water+fert,"nutrient mass balance "+key);
  }
  if(!checks.can_apply)assert.ok(checks.blocking_reasons.length);
}
function reportNumeric(raw) {
  return Number(String(raw).replace(/[۰-۹]/g,d=>"۰۱۲۳۴۵۶۷۸۹".indexOf(d)).replace(/[٠-٩]/g,d=>"٠١٢٣٤٥٦٧٨٩".indexOf(d)).replace(/[٬,\s\u200e\u200f]/g,"").replace("٫",".").replace(/^≥/,""));
}
function verifyReportValue(text,verified,known) {
  if(!Number.isFinite(verified)&&!Number.isFinite(known)){assert.equal(text,"—");return;}
  const lower=!Number.isFinite(verified);
  assert.equal(text.startsWith("≥"),lower);
  const expected=lower?known:verified;
  const parsed=reportNumeric(text);
  assert.ok(Number.isFinite(parsed),text);
  const tolerance=Math.abs(expected)>=1?.01000001:Math.max(1e-15,10**(-Math.max(3,Math.ceil(-Math.log10(Math.abs(expected)||1))+2)));
  assert.ok(Math.abs(parsed-expected)<=tolerance+1e-9,text+" vs "+expected);
  if(lower)assert.ok(parsed<=expected+1e-9,"lower bound rounded above evidence");
}
function verifyComparison(rows,result) {
  const prepared=result.delivery_plan?.complete?result.delivery_plan.final_solution:null;
  const targets=result.targets_mg_per_l;
  const diagnostics=result.nutrient_diagnostics.elements;
  assert.ok(rows.length>=12);
  for(const row of rows) {
    assert.equal(row.length,7);
    const key=row[0]==="N"?"N_total":row[0];
    const diagnostic=diagnostics[key]||{};
    const target=targets[key];
    const water=prepared?prepared.water_elements_verified_mg_per_l?.[key]:diagnostic.water_mg_per_l;
    const waterKnown=prepared?(prepared.water_elements_mg_per_l?.[key]??0):diagnostic.water_known_contribution_mg_per_l;
    const fertilizer=prepared?(prepared.fertilizer_elements_mg_per_l?.[key]??0):diagnostic.fertilizer_mg_per_l;
    const final=prepared?prepared.final_elements_verified_mg_per_l?.[key]:diagnostic.final_mg_per_l;
    const known=prepared?(prepared.elements_mg_per_l?.[key]??0):diagnostic.final_known_contribution_mg_per_l;
    const verified=Number.isFinite(target)&&Number.isFinite(final);
    const deficit=verified?Math.max(0,target-final):null;
    const surplus=verified?Math.max(0,final-target):null;
    const knownSurplus=Number.isFinite(target)&&Number.isFinite(known)&&known>target?known-target:null;
    [[target,null],[water,waterKnown],[fertilizer,null],[final,known],[deficit,null],[surplus,knownSurplus]].forEach(([value,bound],index)=>verifyReportValue(row[index+1],value,bound));
  }
}
function verifyRequest(payload,result,scenario,reference) {
    compareWater(payload.water_profile.mg_per_l,scenario.water,"input water");
    assert.equal(payload.water_profile.osmosis_percent,scenario.ro_percent);
    if(scenario.ro)compareWater(payload.water_profile.ro_mg_per_l,scenario.ro,"test-only RO pairing");
    else assert.equal(payload.water_profile.ro_mg_per_l??null,null);
    near(payload.liters,scenario.liters,"recipe volume");
    for(const [key,value] of Object.entries(reference.targets_mg_per_l))near(payload.targets[key],value,"documented target "+key);
    assert.equal(payload.stock_settings.mode,scenario.mode);
    assert.equal(payload.stock_settings.final_flow_l_per_h??null,null);
    assert.equal(payload.stock_settings.carrier_temperature.temperature_c,scenario.temperature);
    assert.equal(Object.keys(payload.stock_settings.tanks).length,scenario.count);
    for(const [id,tank] of Object.entries(scenario.tanks)) {
      near(payload.stock_settings.tanks[id].liters,tank.liters,"configured "+id);
      near(payload.stock_settings.tanks[id].factor,tank.factor,"factor "+id);
      assert.equal(payload.stock_settings.tanks[id].injection_flow_l_per_h??null,null);
    }
    if(scenario.fixed) {
      near(payload.fixed_grams["KNO₃"],20,"fixed dose request");
      const fixed=result.fertilizers.find(item=>item.name==="KNO₃");
      assert.ok(fixed,"fixed material missing");
      near(fixed.grams,20,"fixed dose result");
    }
    if(scenario.economics) {
      near(payload.fertilizer_prices_per_kg["KNO₃"],3.5,"price");
      near(payload.fertilizer_stock_kg["KNO₃"],scenario.variant===7?2:500,"inventory");
    }
    if(scenario.irrigation_acid) {
      assert.equal(payload.stock_settings.irrigation_acid.chemical,"HNO3");
      near(payload.stock_settings.irrigation_acid.target_ph,5.8,"acid target");
      near(payload.stock_settings.carrier_temperature.chemistry_evidence.measured_ph,scenario.ph,"measured pH");
    }
    if(scenario.preparation_acid) {
      const acid=payload.stock_settings.water_acid_advice[scenario.count?"A":"direct"];
      assert.deepEqual(acid,{chemical:"H3PO4",water_liters:Math.min(scenario.volume/2,100),alkalinity_meq_l:2.4,residual_meq_l:0.5,concentration_wt_percent:85,density_g_ml:1.68});
    }
    if(scenario.economics) {
      const expectedCost=result.fertilizers.reduce((sum,item)=>sum+item.grams/1000*payload.fertilizer_prices_per_kg[item.name],0);
      near(result.nutrient_diagnostics.economics.total_cost,expectedCost,"independent price reconstruction");
    }
}
function verifyCalculation(payload,result,scenario) {
    verifyPlan(result,payload,scenario);
    const plan=result.delivery_plan;
    if(scenario.preparation_acid&&plan) {
      const scope=scenario.count?"A":"direct";
      const treatment=plan.delivery.manual_ph?.[scope]?.water_treatment;
      if(scope==="direct"||plan.tanks.some(tank=>tank.id===scope)) {
        assert.ok(treatment,"preparation acid estimate missing");
        if(treatment.status==="estimated") {
          const declared=payload.stock_settings.water_acid_advice[scope];
          const expected=(declared.alkalinity_meq_l-declared.residual_meq_l)*declared.water_liters/1000*97.994/.85/1.68;
          near(treatment.estimated_product_ml,expected,"independent preparation acid estimate");
        } else assert.ok(treatment.reason,"unavailable acid reason");
      }
    }
    if(scenario.irrigation_acid&&plan?.complete) {
      const advice=plan.delivery.irrigation_acid;
      assert.ok(advice,"irrigation acid review missing");
      if(advice.status!=="estimated")assert.ok(advice.reason||advice.status,"acid status");
      assert.notEqual(advice.hardware_command,true);
    }
}
async function verifyFarmerReport({panel,page,scenario,folder,result,stages}) {
    await panel.locator('[data-nutrition-report="pdf"]').waitFor();
    assert.equal(await panel.locator("[data-nutrition-report]").count(),2);
    assert.equal(await panel.getAttribute("data-navigation-key"),"report");
    stages.push("report");
    const reportRoot=panel.locator(".nutrition-printable");
    const rows=await reportRoot.locator("[data-farmer-nutrient-comparison] tbody tr").evaluateAll(nodes=>nodes.map(row=>Array.from(row.cells,cell=>cell.dataset.ionSymbol||cell.textContent.trim())));
    verifyComparison(rows,result);
    const compact=await reportRoot.locator("[data-farmer-summary-comparison] tbody tr").evaluateAll(nodes=>nodes.map(row=>Array.from(row.cells,cell=>cell.dataset.ionSymbol||cell.textContent.trim())));
    assert.equal(compact.length,rows.length);
    compact.forEach((row,index)=>{assert.equal(row.length,4);assert.deepEqual(row.slice(1),[rows[index][1],rows[index][2],rows[index][4]]);});
    const doseData=await reportRoot.locator("[data-farmer-dose-summary] tbody tr").evaluateAll(nodes=>nodes.map(row=>({values:Array.from(row.cells,cell=>cell.dataset.ionSymbol||cell.textContent.trim()),name:row.dataset.materialName,canonical:Number(row.dataset.canonicalAmount),unit:row.dataset.canonicalUnit})));
    const doseRows=doseData.map(row=>row.values);
    assert.equal(doseRows.length,result.fertilizers.filter(item=>item.grams>0).length,"report dose rows");
    const massUnits={kg:1000,g:1,mg:.001,"µg":.000001,mL:1,L:1000,"کیلوگرم":1000,"گرم":1,"میلی‌گرم":.001,"میکروگرم":.000001,"میلی‌لیتر":1,"لیتر":1000};
    for(const item of result.fertilizers.filter(item=>item.grams>0)) {
      const row=doseData.find(row=>row.name===item.name);
      assert.ok(row&&row.values[0].includes(item.name),"report omitted "+item.name);
      near(row.canonical,item.grams,"canonical report dose "+item.name);
      const split=row.values[1].match(/^(.+?)\s+(\S+)$/);
      assert.ok(split&&Object.hasOwn(massUnits,split[2]),"unknown report dose unit "+row.values[1]);
      const shown=reportNumeric(split[1])*massUnits[split[2]];
      assert.ok(shown>0&&Math.abs(shown-item.grams)<=.011*massUnits[split[2]]+1e-9,"display dose "+item.name);
    }
    const report=await reportRoot.innerText();
    assert.ok(report.length>100);
    assert.doesNotMatch(report,/delivered_target_outside_bounds|delivered_targets_unverified|nutrient_targets_unverified/);
    const ready=result.nutrient_diagnostics.feasibility.application_status==="verified_targets"&&result.delivery_checks.can_apply===true&&Boolean(result.delivery_plan?.complete&&result.delivery_plan.exportable);
    if(!ready)assert.ok(await reportRoot.locator(".nutrition-report-notice").count(),"blocked recipe notice missing");
    await page.context().grantPermissions(["clipboard-read","clipboard-write"]);
    await page.evaluate(()=>navigator.clipboard.writeText(""));
    await panel.locator('[data-nutrition-report="copy"]').click();
    await page.waitForFunction(async()=> (await navigator.clipboard.readText()).length>100);
    const text=await page.evaluate(()=>navigator.clipboard.readText());
    for(const row of [...rows,...compact,...doseRows])assert.ok(text.includes(row.join(" | ")),"export differs from rendered row "+row[0]);
    if(folder)fs.writeFileSync(path.join(folder,scenario.id+".txt"),text);
    if(scenario.variant===7) {
       const pdfEvent=page.waitForEvent("download");
      await panel.locator('[data-nutrition-report="pdf"]').click();
      const pdf=await pdfEvent;
      assert.equal(fs.readFileSync(await pdf.path()).subarray(0,5).toString(),"%PDF-");
      if(folder)await pdf.saveAs(path.join(folder,scenario.id+".pdf"));
    }
    await panel.locator('[data-report-detail="comparison"]').click();
    const secondary=await panel.locator("[data-farmer-nutrient-comparison] tbody tr").evaluateAll(nodes=>nodes.map(row=>Array.from(row.cells,cell=>cell.dataset.ionSymbol||cell.textContent.trim())));
    assert.deepEqual(secondary,rows,"comparison panel matches report");
    return {report,rows,ready};
}
async function journey(browser,scenario,folder) {
  const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,acceptDownloads:true});
  const page=await context.newPage();
  const errors=[];
  page.on("pageerror",error=>errors.push(error.message));
  const panel=page.locator("#nutritionDetailPanel");
  const overview=page.locator("#nutritionOverview");
  const card=key=>overview.locator('[data-nutrition-action="'+key+'"]:not([data-target-element])').first();
  const stages=[];
  let payload,result,report;
  async function close() {
    if(await panel.isVisible()){await page.goBack();await panel.waitFor({state:"hidden"});}
  }
  async function open(key) {
    await close();
    await card(key).click();
    await panel.waitFor({state:"visible"});
    assert.equal(await panel.getAttribute("data-navigation-key"),key);
    stages.push(key);
  }
  async function apply() {
    await panel.locator("#nutritionDetailBody > button").last().click();
    await panel.waitFor({state:"hidden"});
  }
  async function choose(key,value) {
    await open(key);
    await panel.locator('[data-choice-value="'+value+'"]').click();
    await panel.waitFor({state:"hidden"});
  }
  async function setSwitch(locator,enabled) {
    if((await locator.getAttribute("aria-checked")==="true")!==enabled)await locator.click();
    assert.equal(await locator.getAttribute("aria-checked"),String(enabled));
  }
  async function fillWater(selector,values) {
    const fields=panel.locator("["+selector+"]");
    const keys=await fields.evaluateAll(nodes=>nodes.map(node=>node.getAttribute(node.hasAttribute("data-water-key")?"data-water-key":"data-ro-water-key")));
    for(const key of Object.keys(values))assert.ok(keys.includes(key),"water field "+key);
    for(const key of keys) {
      const field=panel.locator("["+selector+'="'+key+'"]');
      const value=values[key]===undefined?"":String(values[key]);
      if(await field.inputValue()!==value)await field.fill(value);
    }
  }
  async function prepEdit(scope,key,value,bank=false) {
    await scope.locator('[data-acid-edit="'+key+'"]').click();
    const dialog=panel.locator("dialog.acid-edit-dialog");
    await dialog.waitFor();
    if(bank)await dialog.locator('[data-acid-choice="'+value+'"]').click();
    else {
      await dialog.locator("[data-acid-manual]").fill(String(value));
      await dialog.locator("[data-acid-confirm]").click();
    }
    await dialog.waitFor({state:"hidden"});
  }
  try {
    await page.goto(process.env.HORTICALC_TEST_URL,{waitUntil:"domcontentloaded"});
    await page.locator('#apiStatus[data-state="ready"]').waitFor({state:"attached"});
    await page.evaluate(async()=>{const {setLocale}=await import("/i18n/runtime.js");setLocale("fa",{persist:false});await document.fonts.ready;});
    await page.locator('#mobileAppNavigation [data-dashboard-route="modules"]').click();
    await page.locator('#mobileModules [data-dashboard-route="solver"]').click();
    const oldHistory=await fetchJson(page,"/solver-history");
    // Prevent background recommendations during editing; choose the desired mode later.
    await open("fertilizer");
    await setSwitch(panel.locator("#nutritionFertilizerMode"),false);
    await panel.locator("#nutritionFertilizerConfirm").click();
    await panel.waitFor({state:"hidden"});
    await open("water");
    await panel.locator("#nutritionWaterInputUnit").selectOption("mg_l");
    await panel.locator("#waterProfileName").fill("TEST "+scenario.id+" "+scenario.water_name);
    await fillWater("data-water-key",scenario.water);
    await panel.locator('[data-liquid-scope="carrier_temperature"][data-liquid-field="temperature_c"]').fill(String(scenario.temperature));
    for(const key of ["soil","tissue"])await setSwitch(panel.locator('[data-lab-switch="'+key+'"]'),false);
    await apply();
    await open("ro");
    const ro=panel.locator("#nutritionRoDraft");
    if(scenario.variant>=6) {
      await ro.fill("101");
      await panel.locator("#nutritionDetailBody > button").last().click();
      assert.equal(await ro.getAttribute("aria-invalid"),"true");
    }
    await ro.fill(String(scenario.ro_percent));
    await setSwitch(panel.locator("#nutritionRoSwitch"),Boolean(scenario.ro));
    if(scenario.ro)await fillWater("data-ro-water-key",scenario.ro);
    await apply();
    await choose("cultivation",scenario.cultivation);
    await choose("substrates",scenario.substrate);
    await choose("crop",scenario.crop);
    await choose("stage",scenario.stage);
    await open("method");
    assert.equal(await panel.locator("#stockFinalFlow,[data-field='injection_flow_l_per_h']").count(),0);
    await panel.locator("#stockDeliveryMode").selectOption(scenario.mode);
    if(scenario.mode==="direct") {
      await panel.locator("#nutritionVolumeUnit").selectOption("liter");
      await panel.locator("#nutritionVolumeDraft").fill(String(scenario.volume));
    } else {
      if(scenario.mode==="multi")await panel.locator("#stockTankCount").selectOption(String(scenario.count));
      assert.equal(await panel.locator("[data-manual-tank]").count(),scenario.count);
      await panel.locator("#stockIndependent").uncheck();
      assert.equal(await panel.locator("[data-manual-tank]:visible").count(),0);
      assert.equal(await panel.locator(".nutrition-stock-tank-advanced").count(),0);
      await panel.locator("#stockVolume").fill(String(scenario.volume));
      await panel.locator("#stockFactor").fill(String(scenario.factor));
      if(scenario.independent) {
        await panel.locator("#stockIndependent").check();
        for(const [id,tank] of Object.entries(scenario.tanks)) {
          await panel.locator('[data-tank="'+id+'"][data-field="liters"]').fill(String(tank.liters));
          await panel.locator('[data-tank="'+id+'"][data-field="factor"]').fill(String(tank.factor));
        }
      }
    }
    await panel.locator("[data-volume-apply]").click();
    await panel.waitFor({state:"hidden"});
    const reference=await fetchJson(page,"/nutrient-solutions/"+scenario.profile.replace(/\.yml$/,""));
    await open("formula");
    await panel.locator('[data-formula-id="'+scenario.profile+'"]').click();
    await panel.waitFor({state:"hidden"});
    await open("fertilizer");
    const selected=await panel.locator('#solverAllowedFertilizers [aria-selected="true"]').evaluateAll(nodes=>nodes.map(node=>node.dataset.fertilizerName));
    for(const name of selected)if(!materials.includes(name))await panel.locator('[data-fertilizer-name="'+name+'"]').click();
    for(const name of materials) {
      const row=panel.locator('[data-fertilizer-name="'+name+'"]');
      if(await row.getAttribute("aria-selected")!=="true")await row.click();
    }
    await setSwitch(panel.locator("#nutritionFertilizerMode"),scenario.automatic);
    await panel.locator("#nutritionFertilizerConfirm").click();
    await panel.waitFor({state:"hidden"});
    await open("economics");
    if(scenario.economics) {
      await panel.locator("#solverEconomicsEnabled").check();
      for(const [index,name] of materials.entries()) {
        await panel.locator('[data-price-for="'+name+'"]').fill(String(3.5+index));
      }
      await panel.locator('[data-stock-for="KNO₃"]').fill(scenario.variant===7?"2":"500");
    }
    await close();
    await open("overrides");
    if(scenario.fixed) {
      await panel.locator("#nutritionFixedFertilizer").selectOption("KNO₃");
      await panel.locator('[data-fixed-for="KNO₃"]').fill("20");
    }
    await close();
    await open("acid");
    if(scenario.irrigation_acid) {
      await panel.locator('[data-acid-chemical="irrigation"]').selectOption("HNO3");
      await panel.locator("[data-acid-alkalinity-basis]").selectOption("auto");
      await panel.locator('[data-acid-water-field="measured_ph"]').fill(String(scenario.ph));
      await panel.locator('[data-acid-field="target_ph"]').fill("5.8");
      await panel.locator('[data-acid-field="concentration_wt_percent"]').fill("38");
      await panel.locator('[data-acid-field="density_g_ml"]').fill("1.2335");
    }
    await close();
    await open("prepAcid");
    if(scenario.preparation_acid) {
      const scope=panel.locator('[data-preparation-acid-scope="'+(scenario.count?"A":"direct")+'"]');
      await prepEdit(scope,"chemical","H3PO4",true);
      await prepEdit(scope,"water_liters",Math.min(scenario.volume/2,100));
      await prepEdit(scope,"alkalinity_meq_l",2.4);
      await prepEdit(scope,"residual_meq_l",0.5);
      await prepEdit(scope,"concentration_wt_percent","85",true);
      await prepEdit(scope,"density_g_ml",1.68);
    }
    await close();
    await open("output");
    await panel.locator("#nutritionDetailBody > button").first().click();
    await panel.waitFor({state:"hidden"});
    await open("targets");
    assert.ok(await panel.locator("#solverTargetsTable input").count()>=12);
    await close();
    await open("guide");
    assert.ok((await panel.innerText()).length>300);
    await close();
    await open("history");
    await close();
    const response=page.waitForResponse(r=>r.url().endsWith("/solve")&&r.request().method()==="POST",{timeout:120000});
    await card("calculate").click();
    stages.push("calculate");
    const solved=await response;
    payload=solved.request().postDataJSON();
    assert.equal(solved.status(),200,await solved.text());
    result=await solved.json();
    verifyRequest(payload,result,scenario,reference);
    verifyCalculation(payload,result,scenario);
    const checkedReport=await verifyFarmerReport({panel,page,scenario,folder,result,stages});
    report=checkedReport.report;
    const {rows,ready}=checkedReport;
    await close();
    await open("history");
    const history=await fetchJson(page,"/solver-history");
    const oldIds=new Set(oldHistory.entries.map(item=>item.id));
    const newEntry=history.entries.find(item=>!oldIds.has(item.id));
    assert.ok(newEntry,"missing saved calculation");
    const detail=await fetchJson(page,"/solver-history/"+newEntry.id);
    near(detail.setup.liters,payload.liters,"saved volume");
    assert.deepEqual(detail.result.fertilizers,result.fertilizers,"saved doses");
    await panel.locator('[data-history-id="'+newEntry.id+'"]').click();
    await panel.locator("#copySolverHistoryEntry:enabled").waitFor();
    await panel.locator(".nutrition-history-detail").waitFor({state:"visible"});
    assert.deepEqual(errors,[]);
    const outcome={id:scenario.id,difficulty:scenario.difficulty,crop:scenario.crop,mode:scenario.mode,count:scenario.count,stages,status:"pass",field_approved:false,verified:ready,blocking_reasons:result.delivery_checks.blocking_reasons};
    if(folder)record(path.join(folder,scenario.id+".json"),{scenario,payload,result,rows,outcome});
    console.log("FARMER_JOURNEY "+JSON.stringify(outcome));
    return true;
  } catch(error) {
    if(folder) {
      record(path.join(folder,scenario.id+"-failure.json"),{scenario,stages,payload,result,report,error:String(error),pageErrors:errors});
      await page.screenshot({path:path.join(folder,scenario.id+"-failure.png"),fullPage:true}).catch(()=>{});
    }
    console.error("FARMER_JOURNEY "+JSON.stringify({id:scenario.id,difficulty:scenario.difficulty,status:"fail",stages,error:String(error)}));
    return false;
  } finally {await context.close();}
}
(async()=>{
  const cases=JSON.parse(process.env.HORTICALC_FARMER_JOURNEYS);
  const folder=process.env.HORTICALC_FARMER_JOURNEY_RESULTS;
  if(folder)fs.mkdirSync(folder,{recursive:true});
  const executablePath=process.env.HORTICALC_BROWSER_PATH||["/usr/bin/google-chrome","/usr/bin/chromium","/usr/bin/chromium-browser"].find(p=>fs.existsSync(p));
  const browser=await chromium.launch({headless:true,executablePath});
  let passed=0;
  try {
    for(const scenario of cases)if(await journey(browser,scenario,folder))passed++;
  } finally {await browser.close();}
  console.log("FARMER_JOURNEY_SUMMARY "+JSON.stringify({total:cases.length,passed,failed:cases.length-passed}));
  assert.equal(passed,cases.length);
})().catch(error=>{console.error(error);process.exitCode=1;});
