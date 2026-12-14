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
      const compact = ["cultivation", "formula", "fertilizer"].includes(key);
      assert.equal(await detail.locator("#nutritionReturn").isVisible(), compact && key !== "cultivation");
      assert.equal(await page.locator("#nutritionWorkbench").isVisible(), compact);
      if (compact) {
        assert.equal(await detail.getAttribute("aria-modal"), "true");
        assert.equal(await page.locator(".nutrition-popup-backdrop").isVisible(), true);
      }
      assert.equal(await page.locator("#nutritionShade").count(), 0);
      assert.equal(await page.locator("dialog[open]").count(), 0);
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
    assert.equal(await detail.locator("#waterValuesTable tbody").evaluate(el => globalThis.getComputedStyle(el).display), "table-row-group");
    const potassiumRow = potassium.locator("xpath=ancestor::tr");
    assert.equal(await potassiumRow.locator(".water-field-symbol").textContent(), "K");
    await potassiumRow.locator(".water-entry-step").last().click();
    assert.equal(await potassium.inputValue(), "0.01");
    await potassiumRow.locator(".water-entry-step").first().click();
    assert.equal(await potassium.inputValue(), "0");
    await nitrate.locator("xpath=ancestor::tr").locator(".water-entry-step").last().click();
    assert.equal(await nitrate.inputValue(), "Trace");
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
    const cultivationCard = page.locator('#nutritionSections [data-nutrition-action="cultivation"] small');
    const waterLabel = await page.locator("#cropFilter-cultivation option:checked").textContent();
    assert.equal(await cultivationCard.textContent(), waterLabel);
    await open("cultivation");
    assert.equal(await detail.locator('[data-choice-value="water"]').getAttribute("aria-pressed"), "true");
    await page.keyboard.press("Escape");
    await closed();
    assert.equal(await page.locator("#cropFilter-cultivation").inputValue(), "water");
    await open("cultivation");
    const unset = detail.locator('[data-choice-value=""]');
    const unsetLabel = await unset.textContent();
    await unset.click();
    await closed();
    assert.equal(await page.locator("#cropFilter-cultivation").inputValue(), "");
    assert.equal(await cultivationCard.textContent(), unsetLabel);
    await open("cultivation");
    assert.equal(await detail.locator('[data-choice-value=""]').getAttribute("aria-pressed"), "true");
    await detail.locator('[data-choice-value="water"]').click();
    await closed();
    await open("formula");
    await detail.locator('[data-formula-id="AGR001_CORNELL_CEA2013_LETTUCE_DWC_01.yml"]').click();
    await closed();
    assert.equal(await page.locator("#profileSelect").inputValue(), "AGR001_CORNELL_CEA2013_LETTUCE_DWC_01.yml");
    await open("formula");
    assert.equal(await detail.locator('[data-formula-id="AGR001_CORNELL_CEA2013_LETTUCE_DWC_01.yml"]').getAttribute("aria-pressed"), "true");
    await detail.locator("#nutritionReturn").click();
    await closed();
    assert.ok((await page.locator('#solverTargetsTable input[data-target-key="K"]').inputValue()).length > 0);
    await open("fertilizer");
    assert.equal(await detail.locator("#solverAllowedFertilizers input[type=checkbox]").count(), 0);
    const first = detail.locator("#solverAllowedFertilizers [role=option]").first();
    const name = await first.getAttribute("data-fertilizer-name");
    const checked = (await first.getAttribute("aria-selected")) === "true";
    await first.click();
    await closed();
    await open("fertilizer");
    const rows = await detail.locator("#solverAllowedFertilizers [role=option]").evaluateAll(inputs => inputs.map(input => ({ name:input.dataset.fertilizerName, checked:input.getAttribute("aria-selected") === "true", selectedClass:input.classList.contains("is-selected") })));
    assert.equal(rows.find(row => row.name === name)?.checked, !checked);
    assert.equal(rows.find(row => row.name === name)?.selectedClass, !checked);
    const labels = await detail.locator(".nutrition-fertilizer-name").allTextContents();
    assert.ok(labels.length > 0 && labels.every(label => !label.includes(" — ") && !label.includes("[fert-")));
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
}

module.exports = { assertNutritionDirect };
