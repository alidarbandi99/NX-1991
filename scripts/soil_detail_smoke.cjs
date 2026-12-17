const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");
const folder = process.env.HORTICALC_SOIL_SCREENSHOTS;
const routes = [
  ["overview",".sl-overview"],["analysis","#soilMeasurements"],["reference","#soilBankPage"],["cropBank","#soilBankPage"],["stageBank","#soilBankPage"],["fieldBank","#soilBankPage"],["sampleBank","#soilBankPage"],["compareBank","#soilBankPage"],
  ["fields","#soilAtlasField"],["physical","#soilRootDepth"],["texture",'[data-sl-pane="texture"]'],
  ["fertility",'[data-sl-pane="fertility"]'],["history","#soilHistoryList"],
  ["compare","#soilCompareWith"],["report","#soilResult"],
];
async function open(root,key){
  const page=root.page();
  if(await root.locator("#soilBankPage").isVisible()){
    await page.goBack();
    await root.locator("#soilBankPage").waitFor({state:"hidden"});
  }
  if(await root.getAttribute("data-sl-page")!=="overview")await root.locator('.sl-tabs [data-sl-go="overview"]').click();
  const banks={cropBank:["analysis","soilCrop"],stageBank:["analysis","soilStage"],fieldBank:["fields","soilAtlasField"],sampleBank:["compare","soilSavedSample"],compareBank:["compare","soilCompareWith"]};
  if(banks[key]){
    const [parent,source]=banks[key];
    await root.locator('.sl-mobile [data-sl-go="'+parent+'"]').first().click();
    if(parent==="analysis")await root.locator("#soilAdvancedEntry").check();
    await root.locator('.sl-choice[data-sl-source="'+source+'"]').click();
  }else if(key!=="overview")await root.locator('.sl-mobile [data-sl-go="'+key+'"]').first().click();
  assert.equal(await root.locator("#soilBankPicker,#soilSectionMenu").count(),0);
  assert.equal(await root.getAttribute("data-sl-page"),key);
  assert.equal(await root.locator("dialog[open]").count(),0);
}
async function capture(page,root,name){
  await root.evaluate(node=>node.scrollIntoView({block:"start"}));
  const layout=await root.evaluate(node=>{
    const rect=node.getBoundingClientRect();
    const read=el=>globalThis.getComputedStyle(el);
    const probe=document.createElement("span");
    probe.style.color="var(--ag-background)";
    node.append(probe);
    const expected=read(probe).color;
    probe.remove();
    return {left:rect.left,right:rect.right,viewport:globalThis.innerWidth,overflow:node.scrollWidth-node.clientWidth,
      direction:read(node).direction, background:read(node).backgroundColor, expected,
      mobile:document.documentElement.dataset.uiLayout==="mobile",
      header:read(document.querySelector("#mobileSharedHeader")).backgroundColor,
      nav:read(document.querySelector("#mobileAppNavigation")).backgroundColor};
  });
  assert.ok(layout.left>=-1&&layout.right<=layout.viewport+1,JSON.stringify(layout));
  assert.ok(layout.overflow<=2,JSON.stringify(layout));
  assert.equal(layout.direction,"ltr");
  assert.equal(layout.background,layout.expected);
  if(layout.mobile){assert.equal(layout.header,layout.expected);assert.equal(layout.nav,layout.expected);}
  if(folder){fs.mkdirSync(folder,{recursive:true});await page.screenshot({path:path.join(folder,name+".png")});}
  console.log("SOIL_RENDER",name,JSON.stringify(layout));
}
async function download(page,button,suffix){
  const pending=page.waitForEvent("download");await button.click();
  const file=await pending;assert.ok(file.suggestedFilename().endsWith(suffix));
  const bytes=await fs.promises.readFile(await file.path());assert.ok(bytes.length>20);
  return bytes.toString();
}
async function dashboardButtons(root){
  const buttons=root.locator('.sl-mobile button[data-sl-go]');
  const count=await buttons.count();
  for(let i=0;i<count;i++){
    await open(root,"overview");
    const button=buttons.nth(i);
    const key=await button.getAttribute("data-sl-go");
    const measure=await button.getAttribute("data-sl-measure");
    await button.click();
    assert.equal(await root.getAttribute("data-sl-page"),key);
    if(measure)assert.equal(await root.locator('#soilMeasurements input[aria-label="'+measure+'"]').isVisible(),true);
    assert.equal(await root.locator("dialog[open]").count(),0);
    console.log("SOIL_BUTTON",i,key,measure||"");
  }
}
async function measure(root,key,value,method){
  const field=root.locator('#soilMeasurements input[aria-label="'+key+'"]');
  await field.fill(String(value));
  await root.locator('#soilMeasurements tr:has(input[aria-label="'+key+'"]) select').selectOption(method);
}
async function directTabs(page,root){
  await open(root,"texture");
  assert.equal(await root.locator("#soilMeasurements tbody tr:visible").count(),3);
  assert.equal(await root.locator("#soilMeasurements select:visible").count(),0);
  for(const [key,value] of [["sand",66],["silt",24],["clay",10]])await root.locator('#soilMeasurements input[aria-label="'+key+'"]').fill(String(value));
  const textureResponse=page.waitForResponse(r=>r.url().endsWith("/soil-test/diagnose")&&r.request().method()==="POST");
  await root.locator("#soilCalculate").click();
  const texture=await (await textureResponse).json();
  assert.equal(texture.laboratory_report.texture_code,"sandy_loam");
  await root.locator('[data-sl-pane="texture"] svg').first().waitFor();
  await open(root,"fertility");
  assert.equal(await root.locator("#soilMeasurements tbody tr:visible").count(),8);
  await root.locator('#soilMeasurements input[aria-label="P"]').fill("202.67");
  const nutrientResponse=page.waitForResponse(r=>r.url().endsWith("/soil-test/diagnose")&&r.request().method()==="POST");
  await root.locator("#soilCalculate").click();
  const nutrients=await (await nutrientResponse).json();
  assert.equal(nutrients.laboratory_report.rows.find(r=>r.key==="P").status,"high");
  await root.locator('.sl-nutrient-result[data-rating="high"]').waitFor();
  await open(root,"analysis");
  await root.locator('#soilMeasurements input[aria-label="N_total"]').fill("0.37");
  await root.locator('#soilMeasurements input[aria-label="OC"]').fill("3.74");
  await root.locator("#soilCalculate").click();
  await root.locator('[data-sl-report-action]:not([disabled])').waitFor();
  await open(root,"overview");
  assert.match(await root.locator('[data-sl-value="N_total"]').innerText(),/0[.٫]37|۰[.٫]۳۷/);
  assert.equal(await root.locator('[data-sl-unit="N_total"]').innerText(),"%");
  assert.match(await root.locator('[data-sl-value="OC"]').innerText(),/3[.٫]74|۳[.٫]۷۴/);
  assert.equal(await root.locator('.sl-nutrients [data-sl-measure="P"]').getAttribute("data-rating"),"high");
  assert.equal(await root.locator('[data-sl-value="sand"]').innerText().then(s=>s.includes("%")),true);
  await capture(page,root,"fa-overview-populated");
  await open(root,"history");
  assert.equal(await root.locator("#soilSavedSample").isVisible(),false);
  assert.equal(await root.locator("#soilHistoryList .sl-history-sample").count(),0);
  assert.equal(await root.locator("#soilHistoryList [data-sl-go=analysis]").isEnabled(),true);
  assert.equal(await root.locator("#soilHistoryList [data-sl-go=compare]").isDisabled(),true);
  await open(root,"analysis");
  await root.locator("#soilReset").click();
}
async function sample(page,root){
  const bank=root.locator("#soilBankPage");
  for(const key of ["iran_calcareous_olsen","iran_lab_general"]){
    await open(root,"reference");
    await bank.locator('[data-bank-value="'+key+'"]').click();
    await bank.waitFor({state:"hidden"});
    assert.equal(await root.locator("#soilReference").inputValue(),key);
  }
  await open(root,"cropBank");
  await bank.locator('input[type="search"]').fill("فلفل");
  await bank.locator(".sl-options button").first().click();
  await bank.waitFor({state:"hidden"});
  await open(root,"stageBank");
  await bank.locator('[data-bank-value="fruiting"]').click();
  await bank.waitFor({state:"hidden"});
  assert.equal(await root.locator("#soilStage").inputValue(),"fruiting");
  await open(root,"fields");
  await root.locator("#soilAtlasRefresh").click();
  await root.locator("#soilField").fill("QA-Field");
  await open(root,"analysis");
  await root.locator("#soilMeasurementGroup").selectOption("all");
  await root.locator("#soilAdvancedEntry").uncheck();
  assert.equal(await root.locator("#soilAdvancedEntry").isChecked(),false);
  assert.equal(await root.locator('#soilMeasurements tr:has(input[aria-label="P"]) select').isVisible(),false);
  await root.locator("#soilAdvancedEntry").check();
  assert.equal(await root.locator('#soilMeasurements tr:has(input[aria-label="P"]) select').isVisible(),true);
  await root.locator("#soilSampleName").fill("QA-Soil-1");
  await root.locator("#soilLabNumber").fill("QA-Lab");
  await root.locator("#soilApplicantName").fill("QA-Applicant");
  await root.locator("#soilSamplingDate").fill("2026-10-10");
  await root.locator("#soilAnalysisDate").fill("2026-10-11");
  await root.locator("#soilDepthStart").fill("0");await root.locator("#soilDepthEnd").fill("30");
  await root.locator("#soilRootDepth").fill("40");
  await root.locator("#soilMeasurementGroup").selectOption("basic");
  assert.equal(await root.locator('#soilMeasurements input[aria-label="pH"]').isVisible(),true);
  assert.equal(await root.locator('#soilMeasurements input[aria-label="P"]').isVisible(),false);
  await root.locator("#soilMeasurementGroup").selectOption("all");
  await measure(root,"pH",7.2,"water_1_2_5");
  await measure(root,"EC",1.2,"saturated_paste_extract_25c");
  await measure(root,"OM",2.8,"loss_on_ignition");
  await measure(root,"P",5,"olsen");
  for(const [key,value] of [["sand",40],["silt",40],["clay",20]])await measure(root,key,value,"hydrometer");
  await open(root,"physical");
  await measure(root,"penetration_resistance",2.2,"cone_penetrometer_field_capacity");
  await capture(page,root,"fa-physical-entry");
  await root.locator("#soilCalculate").click();
  await root.locator('[data-sl-report-action]:not([disabled])').waitFor();
  await root.locator('[data-sl-report-action]').click();
  await root.locator("#soilReportPdf:not([disabled])").waitFor();
  assert.match(await root.locator("#soilResult").innerText(),/QA-Soil-1/);
  assert.match(await root.locator("#soilResult .lab-doc-meta").innerText(),/QA-Applicant/);
  assert.match(await root.locator("#soilResult .lab-doc-meta").innerText(),/2026-10-11/);
  assert.match(await root.locator("#soilResult .lab-doc-meta").innerText(),/40 cm|۴۰ cm/);
  const phosphorus=root.locator('#soilResult .lab-report-table tr[data-element="P"]');
  assert.equal(await phosphorus.getAttribute("data-tone"),"low");
  assert.equal(await phosphorus.locator("td").count(),6);
  assert.match(await phosphorus.locator("td").nth(2).innerText(),/25|۲۵/);
  assert.match(await phosphorus.locator("td").nth(4).innerText(),/50|۵۰/);
  assert.equal(await root.locator("#soilResult svg").count(),0);
  assert.equal(await root.locator("#soilNutritionEnabled").isChecked(),false);
  const json=JSON.parse(await download(page,root.locator("#soilExport"),".json"));
  assert.equal(json.numeric_fertilizer_recommendation,null);
  assert.ok(json.derived_metrics.texture_usda);
  assert.equal(json.sample_metadata.applicant_name,"QA-Applicant");
  assert.equal(Number(json.sample_metadata.root_depth_cm),40);
  assert.match(await download(page,root.locator("#soilReportPdf"),".pdf"),/^%PDF/);
  assert.match(await download(page,root.locator("#soilReportDownload"),".txt"),/QA-Soil-1/);
  await page.evaluate(()=>{globalThis.__soilPrint="";globalThis.print=()=>{globalThis.__soilPrint=document.querySelector("#sciencePrintableSheet")?.textContent||"";};});
  await root.locator("#soilReportPrint").click();
  assert.match(await page.evaluate(()=>globalThis.__soilPrint),/QA-Soil-1/);
  await page.evaluate(()=>globalThis.dispatchEvent(new globalThis.Event("afterprint")));
  await root.locator("#soilSampleSave").click();
  await root.locator("#soilSampleName").fill("QA-Soil-2");
  await root.locator("#soilSampleSave").click();
  await capture(page,root,"fa-report");
  await open(root,"history");
  assert.equal(await root.locator("#soilHistoryList .sl-history-sample").count(),2);
  await root.locator('.sl-history-sample[data-sample-index="0"]').click();
  assert.equal(await root.locator("#soilSampleLoad").isEnabled(),true);
  assert.equal(await root.locator("#soilSavedSample").inputValue(),"0");
  await root.locator("#soilHistoryList [data-sl-go=compare]").click();
  assert.equal(await root.getAttribute("data-sl-page"),"compare");
  await root.locator("#soilSavedSample").selectOption("0");
  await root.locator("#soilCompareWith").selectOption("1");
  await root.locator("#soilCompare").click();
  assert.match(await root.locator("#soilComparison").innerText(),/QA-Soil-2/);
  await capture(page,root,"fa-compare");
  await root.locator("#soilSearch").fill("QA-Soil-2");
  assert.equal(await root.locator("#soilSavedSample option").count(),2);
  await root.locator("#soilSearch").fill("");
  await root.locator("#soilSavedSample").selectOption("1");
  page.once("dialog",dialog=>dialog.accept());
  await root.locator("#soilSampleDelete").click();
  await root.locator("#soilSavedSample").selectOption("0");
  await root.locator("#soilSampleLoad").click();
  await root.locator("#soilReportDownload:not([disabled])").waitFor();
  assert.equal(await root.locator('#soilMeasurements input[aria-label="P"]').inputValue(),"5");
  await open(root,"report");
  await root.locator("#soilNutritionEnabled").check();
  await root.locator("#soilNutritionEnabled").uncheck();
  console.log("SOIL_SAMPLE_ACCEPTANCE PASS");
}
(async()=>{
  const executablePath=process.env.HORTICALC_BROWSER_PATH||["/usr/bin/google-chrome","/usr/bin/chromium","/usr/bin/chromium-browser"].find(file=>fs.existsSync(file));
  const browser=await chromium.launch({headless:true,executablePath});
  try{
    const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,acceptDownloads:true});
    const errors=[];page.on("pageerror",error=>errors.push(error.message));
    await page.goto(process.env.HORTICALC_TEST_URL,{waitUntil:"domcontentloaded"});
    await page.locator('#apiStatus[data-state="ready"]').waitFor({state:"attached"});
    await page.evaluate(async()=>{const {setLocale}=await import("/i18n/runtime.js");setLocale("fa",{persist:false});await document.fonts.ready;});
    await page.locator('#mobileAppNavigation [data-dashboard-route="modules"]').click();
    await page.locator('#mobileModules [data-dashboard-route="soil"]').click();
    const root=page.locator("#soilTestDialog");
    await root.locator("#soilCalculate:not([disabled])").waitFor({state:"attached"});
    assert.equal(await root.locator(".sl-direct-links,#soilSectionMenu").count(),0);
    await dashboardButtons(root);
    await open(root,"analysis");
    await root.locator("#soilReset").click();
    assert.equal(await root.locator("#soilMeasurementGroup").inputValue(),"standard");
    assert.equal(await root.locator("#soilMeasurements tbody tr:visible").count(),14);
    assert.equal(await root.locator("#soilMeasurements select:visible").count(),0);
    assert.deepEqual(await root.locator("#soilMeasurements tbody tr:visible input").evaluateAll(inputs=>inputs.map(input=>input.getAttribute("aria-label"))),"EC pH OC N_total P K Zn Fe Cu Mn TNV sand silt clay".split(" "));
    await root.locator("#soilMeasurementGroup").selectOption("special");
    assert.ok(await root.locator("#soilMeasurements select:visible").count()>0);
    await root.locator("#soilReset").click();
    await directTabs(page,root);
    await sample(page,root);
    for(const [locale,width] of [["fa",320],["en",430],["de",390],["es",390],["nl",390],["zh",390],["fa",1024],["fa",1440]]){
      await page.setViewportSize({width,height:844});
      await page.evaluate(async locale=>{const {setLocale}=await import("/i18n/runtime.js");setLocale(locale,{persist:false});await document.fonts.ready;},locale);
      for(const [key,selector] of routes){
        await open(root,key);
        await root.locator(selector).waitFor({state:"visible"});
        await capture(page,root,locale+"-"+width+"-"+key);
      }
    }
    await open(root,"analysis");
    await root.locator("#soilMeasurementGroup").selectOption("all");
    await root.locator('#soilMeasurements input[aria-label="P"]').fill("6");
    assert.equal(await root.locator("#soilReportPdf").isDisabled(),true);
    await root.locator("#soilReset").click();
    assert.equal(await root.locator('#soilMeasurements input[aria-label="P"]').inputValue(),"");
    assert.deepEqual(errors,[]);
    console.log("SOIL_BROWSER_ACCEPTANCE PASS");
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
