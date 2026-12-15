const assert = require("node:assert/strict");
const fs = require("node:fs");
const { chromium } = require("playwright");
const { verifyTissue } = require("./science_workspace_smoke.cjs");
const candidates = process.platform === "win32"
  ? ["C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe", "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe"]
  : ["/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"];
const executablePath = process.env.HORTICALC_BROWSER_PATH || candidates.find(candidate => fs.existsSync(candidate));
const baseUrl = process.env.HORTICALC_TEST_URL || "http://127.0.0.1:8765";

async function openFromHome(page, width) {
  if (width > 760) {
    await page.locator('#homeDashboard .home-v7-rail [data-dashboard-route="tissue"]').click();
  } else {
    await page.locator('#mobileAppNavigation [data-dashboard-route="modules"]').click();
    await page.locator('#mobileModules [data-dashboard-route="tissue"]').click();
  }
  await page.locator("#plantTissueDialog").waitFor();
  await page.locator("#tissueCalculate:not([disabled])").waitFor({ state: "attached" });
}

(async () => {
  const browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
    const errors = [];
    page.on("pageerror", error => errors.push(String(error)));
    page.on("console", message => { if (message.type() === "error") errors.push(message.text() + " @ " + message.location().url); });
    page.on("response", response => { if (response.status() === 404) errors.push("HTTP 404: " + response.url()); });
    await page.goto(baseUrl, { waitUntil: "networkidle" });
    await page.locator('#apiStatus[data-state="ready"]').waitFor({ state: "attached" });
    await page.locator('#homeDashboard .home-v7-rail [data-dashboard-route="solver"]').click();
    await verifyTissue(page);
    await page.locator("#tissueHomeRoute").click();
    await page.setViewportSize({ width: 390, height: 844 });
    await openFromHome(page, 390);
    const palette=await page.locator("#plantTissueDialog").evaluate(node=>{
      const read=el=>globalThis.getComputedStyle(el);
      const probe=document.createElement("span");
      probe.style.color="var(--ag-background)";
      node.append(probe);
      const expected=read(probe).color;
      probe.remove();
      const tabs=[...node.querySelectorAll(".tm-tabs button")].map(el=>el.getBoundingClientRect().left);
      return {expected,background:read(node).backgroundColor,direction:read(node).direction,tabs,
        header:read(document.querySelector("#mobileSharedHeader")).backgroundColor,
        nav:read(document.querySelector("#mobileAppNavigation")).backgroundColor};
    });
    assert.equal(palette.background,palette.expected);
    assert.equal(palette.direction,"ltr");
    assert.deepEqual(palette.tabs,[...palette.tabs].sort((a,b)=>a-b));
    assert.equal(palette.header,palette.expected);
    assert.equal(palette.nav,palette.expected);
    const tab = key => page.locator('#plantTissueDialog [data-tm-tab="'+key+'"]');
    const action = key => page.locator('#plantTissueDialog .tm-dashboard [data-tm-action="'+key+'"]');
    assert.equal(await page.locator(".tm-bank-links").count(),0);
    assert.equal(await page.locator("#plantTissueDialog").evaluate(el=>el.ownerDocument.defaultView.getComputedStyle(el).maxBlockSize),"none");
    await page.locator(".app-shell[data-workspace]").evaluate(el=>{el.scrollTop=el.scrollHeight;});
    const bottom=await page.locator(".tm-actions").boundingBox();
    const navBounds=await page.locator("#mobileAppNavigation").boundingBox();
    assert.ok(bottom && navBounds && bottom.y+bottom.height<=navBounds.y+1,"dashboard actions must scroll above the navigation");
    await tab("history").click();
    assert.equal(await page.locator("#tissueHistorySearch").isVisible(), true);
    await tab("analysis").click();
    await tab("overview").click();
    await action("history").click();
    assert.equal(await page.locator("#tissueSavedDiagnosis").isVisible(), true);
    await tab("overview").click();
    await action("new").click();
    assert.equal(await page.locator("#tissueMode").inputValue(), "diagnosis");
    await page.locator('#plantTissueDialog .tm-field-bank[data-tm-action="diagnosticBank"]').click();
    const bank = page.locator("#tissueBankPage");
    await bank.waitFor();
    assert.equal(await bank.locator(".tm-bank-list button").count(), 55);
    assert.equal(await page.locator("#tissueBankPicker").count(),0);
    await page.goBack();
    await bank.waitFor({state:"hidden"});
    await tab("analysis").click();
    await page.locator("#tissueMode").selectOption("tissue");
    await page.locator('#plantTissueDialog .tm-field-bank[data-tm-action="profileBank"]').click();
    assert.equal(await bank.locator(".tm-bank-list button").count(), 11);
    await page.goBack();
    await bank.waitFor({state:"hidden"});
    await page.locator('#plantTissueDialog .tm-field-bank[data-tm-action="wueBank"]').click();
    assert.equal(await bank.locator(".tm-bank-list button").count(), 3);
    await page.goBack();
    await bank.waitFor({state:"hidden"});
    await tab("analysis").click();
    await page.locator("#tissueMode").selectOption("diagnosis");
    await page.locator('#plantTissueDialog .tm-field-bank[data-tm-action="diagnosticBank"]').click();
    await bank.locator('input[type="search"]').fill("pepper_veg");
    assert.equal(await bank.locator(".tm-bank-list button").count(), 1);
    await bank.locator(".tm-bank-list button").click();
    await bank.waitFor({state:"hidden"});
    assert.equal(await page.locator("#tissueDiagnosisReference").inputValue(), "pepper_veg");
    await page.locator('#tissueReferenceBands > summary').click();
    await page.locator('#tissueReferenceTable').waitFor({state:'visible'});
    assert.match(await page.locator('#tissueReferenceTable tr[data-element="N"]').innerText(), /3\.5–5/);
    await page.locator("#tissueLabSampleId").fill("LAB-ACCEPT-01");
    await page.locator("#tissueDiagnosisName").fill("Mobile sample");
    assert.match(await page.locator("#tissueSampleDetails").innerText(), /LAB-ACCEPT-01/);
    await page.locator('[data-tissue-element="N"]').click();
    assert.equal(await page.locator('[data-tissue-element="N"]').evaluate(el => el === document.activeElement), true);
    assert.equal(await page.locator("#tissueTable tbody").evaluate(el=>el.ownerDocument.defaultView.getComputedStyle(el).gridTemplateColumns.split(" ").length),2);
    await page.locator("#tissueSampleMatch").check();
    for (const [key, value] of [["N", "2"], ["P", "0.3"], ["K", "4"]]) await page.locator('[data-tissue-element="' + key + '"]').fill(value);
    await page.locator("#tissueCalculate").click();
    await page.locator("#tissueDiagnosisSave:not([disabled])").waitFor();
    await page.locator("#tissueDiagnosisSave").click();
    await tab("overview").click();
    assert.equal(await page.locator("#tmBars rect[data-element]").count(), 3);
    await action("report").click();
    assert.match(await page.locator("#tissueDiagnosisReport").innerText(), /LAB-ACCEPT-01/);
    await tab("history").click();
    await page.locator("#tissueHistorySearch").fill("LAB-ACCEPT-01");
    assert.equal(await page.locator("#tissueHistoryTable tbody tr").count(), 1);
    await page.locator("#tissueDiagnosisLoad").click();
    await page.locator("#tissueDiagnosisSave:not([disabled])").waitFor({state:"attached"});
    assert.equal(await page.locator("#tissueLabSampleId").inputValue(), "LAB-ACCEPT-01");
    await tab("diagnosis").click();
    assert.match(await page.locator("#tissueDiagnosticSummary").innerText(), /N.*2/);
    assert.equal(await page.locator("#tissueDiagnosticSummary > div").count(), 2);
    assert.equal(await page.locator('[data-tissue-chart="radar"] svg polygon[data-series="sample"]').count(), 1);
    assert.equal(await page.locator('[data-tissue-chart="bars"] rect[data-element]').count(), 3);
    await page.locator("#tissueNutritionEnabled").check();
    await page.locator('#mobileAppNavigation [data-dashboard-route="modules"]').click();
    await page.locator('#mobileModules [data-dashboard-route="solver"]').click();
    await page.locator('#mobileSharedHeader [data-dashboard-route="settings"]').click();
    const settings = page.locator("#settingsOverview");
    await settings.waitFor({state:"visible"});
    await settings.locator('[data-tab="General"]').click();
    await settings.locator('[data-open="nutritionExpert"]').click();
    const specialist = page.locator('#nutritionDetailPanel[data-navigation-key="advanced"]');
    await specialist.waitFor({state:"visible"});
    await specialist.locator("#solverTissueContext").waitFor({state:"visible"});
    assert.match(await page.locator("#solverTissueContextRows").innerText(), /pepper_veg/);
    await page.keyboard.press("Escape");
    await page.locator('#mobileAppNavigation [data-dashboard-route="modules"]').click();
    await page.locator('#mobileModules [data-dashboard-route="tissue"]').click();
    await tab("diagnosis").click();
    await page.locator("#tissueNutritionEnabled").uncheck();
    await tab("analysis").click();
    await page.locator("#tissueReset").click();
    await tab("overview").click();
    assert.equal(await action("report").isDisabled(), true);
    assert.equal(await page.locator("#tmBars rect[data-element]").count(), 0);
    assert.equal(await page.locator("#tissueDiagnosticSummary > div").count(), 0);
    assert.equal(await page.locator('[data-tissue-chart]').count(), 0);
    assert.deepEqual(errors, []);
    await page.close();
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
