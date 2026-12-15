const assert = require("node:assert/strict");

// Runs in the existing authenticated real-browser test, using the real API and local history.
async function assertWaterLabWorkspace(page) {
  const lab = page.locator("#waterLab");
  const tab = name => lab.locator(`[data-water-tab="${name}"]`);
  await lab.locator("#waterLabOverview").waitFor();
  const palette = await lab.evaluate(node => {
    const read=el=>globalThis.getComputedStyle(el);
    const probe=document.createElement("span");
    probe.style.color="var(--ag-background)";
    node.append(probe);
    const expected=read(probe).color;
    probe.remove();
    const tabs=[...node.querySelectorAll("[data-water-tab]")].map(el=>el.getBoundingClientRect().left);
    return {expected,background:read(node).backgroundColor,direction:read(node).direction,tabs,
      mobile:document.documentElement.dataset.uiLayout==="mobile",
      header:read(document.querySelector("#mobileSharedHeader")).backgroundColor,
      nav:read(document.querySelector("#mobileAppNavigation")).backgroundColor};
  });
  assert.equal(palette.background,palette.expected);
  assert.equal(palette.direction,"ltr");
  assert.deepEqual(palette.tabs,[...palette.tabs].sort((a,b)=>a-b));
  if(palette.mobile){assert.equal(palette.header,palette.expected);assert.equal(palette.nav,palette.expected);}
  const ions = lab.locator("#waterLabSummary .wl-ion");
  assert.deepEqual(await ions.locator("span").allTextContents(),
    ["Ca²⁺", "Mg²⁺", "Na⁺", "K⁺", "HCO₃⁻", "Cl⁻", "SO₄²⁻", "NO₃⁻", "CO₃²⁻"]);
  const overview = lab.locator("#waterLabOverview");
  assert.equal(await overview.locator("img, svg image").count(), 0);
  assert.equal(await overview.locator(".wl-stiff-empty").isVisible(), true);
  if (page.viewportSize().width <= 899) {
    const ionRows = await ions.evaluateAll(tiles =>
      Array.from(new Set(tiles.map(tile => tile.offsetTop))).map(top => tiles.filter(tile => tile.offsetTop === top).length));
    assert.deepEqual(ionRows, [3, 3, 3]);
    assert.equal(await lab.locator(".wl-hero-art").isVisible(), true);
    assert.equal(await lab.locator("#waterLabHomeRoute").isVisible(), false);
    assert.equal(await lab.locator("#waterLabSettingsOpen").getAttribute("aria-label"), "Laboratory settings");
  }
  const carbonate = ions.filter({ hasText: "CO₃²⁻" }).locator("strong");
  assert.equal(await carbonate.textContent(), "—");
  assert.equal(await lab.locator(".wl-reading-dial").count(), 4);
  assert.equal(await lab.locator(".wl-reading-dial circle").count(), 0);
  assert.equal(await lab.locator("#waterLabSummary .wl-stiff polygon").count(), 0);
  await lab.locator("#waterLabNew").click();
  await lab.locator("#waterLabInterpret:not([disabled])").waitFor();
  assert.equal(await lab.locator(".wl-command-bar").count(),0);
  assert.equal(await lab.locator(".wl-form-actions").evaluate(el=>el.ownerDocument.defaultView.getComputedStyle(el).position),"static");
  assert.equal(await lab.locator("#waterLabMeasurements input:visible").count(),10);
  const fields = await lab.locator("#waterLabMeasurements input").count();
  assert.equal(await lab.locator('label[for="waterLabMeasure-Ca"]').innerText(),"Ca");
  assert.equal(await lab.locator('label[for="waterLabMeasure-NO3_N"]').innerText(),"NO₃–N");
  assert.ok(fields >= 48);
  assert.equal(await lab.locator('[data-water-group] button').count(),0);
  await lab.locator('[data-water-measurement-group="cation"]').click();
  assert.equal(await lab.locator("#waterLabMeasure-Ca").isVisible(), true);
  assert.equal(await lab.locator("#waterLabMeasure-pH").isVisible(), false);
  await lab.locator('[data-water-measurement-group="all"]').click();
  assert.equal(await lab.locator("#waterLabMeasure-pH").isVisible(), true);
  await lab.locator("#waterLabUnit-Ca").selectOption("meq/L");
  await lab.locator("#waterLabMeasure-Ca").fill("4");
  await lab.locator("#waterLabUnit-Ca").selectOption("mg/L");
  await lab.locator("#waterLabName").fill("Water UI acceptance A");
  await lab.locator("#waterLabSource").fill("Acceptance well");
  await lab.locator("#waterLabDate").fill("2026-03-01");
  for (const [k,v] of Object.entries({Ca:80.156,Mg:24.305,Na:68.9693,K:39.0983,HCO3:244.0672,CO3:0,Cl:141.8,SO4:96.0626,ECw:1.32,pH:7.5})) {
    await lab.locator(`#waterLabMeasure-${k}`).fill(String(v));
  }
  await lab.locator("#waterLabInterpret").click();
  await lab.locator("#waterLabSave:not([disabled])").waitFor();
  await lab.locator("#waterLabSave").click();
  await tab("overview").click();
  assert.equal(await carbonate.textContent(), "0.00");
  assert.equal(await lab.locator("#waterLabCurrentSample").textContent(), "Water UI acceptance A");
  assert.match(await lab.locator("#waterLabSummary").innerText(),/C3–S1/);
  assert.equal(await lab.locator("#waterLabSummary .wl-stiff polygon").count(),1);
  assert.equal(await overview.locator(".wl-stiff-empty").count(), 0);
  assert.equal(await lab.locator(".wl-reading-dial circle").count(), 4);
  assert.ok(await lab.locator("#waterLabOverviewEvidence table").count());
  await lab.locator("#waterLabSettingsOpen").click();
  await lab.locator("#waterLabPrecision").selectOption("3");
  await lab.locator("#waterLabSettingsSave").click();
  await lab.locator("#waterLabOverview").waitFor();
  assert.equal(await carbonate.textContent(), "0.000");
  await lab.locator("#waterLabViewReport").click();
  await lab.locator("#waterLabReportPdf:not([disabled])").waitFor();
  assert.equal(await lab.locator("#waterLabResult .soil-lab-report-table th").count(),6);
  assert.match(await lab.locator("#waterLabResult").innerText(),/meq\/L/);
  const [download] = await Promise.all([page.waitForEvent("download"),lab.locator("#waterLabReportPdf").click()]);
  assert.match(download.suggestedFilename(),/\.pdf$/);
  await tab("charts").click();
  assert.equal(await lab.locator("#waterLabCharts svg").count(),3);
  const chart = lab.locator("#waterLabCharts .water-lab-graph").first();
  const originalView = await chart.getAttribute("viewBox");
  const originalData = await chart.locator("polygon").first().getAttribute("points");
  await chart.focus();
  await page.keyboard.press("=");
  assert.notEqual(await chart.getAttribute("viewBox"),originalView);
  const zoomedView = await chart.getAttribute("viewBox");
  await page.keyboard.press("ArrowRight");
  assert.notEqual(await chart.getAttribute("viewBox"),zoomedView);
  await page.keyboard.press("0");
  assert.equal(await chart.getAttribute("viewBox"),originalView);
  await chart.scrollIntoViewIfNeeded();
  const touch = await page.context().newCDPSession(page);
  try {
    await touch.send("Emulation.setTouchEmulationEnabled",{enabled:true,maxTouchPoints:2});
    const box = await chart.boundingBox();
    const x=box.x+box.width/2,y=box.y+box.height/2;
    await touch.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x:x-15,y,id:1},{x:x+15,y,id:2}]});
    await touch.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x:x-35,y,id:1},{x:x+35,y,id:2}]});
    await touch.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
    assert.ok(Number((await chart.getAttribute("viewBox")).split(" ")[2]) < 360,"Touch pinch did not enlarge scientific chart");
  } finally {
    await touch.send("Emulation.setTouchEmulationEnabled",{enabled:false});
    await touch.detach();
  }
  await chart.focus();
  await page.keyboard.press("0");
  assert.equal(await chart.getAttribute("viewBox"),originalView);
  assert.equal(await chart.locator("polygon").first().getAttribute("points"),originalData);
  await tab("ions").click();
  const ionTables = lab.locator("#waterLabIons table");
  assert.equal(await ionTables.count(), 2);
  for (const table of await ionTables.all()) await table.waitFor();
  await tab("overview").click();
  await lab.locator("#waterLabNew").click();
  await lab.locator("#waterLabName").fill("Water UI acceptance B");
  await lab.locator("#waterLabSource").fill("Acceptance well");
  await lab.locator("#waterLabDate").fill("2026-03-02");
  await lab.locator("#waterLabMeasure-ECw").fill("2.2");
  await lab.locator("#waterLabInterpret").click();
  await lab.locator("#waterLabSave:not([disabled])").waitFor();
  await lab.locator("#waterLabSave").click();
  await tab("overview").click();
  await lab.locator("#waterLabCompareOpen").click();
  await lab.locator("#waterLabFirstSample").selectOption({label:"Water UI acceptance A"});
  await lab.locator("#waterLabCompareSample").selectOption({label:"Water UI acceptance B"});
  await lab.locator("#waterLabCompare").click();
  await lab.locator("#waterLabComparison table").first().waitFor();
  assert.match(await lab.locator("#waterLabComparison").innerText(),/0\.88/);
  await tab("history").click();
  await lab.locator("#waterLabTrendSource").selectOption("acceptance well");
  assert.equal(await lab.locator("#waterLabHistoryTrend svg circle").count(),2);
  assert.equal(await lab.locator("#waterLabHistoryTrend svg polyline").count(),1);
  await lab.locator("#waterLabHistorySearch").fill("acceptance B");
  assert.equal(await lab.locator("#waterLabHistoryList button").count(),1);
  await lab.locator("#waterLabHistorySearch").clear();
  await lab.locator("#waterLabSamples").selectOption({label:"Water UI acceptance A"});
  await lab.locator("#waterLabLoad").click();
  await lab.locator("#waterLabSave:not([disabled])").waitFor();
  for (const width of [320,390,430]) {
    await page.setViewportSize({width,height:844});
    const layout = await lab.locator("#waterLabMeasurements").evaluate(el=>({width:el.clientWidth,scroll:el.scrollWidth}));
    assert.ok(layout.scroll<=layout.width+1,`water input overflow at ${width}`);
  }
  await page.setViewportSize({width:320,height:568});
  await tab("history").click();
  for (const name of ["Water UI acceptance A","Water UI acceptance B"]) {
    await lab.locator("#waterLabSamples").selectOption({label:name});
    await lab.locator("#waterLabDelete").click();
  }
  await tab("analysis").click();
  await lab.locator("#waterLabReset").click();
}
module.exports={assertWaterLabWorkspace};
