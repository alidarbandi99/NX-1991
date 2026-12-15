const assert = require("node:assert/strict");

async function assertStemOverlay(page, selector) {
  const appearance = await page.locator(selector).evaluate(node => {
    const read = el => globalThis.getComputedStyle(el);
    const probe = document.createElement("span");
    probe.style.color = "var(--ag-stem-panel)";
    node.append(probe);
    const expected = read(probe).color;
    probe.remove();
    return {expected, background:read(node).backgroundColor, image:read(node).backgroundImage,
      scheme:read(node).colorScheme, border:read(node).borderTopColor};
  });
  assert.equal(appearance.scheme, "dark");
  assert.notEqual(appearance.image, "none", JSON.stringify(appearance));
  assert.ok(appearance.image.includes(appearance.expected) || appearance.background === appearance.expected, JSON.stringify(appearance));
}

async function assertApprovedHomeActions(page) {
  const allHome = page.locator("#homeV3 button:visible");
  assert.equal(await allHome.count(), 24);
  for (const button of await allHome.all()) {
    assert.ok(await button.getAttribute("data-dashboard-route"));
    assert.ok(await button.isEnabled());
    const box = await button.boundingBox();
    assert.ok(box && box.width > 0 && box.height > 0);
  }
  const quick = page.locator("#homeV3 .hv3-action:visible");
  assert.deepEqual(await quick.evaluateAll(items => items.map(button => button.dataset.dashboardRoute)),
    ["solver", "water-lab", "soil", "tissue", "climate", "reports"]);
  for (const button of await quick.all()) assert.equal(await button.isEnabled(), true);
  await page.locator("#homeV3 .hv3-log-water").click();
  await page.locator("#dashboardFieldLog[open][data-navigation-key=irrigation] #dashboardIrrigationForm").waitFor();
  await assertStemOverlay(page, "#dashboardFieldLog");
  assert.equal(await page.locator("#dashboardPlantingForm").isVisible(), false);
  assert.equal(await page.locator("#dashboardIrrigationVolume").isVisible(), true);
  await page.locator('#dashboardFieldLog form[method="dialog"] button').click();
  await page.locator("#dashboardFieldLog").waitFor({ state: "hidden" });
  await page.waitForFunction(() => !globalThis.history.state?.agrinestWorkspace?.dialog);
  await quick.filter({ hasText: "Add Reading" }).click();
  const quickClimate = page.locator("#climateDetailPanel");
  await quickClimate.waitFor();
  assert.equal(await quickClimate.getAttribute("data-navigation-key"), "context");
  assert.equal(await quickClimate.locator("#climateZone").isVisible(), true);
  assert.equal(await page.locator("dialog[open]").count(), 0);
  await page.goBack();
  await quickClimate.waitFor({ state: "hidden" });
  await page.locator("#homeDashboard").waitFor();
  assert.equal(await page.locator("#workspaceBack").isVisible(), false, "Mobile layout uses system/browser Back without a duplicate header button");
  assert.equal(await page.evaluate(() => globalThis.history.state?.agrinestWorkspace?.view), "dashboard");
  await page.waitForFunction(() => !globalThis.history.state?.agrinestWorkspace?.dialog);
  await page.locator("#homeV3 .hv3-site-select").click();
  await page.locator('#dashboardMenu[open] [data-dashboard-menu="home-field"]:visible').waitFor();
  await assertStemOverlay(page, "#dashboardMenu");
  await page.locator('#dashboardMenu form[method="dialog"] button').click();
  await page.waitForFunction(() => !globalThis.history.state?.agrinestWorkspace?.dialog);
  const modulesTab = page.locator('#mobileAppNavigation [data-dashboard-route="modules"]');
  for (const [route, destination] of [["solver","#nutritionOverview"],["water-lab","#waterLabOverview"],["soil","#soilTestDialog"],["tissue","#plantTissueDialog"],["reports","#mobileReports"],["stocks","#industrialOverview"]]) {
    const action = route === "stocks" ? "solver" : route;
    await page.locator(`#homeV3 .hv3-actiongrid [data-dashboard-route="${action}"]`).click();
    if (route === "stocks") await page.locator("#nutritionWorkbench #nutritionIndustrial").click();
    await page.locator(destination).waitFor({state:"visible"});
    await page.locator('#mobileAppNavigation [data-dashboard-route="home"]').click();
    await page.locator("#homeV3").waitFor({state:"visible"});
  }
  await modulesTab.click();
  const modules = page.locator("#mobileModules");
  const cards = modules.locator(".dash-module-card:visible");
  assert.deepEqual(await cards.evaluateAll(items => items.map(button => button.dataset.dashboardRoute)),
    ["map", "soil", "water-lab", "tissue", "climate", "solver", "settings"]);
  assert.equal(await modules.locator(".dash-module-card > svg.module-art").count(), 7);
  assert.equal(await page.locator("#nutritionIndustrial > svg.module-art").count(), 1);
  assert.equal(await modules.locator(".dash-module-card img").count(), 0);
  for (const card of await cards.all()) assert.equal(await card.isEnabled(), true);
  assert.equal(await modules.locator(".mobile-module-quick").count(), 0, "No duplicate module shortcuts in approved layout");
  await modules.locator('[data-dashboard-route="water-lab"]').click();
  await page.locator("#waterLabOverview").waitFor();
  await modulesTab.click();
  await modules.waitFor();
  const navigationTimes = {};
  async function openModule(route, destination) {
    const started = Date.now();
    const entry = route === "stocks" ? "solver" : route;
    await modules.locator(`.dash-module-card[data-dashboard-route="${entry}"]`).click();
    if (route === "stocks") await page.locator("#nutritionIndustrial").click();
    await page.locator(destination).waitFor();
    navigationTimes[route] = Date.now() - started;
  }
  for (const [route, destination] of [
    ["map", "#mobileAtlas"],
    ["soil", "#soilTestDialog"],
    ["water-lab", "#waterLabOverview"],
    ["tissue", "#plantTissueDialog"],
    ["stocks", "#stockSolutionPanel"],
    ["settings", "#settingsOverview"],
  ]) {
    await openModule(route, destination);
    await modulesTab.click();
    await modules.waitFor();
  }
  await openModule("climate", "#climateV4");
  const climate = page.locator("#climateV4");
  await climate.waitFor();
  assert.equal(await climate.locator(".cv-actions button").count(), 3);
  assert.equal(await page.locator(".app-rail").isVisible(), false);
  assert.equal(await page.locator("#nutritionOverview").isVisible(), false);
  assert.equal(await page.locator("#solverMode").isVisible(), false);
  await climate.locator(".cv-chart").first().waitFor();
  assert.equal(await climate.locator(".cv-chart").count(), 4);
  let humidityBeforeEmptyReport;
  for (const [action, control] of [["readings","#climateFields"],["light","#climateLightPlanner"],["history","#climateHistory"],["reference","#climateV4References"],["engineering","#climateEngineeringPlanner"],["targets","#climatePresetPicker"],["sensors","#climateSensorsPlanner"],["online","#climateCloudPlanner"],["ventilation","#climateVentPlanner"],["report","#climateResult"]]) {
    if (["readings","reports","online"].includes(action)) await climate.locator('[data-cl-action="' + action + '"]').first().click();
    else {
      await climate.locator('[data-cl-action="readings"]').click();
      if (action === "report") {
        // First-visit settings are populated. Explicitly invalidate the reading
        // to test the genuine empty report and disabled export controls.
        const humidity = page.locator('#climateDetailPanel input[aria-label="rh_percent"]');
        humidityBeforeEmptyReport = await humidity.inputValue();
        await humidity.fill("");
      }
      await page.locator("#climateTools details").evaluate(el=>{el.open=true;});
      await page.locator('#climateTools [data-cl-action="'+action+'"]').click();
    }
    const climateDialog = page.locator("#climateDetailPanel");
    await climateDialog.locator(control).waitFor();
    assert.equal(await climateDialog.getAttribute("data-navigation-key"), action);
    assert.equal(await climate.isVisible(), false);
    assert.equal(await page.locator("dialog[open]").count(), 0);
    if (action === "ventilation") {
      await page.waitForFunction(() => document.activeElement?.id === "climateTitle");
      assert.equal(await climateDialog.locator("#climateCloudPlanner").isVisible(), false);
    }
    if (action === "report") {
      assert.ok(await climateDialog.locator("#climateEmptyReport").isVisible());
      assert.equal(await climateDialog.locator("#climatePrint").isEnabled(), false);
      assert.equal(await climateDialog.locator("#climateExport").isEnabled(), false);
    }
    await page.goBack();
    await climateDialog.waitFor({state:"hidden"});
    await climate.waitFor();
    assert.equal(await page.evaluate(() => globalThis.history.state?.agrinestWorkspace?.detail), "overview");
    await page.waitForFunction(() => !globalThis.history.state?.agrinestWorkspace?.dialog);
  }
  const climateDetail = page.locator("#climateDetailPanel");
  const climateQuick = page.locator("#climateQuickEdit");
  if (humidityBeforeEmptyReport) {
    await climate.locator('[data-cl-action="readings"]').click();
    await climateDetail.locator('input[aria-label="rh_percent"]').fill(humidityBeforeEmptyReport);
    await climateDetail.locator("#climateApplyReading").click();
    await climateDetail.waitFor({state:"hidden"});
    await climate.waitFor();
  }
  for (const [metric, value] of [["crop","pepper"],["period","day"]]) {
    await climate.locator('[data-cl-action="readings"]').click();
    await page.locator("#climateTools details").evaluate(el=>{el.open=true;});
    await page.locator('#climateTools button:has([data-cl-value="' + metric + '"])').click();
    await climateQuick.waitFor({state:"visible"});
    assert.equal(await climateQuick.getAttribute("data-navigation-key"),metric);
    assert.equal(await climateDetail.isVisible(),true);
    assert.ok(await climateQuick.evaluate(el=>el.matches(":modal")));
    await climateQuick.locator('[data-cl-bank-value="' + value + '"]').click();
    await climateQuick.waitFor({state:"hidden"});
    await page.goBack();
    await climate.waitFor();
  }
  assert.equal(await page.locator("#climateExpertCrop").inputValue(),"pepper");
  assert.equal(await page.locator("#climateExpertPeriod").inputValue(),"day");
  await climate.locator('[data-cl-action="readings"]').click();
  await page.locator("#climateTools details").evaluate(el=>{el.open=true;});
  await page.locator('#climateTools [data-cl-action="targets"]').click();
  await climateDetail.locator("#climatePresetRange").waitFor();
  assert.match(await climateDetail.locator("#climatePresetRange").innerText(), /22–30/);
  await page.goBack();
  await climateDetail.waitFor({state:"hidden"});
  await climate.waitFor();
  await climate.locator('[data-cl-action="readings"]').click();
  await page.locator("#climateTools details").evaluate(el=>{el.open=true;});
  assert.match(await page.locator('#climateTools [data-cl-value="target"]').innerText(), /22–30/);
  await page.goBack();
  await modulesTab.click();
  await openModule("solver", "#nutritionOverview");
  assert.equal(Object.keys(navigationTimes).length, 8);
  console.log("MODULE_NAVIGATION_CLICK_TO_VISIBLE_MS", JSON.stringify(navigationTimes));
  const nutrition = page.locator("#nutritionOverview");
  await nutrition.waitFor();
  assert.equal(await nutrition.locator(".nutrition-target").count(), 12);
  assert.equal(await nutrition.locator('[data-nutrition-action="cultivation"], [data-nutrition-action="substrates"], [data-nutrition-action="crop"], [data-nutrition-action="stage"]').count(), 4);
  assert.equal(await page.locator("#mobileAppNavigation [data-dashboard-route='solver']").getAttribute("aria-current"), "page");
  const detail = page.locator("#nutritionDetailPanel");
  for (const [action, control] of [["water","#waterValuesTable"],["ro","#nutritionRoDraft"],["formula",".nutrition-formula-list button:first-child"],["fertilizer","#solverAllowedFertilizers"],["targets","#solverTargetsTable"],["method","#stockDeliveryMode"],["report","#nutritionDetailBody"]]) {
    await nutrition.locator('[data-nutrition-action="' + action + '"]').first().click();
    await detail.locator(control).first().waitFor();
    if (action === "method") {
      const mode = detail.locator(control);
      assert.equal(await mode.isEnabled(), true);
      const available = await mode.locator("option").evaluateAll(options => options.filter(o => !o.hidden && !o.disabled).map(o => o.value));
      for (const value of ["direct", "ab", "multi"]) assert.ok(available.includes(value), `Missing preparation mode ${value}`);
      await mode.selectOption("direct");
      assert.equal(await detail.locator("#nutritionVolumeDraft").isVisible(),true);
    }
    await page.goBack();
    await detail.waitFor({ state: "hidden" });
    await page.waitForFunction(() => !globalThis.history.state?.agrinestWorkspace?.dialog);
  }
  await assertNutritionReportRoute(page);
}

// Comparison is intentionally reached through the real report, not the retired overview card.
// The empty state must not advertise results; the populated state must expose the real table.
async function assertNutritionReportRoute(page) {
  const overview = page.locator("#nutritionOverview");
  const panel = page.locator("#nutritionDetailPanel");
  const click = async key => {
    await overview.locator('[data-nutrition-action="' + key + '"]').first().click();
    await panel.waitFor({state:"visible"});
  };
  const close = async () => {
    await page.goBack();
    await panel.waitFor({state:"hidden"});
  };
  await click("checks");
  assert.equal(await panel.getAttribute("data-navigation-key"), "report");
  if (!(await panel.locator(".nutrition-report-content").count())) {
    assert.equal(await panel.locator("[data-report-detail]").count(), 0);
    await panel.locator("#nutritionDetailBody > button").waitFor();
    await close();
    // Use a documented formula and an actual calculation, without synthetic result state.
    await click("formula");
    await panel.locator("[data-formula-id]").first().click();
    await panel.waitFor({state:"hidden"});
    await click("fertilizer");
    if (await panel.locator("#nutritionFertilizerMode").getAttribute("aria-checked")==="false") await panel.locator("#nutritionFertilizerMode").click();
    await panel.locator("#nutritionFertilizerConfirm").click();
    await panel.waitFor({state:"hidden"});
    await click("output");
    await panel.locator("#nutritionDetailBody > button").first().click();
    await panel.waitFor({state:"hidden"});
    const response = page.waitForResponse(r => r.url().endsWith("/solve") && r.request().method() === "POST", {timeout:120000});
    await overview.locator('[data-nutrition-action="calculate"]').click();
    const solved = await response;
    assert.equal(solved.status(), 200);
    assert.ok((await solved.json()).fertilizers.length > 0);
    await panel.locator(".nutrition-report-content").waitFor();
  }
  const comparison = panel.locator('[data-report-detail="comparison"]');
  await comparison.waitFor({state:"visible"});
  await comparison.click();
  await panel.locator("[data-farmer-summary-comparison]").waitFor({state:"visible"});
  assert.equal(await panel.locator("[data-farmer-summary-comparison] thead th").count(),4);
  assert.equal(await panel.getAttribute("data-navigation-key"), "comparison");
  await page.waitForFunction(() => document.activeElement?.id === "nutritionDetailTitle");
  const technical=panel.locator(".nutrition-legacy-comparison");
  await technical.locator(":scope > summary").click();
  await technical.locator("#solverTargetsResultsTable").waitFor({state:"visible"});
  await close();
  await page.locator("#nutritionWorkbench").waitFor({state:"visible"});
}

module.exports = { assertApprovedHomeActions, assertNutritionReportRoute };
