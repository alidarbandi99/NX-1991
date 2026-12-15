const assert = require("node:assert/strict");
const fs = require("node:fs");
const { Buffer } = require("node:buffer");
const path = require("node:path");
const { chromium } = require("playwright");

const folder = process.env.HORTICALC_CLIMATE_SCREENSHOTS;
const checked = [];
const routes = [
  ["readings", "targets", "#climatePresetPicker"],
  ["readings", "crop", "#climateChoiceBank"],
  ["readings", "period", "#climateChoiceBank"],
  ["readings", "zone", "#climateZone"],
  ["readings", "equipment", "#climateEquipmentFields"],
  ["readings", "outside", "#climateExtraFields"],
  ["readings", "air_temp_c", 'input[aria-label="air_temp_c"]'],
  ["readings", "ppfd_umol_m2_s", 'input[aria-label="ppfd_umol_m2_s"]'],
  ["planning", "light", "#climateLightPlanner"],
  ["planning", "engineering", "#climateEngineeringPlanner"],
  ["planning", "ventilation", "#climateVentPlanner"],
  ["planning", "scenario", "#climateDynamicPlanner"],
  ["planning", "thermal", "#climateThermalPlanner"],
  ["history", "history", "#climateHistory"],
  ["analysis", "sensors", "#climateSensorsPlanner"],
  ["analysis", "online", "#climateCloudPlanner"],
  ["analysis", "reference", "#climateV4References"],
  ["analysis", "vpd", "#climateVpdGuide"],
];

async function route(dialog, group, detail) {
  const page=dialog.page();
  const quick = page.locator("#climateQuickEdit");
  if (await quick.isVisible()) {
    await page.keyboard.press("Escape");
    await quick.waitFor({state:"hidden"});
  }
  if (await dialog.isVisible()) {
    await page.goBack();
    await page.locator("#climateV4").waitFor();
  }
  const metrics={crop:"crop",period:"period",zone:"zone_id",air_temp_c:"air_temp_c",rh_percent:"rh_percent",ppfd_umol_m2_s:"ppfd_umol_m2_s",co2_ppm:"co2_ppm",leaf_temp_c:"leaf_temp_c"};
  if (["readings","reports","online"].includes(detail)) {
    await page.locator('#climateV4 [data-cl-action="'+detail+'"]').click();
  } else {
    await page.locator('#climateV4 [data-cl-action="readings"]').click();
    await page.locator("#climateTools details").evaluate(el=>{el.open=true;});
    await page.locator('#climateTools [data-cl-action="'+detail+'"]').first().click();
  }
  if (metrics[detail]) {
    await quick.waitFor();
    assert.equal(await quick.getAttribute("data-navigation-key"),detail);
    assert.equal(await page.locator("#climateV4").isVisible(),false);
    assert.equal(await dialog.isVisible(),true);
    assert.equal(await page.locator("dialog[open]").count(),1);
    assert.ok(await quick.evaluate(el => el.matches(":modal") && el.offsetHeight <= globalThis.innerHeight*.65+1));
    checked.push(group + ":" + detail);
    return quick;
  }
  await dialog.waitFor();
  assert.equal(await dialog.getAttribute("data-navigation-key"), detail);
  assert.equal(await page.locator("#climateV4").isVisible(),false);
  assert.equal(await page.locator("#climateDialog, #climateDetailLinks, #climateContextNext, [data-cl-flow]").count(),0);
  assert.equal(await page.locator("dialog[open]").count(),0);
  checked.push(group + ":" + detail);
  return dialog;
}
async function capture(page, dialog, name) {
  const layout = await dialog.evaluate(node => {
    const rect = node.getBoundingClientRect();
    const controls = [...node.querySelectorAll("button, input:not([type=checkbox]), select")].filter(el => el.getClientRects().length && !el.closest("[hidden], [data-detail-hidden]"));
    const read=el=>globalThis.getComputedStyle(el);
    const probe=document.createElement("span");
    probe.style.color=node.id==="climateQuickEdit"?"var(--ag-stem-panel)":"var(--ag-background)";
    node.append(probe);
    const expected=read(probe).color;
    probe.remove();
    return { left: rect.left, right: rect.right, viewport: globalThis.innerWidth, overflow: node.scrollWidth - node.clientWidth,
      direction:read(node).direction, background:read(node).backgroundColor, expected,
      font:read(node).fontFamily, locale:document.documentElement.lang,
      mobile:document.documentElement.dataset.uiLayout==="mobile",
      header:read(document.querySelector("#mobileSharedHeader")).backgroundColor,
      nav:read(document.querySelector("#mobileAppNavigation")).backgroundColor,
      small: controls.filter(el => el.getBoundingClientRect().height < 40).map(el => el.id || el.textContent || el.tagName) };
  });
  assert.ok(layout.left >= -1 && layout.right <= layout.viewport + 1, JSON.stringify(layout));
  assert.ok(layout.overflow <= 2, JSON.stringify(layout));
  assert.deepEqual(layout.small, [], JSON.stringify(layout));
  assert.equal(layout.direction,await dialog.evaluate(el=>el.id==="climateQuickEdit" && document.documentElement.lang==="fa"?"rtl":"ltr"));
  assert.equal(layout.background,layout.expected);
  assert.match(layout.font,layout.locale==="fa"?/vazirmatn/i:/inter/i,JSON.stringify(layout));
  if(layout.mobile && await dialog.getAttribute("id")!=="climateQuickEdit"){assert.equal(layout.header,layout.expected);assert.equal(layout.nav,layout.expected);}
  if (folder) {
    fs.mkdirSync(folder, { recursive: true });
    await dialog.screenshot({ path: path.join(folder, name + ".png") });
  }
  console.log("CLIMATE_FORM_GEOMETRY", name, JSON.stringify(layout));
}

async function download(page, button, suffix) {
  const pending = page.waitForEvent("download");
  await button.click();
  const file = await pending;
  assert.ok(file.suggestedFilename().endsWith(suffix));
  assert.ok((await fs.promises.stat(await file.path())).size > 20);
}

async function exerciseReportActions(page,copy,print) {
  await page.evaluate(()=>globalThis.navigator.clipboard.writeText("")); 
  await copy.click();
  await page.waitForFunction(async()=> (await globalThis.navigator.clipboard.readText()).includes("Agrinest NutriLab"));
  // Observe the real print-sheet creation without opening the OS print dialog.
  await page.evaluate(()=>{globalThis.__clPrint="";globalThis.print=()=>{globalThis.__clPrint=document.querySelector("#sciencePrintableSheet")?.textContent || "";};});
  await print.click();
  assert.match(await page.evaluate(()=>globalThis.__clPrint),/Agrinest NutriLab/);
  await page.evaluate(()=>globalThis.dispatchEvent(new globalThis.Event("afterprint")));
}

async function calculateTool(page, root) {
  await root.locator('[data-cl-control="calculate"]').click();
  await root.locator('[data-cl-control="export"]:not([disabled])').waitFor({ state: "visible" });
  await download(page, root.locator('[data-cl-control="export"]'), ".json");
  assert.equal(await root.locator('[data-cl-control="copy"]').isEnabled(), true);
  await exerciseReportActions(page,root.locator('[data-cl-control="copy"]'),root.locator('[data-cl-control="print"]'));
  checked.push(await root.getAttribute("id") + ":calculate/export");
}

async function fields(root, data) {
  for (const [key, value] of Object.entries(data)) {
    await root.locator('[data-climate-field="' + key + '"]').fill(String(value));
  }
}

async function manual(page, dialog) {
  await route(dialog,"readings","context");
  await dialog.locator("#climateZone").fill("QA-Climate");
  await dialog.locator("#climateStation").fill("QA-Station");
  await dialog.locator("#climateTimestamp").fill("2026-12-06T12:00");
  await capture(page,dialog,"fa-context");
  await dialog.locator("#climateApplyReading").click();
  await dialog.waitFor({state:"hidden"});
  const quick = await route(dialog,"readings","crop");
  await quick.locator('[data-cl-bank-value="pepper"]').click();
  await quick.waitFor({state:"hidden"});
  assert.equal(await page.locator("#climateExpertCrop").inputValue(),"pepper");
  await route(dialog,"readings","crop");
  assert.equal(await quick.locator('[data-cl-bank-value="pepper"]').getAttribute("aria-pressed"),"true");
  await route(dialog,"readings","period");
  await quick.locator('[data-cl-bank-value="day"]').click();
  await quick.waitFor({state:"hidden"});
  await route(dialog,"readings","rh_percent");
  await quick.locator("input").fill("۱۰۱");
  await quick.locator("button[type=submit]").click();
  assert.equal(await quick.locator("input").getAttribute("aria-invalid"),"true");
  await quick.locator("input").fill("۷۰٫۵");
  await quick.locator("button[type=submit]").click();
  await quick.waitFor({state:"hidden"});
  assert.equal(await dialog.locator('input[aria-label="rh_percent"]').inputValue(),"70.5");
  await route(dialog,"readings","targets");
  await dialog.locator('[data-cl-preset="crop"]').click();
  await quick.locator('[data-cl-bank-value="pepper"]').click();
  await quick.waitFor({state:"hidden"});
  assert.equal(await dialog.getAttribute("data-navigation-key"),"targets");
  assert.notEqual(await dialog.locator("#climatePresetRange").innerText(),"—");
  await dialog.locator('[data-cl-preset="period"]').click();
  await quick.locator('[data-cl-bank-value="day"]').click();
  await quick.waitFor({state:"hidden"});
  assert.equal(await page.locator("#climateExpertPeriod").inputValue(),"day");
  await route(dialog,"readings","readings");
  for (const id of ["climateContextPanel","climateMeasurementPanel","climateExtraPanel","climateApplyReading"]) {
    assert.equal(await dialog.locator("#"+id).isVisible(),true,id);
  }
  assert.equal(await page.locator("#climateModule #climateDetailPanel").count(),1);
  assert.equal(await page.locator('input[aria-label="air_temp_c"]').count(),1);
  await dialog.locator('input[aria-label="air_temp_c"]').fill("25");
  await dialog.locator('input[aria-label="rh_percent"]').fill("70");
  await dialog.locator('input[aria-label="leaf_temp_c"]').fill("23");
  await dialog.locator("#climate-unit-inside").selectOption("lux");
  await dialog.locator("#climate-unit-outside").selectOption("lux");
  for(const [key,value] of Object.entries({outside_temp_c:10,outside_rh_percent:80,wind_m_s:2,illuminance_lux:27000,outside_illuminance_lux:54000,rootzone_temp_c:30,co2_ppm:500,outside_co2_ppm:420})) await dialog.locator('input[aria-label="'+key+'"]').fill(String(value));
  await dialog.locator("#climate-indoor_light_spectrum").selectOption("sunlight");
  await dialog.locator("#climate-outdoor_light_spectrum").selectOption("sunlight");
  await capture(page,dialog,"fa-readings");
  await dialog.locator("#climateApplyReading").click();
  await dialog.waitFor({state:"hidden"});
  const dashboard=page.locator("#climateV4");
  await dashboard.waitFor();
  assert.equal(await dashboard.locator("button").count(),3);
  assert.equal(await dashboard.locator("img,video,canvas").count(),0);
  assert.match(await dashboard.locator('[data-chart="light"] .cv-key').innerText(),/500/);
  assert.match(await dashboard.locator('[data-chart="light"] .cv-key').innerText(),/1,000|1000/);
  assert.equal(await dashboard.locator('[data-chart="temp"] polyline').count(),0);
  assert.equal(await dashboard.locator('[data-chart="temp"]').getAttribute("data-climate-state"),"within");
  await route(dialog,"readings","readings");
  assert.equal(await dialog.locator('input[aria-label="air_temp_c"]').inputValue(),"25");
  await dialog.locator("#climateApplyReading").click();
  await dialog.waitFor({state:"hidden"});
  await route(dialog,"analysis","report");
  await dialog.locator("#climateCopy:not([disabled])").waitFor();
  assert.equal(await dialog.getAttribute("data-navigation-key"),"report");
  assert.match(await dialog.locator("#climateResult").innerText(),/QA-Climate/);
  await capture(page,dialog,"fa-report");
  await download(page,dialog.locator("#climateExport"),".json");
  await download(page,dialog.locator("#climatePdf"),".pdf");
  await exerciseReportActions(page,dialog.locator("#climateCopy"),dialog.locator("#climatePrint"));
  await dialog.locator("#climateSave").click();
  await dialog.locator("#climatePdf:not([disabled])").waitFor();
  await route(dialog,"history","history");
  await dialog.locator("#climateHistoryExport:not([disabled])").waitFor();
  assert.equal(await dialog.locator("#climateZone").isVisible(),true);
  await page.waitForFunction(()=>document.querySelector("#climateHistoryResult").textContent.includes("QA-Climate")&&!document.querySelector("#climateHistoryExport").disabled);
  assert.match(await dialog.locator("#climateHistoryResult").innerText(),/QA-Climate/);
  for(const key of ["rootzone_temp_c","outside_temp_c","outside_rh_percent","outside_illuminance_lux","climateOutsidePpfd"]) {
    assert.equal(await dialog.locator('[data-climate-history-metric="'+key+'"]').isVisible(),true,key);
  }
  await download(page,dialog.locator("#climateHistoryExport"),".json");
  await download(page,dialog.locator("#climateHistoryPdf"),".pdf");
  await dialog.locator("#climateHistoryPrint").click();
  assert.match(await page.evaluate(()=>globalThis.__clPrint),/QA-Climate/);
  await page.evaluate(()=>globalThis.dispatchEvent(new globalThis.Event("afterprint")));
  const analysisResponse=page.waitForResponse(response=>response.url().endsWith("/climate/analyze")&&response.request().method()==="POST");
  await dialog.locator("#climateJournalAnalyze").click();
  const analyzed=await analysisResponse;
  assert.equal(analyzed.status(),200);
  const recorded=analyzed.request().postDataJSON().data.observations[0];
  assert.equal(recorded.air_temp_c,25);
  assert.equal(recorded.rootzone_temp_c,30);
  assert.equal(recorded.sensor_id,"QA-Station");
  assert.equal(Object.hasOwn(recorded,"ppfd_umol_m2_s"),false);
  assert.equal((await analyzed.json()).streams[0].daily[0].dli_mol_m2_day,null);
  await dialog.locator('#climateSensorsForm [data-cl-control="export"]:not([disabled])').waitFor();
  checked.push("manual:context/readings/calculate/save/history/JSON/PDF");
}

async function planners(page,dialog) {
  await route(dialog,"planning","light");
  const light=dialog.locator("#climateLightForm");
  assert.equal(await light.locator("#climateLightCrop").isDisabled(),true);
  assert.equal(await light.locator("#climateLightCrop").inputValue(),"pepper");
  assert.match(await light.locator("[role=status]").first().innerText(),/۵۰۰|500/);
  await light.locator("#climateDliPreset").selectOption("min");
  const row=light.locator(".cl-interval").first();
  await row.locator('[data-cl-light-field="start"]').fill("00:00");
  await row.locator('[data-cl-light-field="end"]').fill("24:00");
  await row.locator('[data-cl-light-field="value"]').fill("100");
  assert.equal(await row.locator('[data-cl-light-field="spectrum"]').isVisible(),false);
  await row.locator('[data-cl-light-field="unit"]').selectOption("lux");
  assert.equal(await row.locator('[data-cl-light-field="spectrum"]').isVisible(),true);
  await row.locator('[data-cl-light-field="spectrum"]').selectOption("calibrated");
  assert.equal(await row.locator('[data-cl-light-field="factor"]').isVisible(),true);
  await row.locator('[data-cl-light-field="spectrum"]').selectOption("sunlight");
  assert.equal(await row.locator('[data-cl-light-field="factor"]').isVisible(),false);
  await row.locator('[data-cl-light-field="unit"]').selectOption("ppfd");
  await light.locator('[data-cl-control="add"]').click();
  await light.locator(".cl-interval").last().locator('[data-cl-control="remove"]').click();
  await calculateTool(page,light);
  await route(dialog,"planning","engineering");
  const eng=dialog.locator("#climateEngineeringForm");
  assert.equal(await eng.locator('[data-climate-field="indoor_temp_c"]').evaluate(el=>el.readOnly),true);
  assert.equal(await eng.locator('[data-climate-field="indoor_temp_c"]').inputValue(),"25");
  assert.equal(await eng.locator('[data-climate-field="leaf_temp_c"]').inputValue(),"23");
  await fields(eng,{volume_m3:5000,floor_area_m2:1000,pressure_kpa:101.3,target_temp_c:25,target_rh_percent:70,envelope_ua_w_k:6000,net_sensible_gain_kw:0,background_airflow_m3_h:1000,moisture_generation_kg_h:20,dehumidifier_kg_h:0});
  await calculateTool(page,eng);
  await route(dialog,"planning","ventilation");
  const vent=dialog.locator("#climateVentForm");
  await fields(vent,{volume_m3:500,lower_minus_upper_wind_cp:0.5,vertical_separation_m:0,desired_airflow_m3_h:10800,coefficients_reference:"Measured QA coefficients"});
  for(const key of ["length_m","width_m","count","discharge_coefficient","max_open_percent"]){
    const value={length_m:10,width_m:1,count:1,discharge_coefficient:0.6,max_open_percent:100}[key];
    for(const input of await vent.locator('[data-climate-field="'+key+'"]').all())await input.fill(String(value));
  }
  await calculateTool(page,vent);
  await route(dialog,"planning","scenario");
  const scenario=dialog.locator("#climateDynamicForm");
  assert.equal(await scenario.locator('[data-climate-field="leaf_air_offset_c"]').inputValue(),"-2");
  assert.equal(await scenario.locator('[data-climate-field="leaf_air_offset_c"]').evaluate(el=>el.readOnly),true);
  await fields(scenario,{volume_m3:500,thermal_capacity_kwh_k:10,envelope_ua_kw_k:5,pressure_kpa:101.3,calibration_reference:"Measured QA thermal mass",duration_minutes:60,outside_temp_c:20,outside_rh_percent:40,airflow_m3_h:0,net_sensible_gain_kw:0,net_water_vapor_kg_h:0});
  await scenario.locator('[data-cl-control="add"]').click();
  await scenario.locator(".cl-interval").last().locator('[data-cl-control="remove"]').click();
  await calculateTool(page,scenario);
  await route(dialog,"planning","thermal");
  const thermal=dialog.locator("#climateThermalForm");
  await fields(thermal,{open_ua_w_k:5000,closed_ua_w_k:3000,other_heat_loss_kw:10,heating_capacity_kw:80,operating_hours:10,heating_efficiency_percent:80,measured_reference:"Measured QA UA comparison"});
  await calculateTool(page,thermal);
}

async function verifyUpdatedReading(page,dialog) {
  await route(dialog,"readings","readings");
  await dialog.locator('input[aria-label="air_temp_c"]').fill("26");
  await dialog.locator('input[aria-label="rh_percent"]').fill("65");
  await dialog.locator("#climateApplyReading").click();
  await dialog.waitFor({state:"hidden"});
  await route(dialog,"analysis","report");
  await dialog.locator("#climateCopy:not([disabled])").waitFor();
  await route(dialog,"planning","engineering");
  const eng=dialog.locator("#climateEngineeringForm");
  assert.equal(await eng.locator('[data-climate-field="indoor_temp_c"]').inputValue(),"26");
  assert.equal(await eng.locator('[data-climate-field="indoor_rh_percent"]').inputValue(),"65");
  assert.equal(await eng.locator('[data-cl-control="export"]').isDisabled(),true);
  await route(dialog,"planning","scenario");
  const scenario=dialog.locator("#climateDynamicForm");
  assert.equal(await scenario.locator('[data-climate-field="indoor_temp_c"]').inputValue(),"26");
  assert.equal(await scenario.locator('[data-climate-field="leaf_air_offset_c"]').inputValue(),"-3");
  assert.equal(await scenario.locator('[data-cl-control="export"]').isDisabled(),true);
  await route(dialog,"planning","ventilation");
  assert.equal(await dialog.locator('#climateVentForm [data-climate-field="indoor_temp_c"]').inputValue(),"26");
  await route(dialog,"planning","thermal");
  assert.equal(await dialog.locator('#climateThermalForm [data-climate-field="indoor_temp_c"]').inputValue(),"26");
  checked.push("shared-reading:updated-temperature/RH/all-engineering-tools/stale-export-invalidated");
}

async function analysis(page,dialog) {
  await route(dialog,"analysis","sensors");
  const sensor=dialog.locator("#climateSensorsForm");
  const data={observations:[{timestamp:"2026-12-06T12:00:00+03:30",zone_id:"QA",sensor_id:"S1",air_temp_c:25,rh_percent:70}]};
  await sensor.locator("input[type=file]").setInputFiles({name:"test-sensor.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(data))});
  await sensor.locator("textarea").waitFor();
  await page.waitForFunction(()=>document.querySelector("#climateSensorsForm textarea").value.includes("QA"));
  await calculateTool(page,sensor);
  await route(dialog,"analysis","online");
  const cloud=dialog.locator("#climateCloudForm");
  await cloud.locator('[data-cl-control="check"]').click();
  await cloud.locator(".cl-tool-results p").first().waitFor();
  await cloud.locator('[data-cl-control="analyze"]').click();
  await cloud.locator('[role=status]:not(:empty)').waitFor();
  assert.equal(await cloud.locator('[data-cl-control="copy"]').isDisabled(),true);
  assert.equal(await cloud.locator('[data-cl-control="print"]').isDisabled(),true);
  checked.push("online:capabilities/no-consent-or-no-reading");
}

(async()=>{
  const executablePath=process.env.HORTICALC_BROWSER_PATH || ["/usr/bin/google-chrome","/usr/bin/chromium","/usr/bin/chromium-browser"].find(file=>fs.existsSync(file));
  const browser=await chromium.launch({headless:true,executablePath});
  try{
    const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,acceptDownloads:true});
    await page.context().grantPermissions(["clipboard-read","clipboard-write"]);
    const errors=[];page.on("pageerror",error=>errors.push(error.message));
    await page.goto(process.env.HORTICALC_TEST_URL,{waitUntil:"domcontentloaded"});
    await page.locator('#apiStatus[data-state="ready"]').waitFor({state:"attached"});
    await page.evaluate(async()=>{const {setLocale}=await import("/i18n/runtime.js");setLocale("fa",{persist:false});await document.fonts.ready;});
    await page.locator('#mobileAppNavigation [data-dashboard-route="modules"]').click();
    await page.locator('#mobileModules [data-dashboard-route="climate"]').click();
    await page.locator('#climateV4 [data-cl-action="readings"]').click();
    assert.equal(await page.locator('#climateDetailPanel input[aria-label="air_temp_c"]').inputValue(),"25");
    assert.equal(await page.locator("#climateDetailPanel label[data-cs-field]:visible").count(),13);
    await page.locator("#climateResetSettings").click();
    assert.equal(await page.locator('#climateDetailPanel input[aria-label="air_temp_c"]').inputValue(),"");
    await page.locator("#climateTools details").evaluate(el=>{el.open=true;});
    await page.locator('#climateTools [data-cl-action="zone"]').click();
    const dialog=page.locator("#climateDetailPanel");
    await page.locator("#climateQuickEdit").waitFor();
    await manual(page,dialog);
    await planners(page,dialog);
    await analysis(page,dialog);
    await route(dialog,"analysis","report");
    const bundleDownload=page.waitForEvent("download");
    await dialog.locator("#climateBundle").click();
    const bundleFile=await bundleDownload;
    const bundle=JSON.parse(await fs.promises.readFile(await bundleFile.path(),"utf8"));
    assert.equal(bundle.scope,"independent_session_reports");
    for(const key of ["manual","light","engineering","vent","dynamic","thermal","imported_observations"])assert.ok(bundle.reports[key],key);
    assert.equal(bundle.reports.engineering.inputs.indoor_temp_c,25);
    assert.equal(bundle.reports.vent.inputs.wind_m_s,2);
    assert.equal(bundle.reports.dynamic.inputs.indoor_rh_percent,70);
    assert.equal(bundle.reports.dynamic.inputs.leaf_air_offset_c,-2);
    assert.equal(bundle.reports.engineering.inputs.outdoor_rh_percent,80);
    assert.equal(bundle.reports.engineering.inputs.outdoor_co2_ppm,420);
    assert.equal(bundle.reports.vent.inputs.outdoor_temp_c,10);
    assert.equal(bundle.reports.thermal.inputs.indoor_temp_c,25);
    assert.equal(bundle.reports.thermal.inputs.outdoor_temp_c,10);
    assert.equal(bundle.reports.manual.light_snapshot.inside.ppfd_umol_m2_s,500);
    assert.equal(bundle.reports.engineering.imported_reading_context.zone_id,"QA-Climate");
    await verifyUpdatedReading(page,dialog);
    for(const [locale,width] of [["fa",320],["en",430],["de",390],["es",390],["nl",390],["zh",390],["fa",1024]]){
      await page.setViewportSize({width,height:844});
      await page.evaluate(async locale=>{const {setLocale}=await import("/i18n/runtime.js");setLocale(locale,{persist:false});await document.fonts.ready;},locale);
      for(const [group,key,selector] of routes){
        const surface = await route(dialog,group,key);
        const control = selector === "#climateChoiceBank" ? "button[data-cl-bank-value]" : selector === "#climateZone" ? "input" : selector;
        assert.equal(await surface.locator(control).first().isVisible(),true);
        await capture(page,surface,locale+"-"+width+"-"+key);
      }
    }
    await page.keyboard.press("Escape");
    await page.locator("#climateDetailPanel").waitFor({state:"hidden"});
    await page.locator("#climateV4").waitFor();
    assert.deepEqual(errors,[]);
    console.log("CLIMATE_DETAIL_ACCEPTANCE",JSON.stringify(checked));
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
