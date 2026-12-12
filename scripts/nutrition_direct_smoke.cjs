const assert = require("node:assert/strict");

async function assertNutritionDirect(browser, baseUrl) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(String(error)));
  try {
    await page.goto(baseUrl);
    await page.locator('#apiStatus[data-state="ready"]').waitFor({state:"attached"});
    await page.locator("#mobileAppNavigation [data-dashboard-route='modules']").click();
    await page.locator("#mobileModules [data-dashboard-route='solver']").click();
    const detail = page.locator("#nutritionDetailPanel");
    const open = async key => {
      await page.locator(`#nutritionSections [data-nutrition-action="${key}"]`).first().click();
      await detail.waitFor({ state: "visible" });
      assert.equal(await detail.getAttribute("data-navigation-key"), key);
      assert.equal(await detail.locator("#nutritionStepMenu, #nutritionJourney").count(), 0);
      assert.equal(await detail.locator("#nutritionReturn").isVisible(), false);
    };
    const closed = () => detail.waitFor({ state: "hidden" });
    await open("water");
    const potassium = detail.locator('[data-water-key="K"]');
    await potassium.fill("0");
    await potassium.press("Tab");
    assert.equal(await potassium.inputValue(), "0");
    const nitrate = detail.locator('[data-water-key="NO3"]');
    await nitrate.fill("Trace");
    await nitrate.press("Tab");
    assert.equal(await nitrate.inputValue(), "Trace");
    const grid = await detail.locator("#waterValuesTable tbody").evaluate(el => globalThis.getComputedStyle(el).gridTemplateColumns.trim().split(/\s+/).length);
    assert.equal(grid, 2);
    await detail.locator("#nutritionDetailBody > button").last().click();
    await closed();
    await open("water");
    assert.equal(await potassium.inputValue(), "0");
    assert.equal(await nitrate.inputValue(), "Trace");
    await page.goBack();
    await closed();
    await open("cultivation");
    await detail.locator('[data-choice-value="water"]').click();
    await closed();
    assert.equal(await page.locator("#cropFilter-cultivation").inputValue(), "water");
    await open("formula");
    await detail.locator('[data-formula-id="AGR001_CORNELL_CEA2013_LETTUCE_DWC_01.yml"]').click();
    await closed();
    assert.equal(await page.locator("#profileSelect").inputValue(), "AGR001_CORNELL_CEA2013_LETTUCE_DWC_01.yml");
    assert.ok((await page.locator('#solverTargetsTable input[data-target-key="K"]').inputValue()).length > 0);
    await open("fertilizer");
    const first = detail.locator("#solverAllowedFertilizers input[type=checkbox]").first();
    const name = await first.inputValue();
    const checked = await first.isChecked();
    await first.setChecked(!checked);
    await detail.locator("#nutritionDetailBody > button").last().click();
    await closed();
    await open("fertilizer");
    const rows = await detail.locator("#solverAllowedFertilizers input[type=checkbox]").evaluateAll(inputs => inputs.map(input => ({ name:input.value, checked:input.checked })));
    assert.equal(rows.find(row => row.name === name)?.checked, !checked);
    const labels = await detail.locator(".nutrition-fertilizer-name").allTextContents();
    assert.ok(labels.length > 0 && labels.every(label => !label.includes(" — ") && !label.includes("[fert-")));
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
}

module.exports = { assertNutritionDirect };
