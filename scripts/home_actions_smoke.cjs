const assert = require("node:assert/strict");

async function assertApprovedHomeActions(page) {
  const quick = page.locator("#homeDashboard .dash-quick-button:visible");
  assert.deepEqual(await quick.evaluateAll(items => items.map(button => button.dataset.dashboardRoute)),
    ["calculator", "water-lab", "soil", "tissue", "field-log", "climate"]);
  for (const button of await quick.all()) assert.equal(await button.isEnabled(), true);
  await quick.filter({ hasText: "Log Water" }).click();
  await page.locator("#dashboardFieldLog[open] #dashboardIrrigationForm").waitFor();
  await page.locator('#dashboardFieldLog form[method="dialog"] button').click();
  await page.locator("#dashboardFieldLog").waitFor({ state: "hidden" });
  await page.waitForFunction(() => !globalThis.history.state?.agrinestWorkspace?.dialog);
  await quick.filter({ hasText: "Add Reading" }).click();
  await page.locator("#climateDialog[open]").waitFor();
  await page.locator('#climateDialog form[method="dialog"] button').click();
  await page.locator("#climateDialog").waitFor({ state: "hidden" });
  await page.waitForFunction(() => !globalThis.history.state?.agrinestWorkspace?.dialog);
  const modulesTab = page.locator('#mobileAppNavigation [data-dashboard-route="modules"]');
  await modulesTab.click();
  const modules = page.locator("#mobileModules");
  const cards = modules.locator(".dash-module-card:visible");
  assert.deepEqual(await cards.evaluateAll(items => items.map(button => button.dataset.dashboardRoute)),
    ["map", "soil", "water-lab", "tissue", "climate", "solver", "stocks", "settings"]);
  assert.equal(await modules.locator(".dash-module-card > svg.module-art").count(), 8);
  assert.equal(await modules.locator(".dash-module-card img").count(), 0);
  for (const card of await cards.all()) assert.equal(await card.isEnabled(), true);
  const actions = modules.locator(".mobile-module-quick button");
  assert.deepEqual(await actions.evaluateAll(items => items.map(button => button.dataset.dashboardRoute)),
    ["laboratory", "compare", "calculator"]);
  await actions.filter({ hasText: "New Sample" }).click();
  await page.locator("#dashboardMenu[open] [data-dashboard-menu='laboratory']:visible").waitFor();
  await page.locator("#dashboardMenu form[method='dialog'] button").click();
  await page.locator("#dashboardMenu").waitFor({ state: "hidden" });
  await page.waitForFunction(() => !globalThis.history.state?.agrinestWorkspace?.dialog);
  const navigationTimes = {};
  async function openModule(route, destination) {
    const started = Date.now();
    await modules.locator(`.dash-module-card[data-dashboard-route="${route}"]`).click();
    await page.locator(destination).waitFor();
    navigationTimes[route] = Date.now() - started;
  }
  for (const [route, destination] of [
    ["map", "#mobileAtlas"],
    ["soil", "#soilTestDialog"],
    ["water-lab", "#waterLabOverview"],
    ["tissue", "#plantTissueDialog"],
    ["stocks", "#stockSolutionPanel"],
    ["settings", "#mobileSettings #languageSelect"],
  ]) {
    await openModule(route, destination);
    await modulesTab.click();
    await modules.waitFor();
  }
  await openModule("climate", "#climateV4");
  const climate = page.locator("#climateV4");
  await climate.waitFor();
  assert.equal(await climate.locator(".cl-tabs button").count(), 4);
  assert.equal(await page.locator(".app-rail").isVisible(), false);
  assert.equal(await page.locator("#nutritionOverview").isVisible(), false);
  assert.equal(await page.locator("#solverMode").isVisible(), false);
  assert.equal(await climate.locator("#clGaugePointer").getAttribute("visibility"), "hidden");
  assert.equal(await climate.locator("#clTrendData circle").count(), 0);
  for (const [action, control] of [["readings","#climateFields"],["planning","#climateLightPlanner"],["history","#climateHistory"],["reference","#climateV4References"],["engineering","#climateEngineeringPlanner"],["targets","#climatePresetPicker"],["sensors","#climateSensorsPlanner"],["online","#climateCloudPlanner"],["report","#climateResult"]]) {
    await climate.locator('[data-cl-action="' + action + '"]').first().click();
    const climateDialog = page.locator("#climateDialog");
    await climateDialog.locator(control).waitFor();
    if (action === "online") {
      const scrollBefore = await page.locator(".app-shell").evaluate(node => node.scrollTop);
      await climateDialog.locator('#climateDetailLinks [data-cl-group="planning"]').click();
      await climateDialog.locator('#climateDetailLinks [data-cl-detail="ventilation"]').click();
      await climateDialog.locator("#climateVentPlanner[open]").waitFor();
      await page.waitForFunction(() => document.activeElement?.id === "climateVentPlanner");
      assert.equal(await page.locator("#climateCloudPlanner").isVisible(), false);
      assert.equal(await page.locator(".app-shell").evaluate(node => node.scrollTop), scrollBefore);
    }
    if (action === "report") {
      assert.ok(await climateDialog.locator("#climateEmptyReport").isVisible());
      assert.equal(await climateDialog.locator("#climatePrint").isEnabled(), false);
      assert.equal(await climateDialog.locator("#climateExport").isEnabled(), false);
    }
    await climateDialog.locator('form[method="dialog"] button').click();
    await climateDialog.waitFor({state:"hidden"});
    await page.waitForFunction(() => !globalThis.history.state?.agrinestWorkspace?.dialog);
  }
  await climate.locator('.cl-dock [data-cl-action="targets"]').click();
  const preset = page.locator("#climatePresetCrop");
  await preset.locator('option[value="pepper"]').waitFor({state:"attached"});
  await preset.selectOption("pepper");
  await page.locator("#climatePresetPeriod").selectOption("day");
  assert.equal(await page.locator("#climateExpertCrop").inputValue(),"pepper");
  assert.match(await page.locator("#climatePresetRange").innerText(), /22–30/);
  await page.locator('#climateDialog form[method="dialog"] button').click();
  await page.locator("#climateDialog").waitFor({state:"hidden"});
  await page.waitForFunction(() => !globalThis.history.state?.agrinestWorkspace?.dialog);
  assert.match(await climate.locator('[data-cl-value="target"]').innerText(), /22–30/);
  await modulesTab.click();
  await openModule("solver", "#nutritionOverview");
  assert.equal(Object.keys(navigationTimes).length, 8);
  console.log("MODULE_NAVIGATION_CLICK_TO_VISIBLE_MS", JSON.stringify(navigationTimes));
  const nutrition = page.locator("#nutritionOverview");
  await nutrition.waitFor();
  assert.equal(await nutrition.locator(".nutrition-target").count(), 12);
  assert.equal(await nutrition.locator('[data-nutrition-action="cultivation"], [data-nutrition-action="substrates"], [data-nutrition-action="crop"], [data-nutrition-action="stage"]').count(), 4);
  assert.equal(await page.locator("#mobileAppNavigation [data-dashboard-route='modules']").getAttribute("aria-current"), "page");
  const detail = page.locator("#nutritionDetailPanel");
  for (const [action, control] of [["water","#waterValuesTable"],["ro","#osmosisPercent"],["formula",".nutrition-formula-list button:first-child"],["fertilizer","#solverAllowedFertilizers"],["targets","#solverTargetsTable"],["volume","#configLiters"],["method","[data-choice-value]"],["report","#nutritionDetailBody"]]) {
    await nutrition.locator('[data-nutrition-action="' + action + '"]').first().click();
    await detail.locator(control).first().waitFor();
    await page.goBack();
    await detail.waitFor({ state: "hidden" });
    await page.waitForFunction(() => !globalThis.history.state?.agrinestWorkspace?.dialog);
  }
  await nutrition.locator('[data-nutrition-action="checks"]').click();
  assert.equal(await detail.isVisible(), false);
  await modulesTab.click();
  await modules.locator(".mobile-module-quick [data-dashboard-route='compare']").click();
}

module.exports = { assertApprovedHomeActions };
