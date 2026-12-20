const { assertThemePalette } = require("./theme_palette.cjs");
const assert = require("node:assert/strict");
const { assertAtlasGesturesAndRefresh, assertAtlasSoilLink, assertAtlasMapWithoutField } = require("./atlas_gesture_smoke.cjs");
const { assertApprovedHomeActions } = require("./home_actions_smoke.cjs");
const { chromium } = require("playwright");
const fs = require("node:fs");
const { URL } = require("node:url");
const { assertStockWorkflow, assertSolverStockHandoff } = require("./stock_smoke.cjs");
const { assertWaterLabWorkspace } = require("./water_lab_smoke.cjs");
const { assertSettingsOverview, assertSettingsLocaleRoundTrip } = require("./settings_smoke.cjs");

const {
  assertAdaptivePresentation,
  assertNoPageOverflow,
  assertFlexibleDesktopFrame,
  assertTouchNavigation,
  assertInventoryControls,
  assertUiScaleControls,
  assertNitrogenFormShares,
  assertContentAwareWorkspaceBreakpoints,
  assertSolverFrameAlignment,
} = require("./workspace_smoke.cjs");

const baseUrl = process.env.HORTICALC_TEST_URL || "http://127.0.0.1:8765";
const browserCandidates = process.platform === "win32"
  ? [
      "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
      "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    ]
  : ["/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"];
const executablePath = process.env.HORTICALC_BROWSER_PATH
  || browserCandidates.find((candidate) => fs.existsSync(candidate));

async function assertMobileHomeLayout(page) {
  await page.setViewportSize({ width: 320, height: 568 });
  const mobileHomeLayouts = await page.evaluate(async () => {
    const { getLocale, setLocale, supportedLocales } = await import("/i18n/runtime.js");
    const originalLocale = getLocale();
    try {
      const layouts = [];
      for (const locale of supportedLocales) {
        setLocale(locale, { persist: false });
        await document.fonts.ready;
        const rect = selector => document.querySelector(selector).getBoundingClientRect();
        const bottom = selector => rect(selector).bottom;
        const title = rect("#homeV3 .hv3-site-select");
        const growth = rect("#homeV3 .hv3-grow");
        const links = [...document.querySelectorAll("#mobileSharedHeader, #mobileSharedHeader .dash-icon-button, .app-shell, #mobileAppNavigation, #homeV3 .hv3-action,#homeV3 .hv3-metric,.dash-tab")];
        layouts.push({
          links: links.map((node) => {
            const { x, y, width, height } = node.getBoundingClientRect();
            return [x, y, width, height];
          }),
          alertVisible: bottom("#homeV3 .hv3-alert") <= document.querySelector(".dash-bottom").getBoundingClientRect().top + 1,
          noScroll: document.body.scrollHeight <= document.body.clientHeight + 1 && document.querySelector(".app-shell").scrollHeight <= document.querySelector(".app-shell").clientHeight + 1,
          allActionsVisible: bottom("#homeV3 .hv3-actiongrid") <= rect("#mobileAppNavigation").top + 1, safeAreaMatches: globalThis.getComputedStyle(document.body).backgroundColor === globalThis.getComputedStyle(document.querySelector("#mobileAppNavigation")).backgroundColor,
          headerFits: title.right <= growth.left && growth.bottom <= rect("#homeV3 .hv3-alert").top + 1,
        });
      }
      return layouts;
    } finally {
      setLocale(originalLocale, { persist: false });
    }
  });
  assert.equal(mobileHomeLayouts.length, 6);
  for (const layout of mobileHomeLayouts) {
    assert.equal(layout.alertVisible, true);
    assert.equal(layout.noScroll, true);
    assert.equal(layout.headerFits, true);
    assert.deepEqual([layout.allActionsVisible, layout.safeAreaMatches], [true, true]);
    assert.deepEqual(layout.links, mobileHomeLayouts[0].links);
  }
  const navigation = page.locator("#mobileAppNavigation");
  const tab = (route) => navigation.locator(`[data-dashboard-route="${route}"]`);
  const home = tab("home");
  const homePage = page.locator("#homeDashboard");
  const geometry = () => page.evaluate(() => {
    const rect = selector => {
      const { x, y, width, height } = document.querySelector(selector).getBoundingClientRect();
      return { x, y, width, height };
    };
    return { header: rect("#mobileSharedHeader"), main: rect(".app-shell"), nav: rect("#mobileAppNavigation"), viewport: globalThis.innerHeight };
  });
  for (const [top, bottom] of [[24, 18], [24, 48], [59, 34], [0, 0]]) {
    await page.evaluate(({ top, bottom }) => {
      document.documentElement.style.setProperty("--safe-area-inset-top", `${top}px`);
      document.documentElement.style.setProperty("--safe-area-inset-bottom", `${bottom}px`);
    }, { top, bottom });
    const g = await geometry();
    assert.ok(Math.abs(g.header.y - top) <= 1);
    assert.ok(Math.abs(g.nav.y + g.nav.height - g.viewport + bottom) <= 1, JSON.stringify(g));
    assert.ok(g.header.y + g.header.height <= g.main.y + 1);
    assert.ok(g.main.y + g.main.height <= g.nav.y + 1);
    const surfaces = await page.evaluate(() => [document.documentElement, document.body, document.querySelector("#mobileAppNavigation")].map(node => globalThis.getComputedStyle(node).backgroundColor));
    assert.equal(new Set(surfaces).size, 1, "Shared chrome must paint both system areas consistently");
  }
  await page.evaluate(() => {
    document.documentElement.style.removeProperty("--safe-area-inset-top");
    document.documentElement.style.removeProperty("--safe-area-inset-bottom");
  });
  async function openTab(route, selector) {
    await tab(route).click();
    await page.locator(selector).waitFor();
    assert.equal(await homePage.isVisible(), false, route + " is covered by the home page");
    assert.equal(await tab(route).getAttribute("aria-current"), "page");
  }
  const header = page.locator("#mobileSharedHeader");
  await header.locator('[data-dashboard-route="reports"]').click();
  await page.locator("#mobileReports").waitFor({state:"visible"});
  // Nutrition history belongs to the Nutrition block, not the general dashboard reports.
  assert.equal(await page.locator("#mobileReports #solverHistoryCard").count(), 0);
  await home.click();
  await openTab("modules", "#mobileModules");
  await page.locator('#mobileModules [data-route-view="nutrition"]').click();
  await page.locator("#nutritionOverview").waitFor({state:"visible"});
  await page.locator('#nutritionOverview [data-nutrition-action="history"]:not([data-target-element])').first().click();
  const historyPanel = page.locator('#nutritionDetailPanel[data-navigation-key="history"]');
  await historyPanel.waitFor({state:"visible"});
  await historyPanel.locator("#solverHistoryCard").waitFor({state:"attached"});
  await page.goBack();
  await historyPanel.waitFor({state:"hidden"});
  await home.click();
  await openTab("modules", "#mobileModules");
  assert.equal(await page.locator("#dashboardMenu").isVisible(), false);
  // Seven science/automation modules plus the Settings card that the Settings owner registers in the directory.
  assert.equal(await page.locator("#mobileModules .dash-module-card:visible").count(), 8);
  assert.equal(await page.locator("#mobileModules .dash-module-card[data-dashboard-route=settings]").count(), 1);
  assert.equal(await page.locator("#mobileModules [data-dashboard-route=stocks]").count(), 0);
  // Industrial is an independent module now; Nutrition must not host or link it.
  assert.equal(await page.locator("#nutritionWorkbench #nutritionIndustrial").count(), 0);
  assert.equal(await page.locator("#mobileModules .dash-module-card[data-route-view=industrial]").count(), 1);
  await tab("modules").focus();
  await page.keyboard.press("ArrowRight");
  await page.locator("#mobileAtlas:not(.is-hidden)").waitFor();
  assert.equal(await tab("map").getAttribute("aria-current"), "page");
  await page.keyboard.press("ArrowLeft");
  await page.locator("#mobileModules:not(.is-hidden)").waitFor();
  // Inject touch at the browser input layer, not a synthetic DOM click.
  const touch = await page.context().newCDPSession(page);
  try {
    await touch.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 2 });
    const box = await tab("modules").boundingBox();
    const x = box.x + box.width/2, y = box.y + box.height/2;
    await touch.send("Input.dispatchTouchEvent", { type:"touchStart", touchPoints:[{x,y}] });
    await touch.send("Input.dispatchTouchEvent", { type:"touchMove", touchPoints:[{x:x-30,y}] });
    await touch.send("Input.dispatchTouchEvent", { type:"touchMove", touchPoints:[{x:x-60,y}] });
    await touch.send("Input.dispatchTouchEvent", { type:"touchEnd", touchPoints:[] });
    await page.locator("#mobileAtlas:not(.is-hidden)").waitFor();
    assert.equal(await tab("map").getAttribute("aria-current"), "page");
    assert.equal(await page.locator("#mobileModules").isVisible(), false);
  } finally {
    await touch.send("Emulation.setTouchEmulationEnabled", { enabled:false });
    await touch.detach();
  }
  await openTab("map", "#mobileAtlas");
  assert.equal(await tab("map").locator("use").getAttribute("href"), "#home-satellite");
  await page.locator("#atlasRecords").selectOption("");
  assert.equal(await page.locator("#atlasEmpty").isVisible(), true);
  assert.equal(await page.locator("#atlasMapImage").isVisible(), false);
  assert.equal(await page.locator("#atlasZoomIn").isEnabled(), true);
  assert.equal(await page.locator("#landAssessmentDialog").isVisible(), false);
  await assertAtlasMapWithoutField(page);
  // Actual map zoom and recenter are exercised with a test-only saved raster by assertAtlasGesturesAndRefresh below.
  await page.locator("#mobileAtlas [data-atlas-target='add']").click();
  await page.locator("#landAssessmentDialog[open]").waitFor();
  await page.locator("#landName").fill("Atlas regression field");
  await page.locator("#landWest").fill("57.1");
  await page.locator("#landSouth").fill("27.1");
  await page.locator("#landEast").fill("57.11");
  await page.locator("#landNorth").fill("27.11");
  await page.locator('#landAssessmentDialog [data-land-page="archive"]').click();
  assert.equal(await page.locator("#landName").isVisible(), false);
  await page.locator("#landSaveField").click();
  await page.locator("#landRecords option").filter({ hasText: "Atlas regression field" }).waitFor({ state: "attached" });
  await page.locator('#landAssessmentDialog form[method="dialog"] button').click();
  await page.locator("#atlasRecords option").filter({ hasText: "Atlas regression field" }).waitFor({ state: "attached" });
  assert.equal(await page.locator("#mobileAtlas").isVisible(), true);
  await assertAtlasSoilLink(page);
  await home.click();
  await assertAtlasGesturesAndRefresh(page);

  await header.locator('[data-dashboard-route="settings"]').click();
  await page.locator("#settingsOverview").waitFor();
  await assertSettingsOverview(page);
  await assertSettingsLocaleRoundTrip(page);
  await home.click();
  await homePage.waitFor();
  assert.equal(await page.locator("#mobileSettings").isVisible(), false);
  assert.equal(await page.locator(".app-rail #languageSelect").count(), 1);

  await openTab("solver", "#nutritionOverview");
  await home.click();
  await openTab("climate", "#climateV4");
  await home.click();
  await openTab("modules", "#mobileModules");
  await page.locator("#mobileModules .dash-module-card[data-dashboard-route='water-lab']").click();
  await assertWaterLabWorkspace(page);
  assert.equal(await homePage.isVisible(), false);
  await home.click();
  await assertApprovedHomeActions(page);
  await page.locator("#nutritionWorkbench").waitFor({state:"visible"});
  assert.equal(await page.locator("#nutritionDetailPanel").isVisible(), false);
  await home.click();
}

async function exerciseCalculatorFertilizerSearch(page) {
  const firstInput = page.locator("#fertilizerSelectTable .searchable-combobox-input").first();

  await firstInput.scrollIntoViewIfNeeded();
  await firstInput.click();
  await firstInput.fill("haka");
  const hakaphosOptions = page.locator(".searchable-combobox-option");
  await hakaphosOptions.first().waitFor({ state: "visible" });
  const hakaphosNames = await hakaphosOptions.allTextContents();
  if (hakaphosNames.length < 2 || hakaphosNames.some((name) => !name.toLowerCase().includes("haka"))) {
    throw new Error(`Hakaphos search returned unexpected options: ${JSON.stringify(hakaphosNames)}`);
  }
  await firstInput.press("Escape");
  if (await firstInput.inputValue() !== "") {
    throw new Error("Escape committed the fertilizer search text");
  }

  await firstInput.fill("313");
  await page.locator(".searchable-combobox-option").click();
  await page.waitForFunction(() => document.querySelector(
    "#fertilizerSelectTable .searchable-combobox-input",
  )?.value.includes("313"));
  const selected313 = await firstInput.inputValue();

  await firstInput.fill("special");
  await page.locator(".searchable-combobox-option").first().waitFor({ state: "visible" });
  const specialNames = await page.locator(".searchable-combobox-option").allTextContents();
  if (specialNames.length < 2 || specialNames.some((name) => !name.toLowerCase().includes("special"))) {
    throw new Error(`Special search returned unexpected options: ${JSON.stringify(specialNames)}`);
  }
  await firstInput.press("Escape");

  await firstInput.fill("no-such-fertilizer");
  await page.locator(".searchable-combobox-listbox.is-empty").waitFor();
  await firstInput.press("Tab");
  await page.waitForFunction((expected) => document.querySelector(
    "#fertilizerSelectTable .searchable-combobox-input",
  )?.value === expected, selected313);

  await firstInput.fill("");
  await firstInput.press("Enter");
  await page.waitForFunction(() => document.querySelector(
    "#fertilizerSelectTable .searchable-combobox-input",
  )?.value === "");
}

async function chooseCalculatorFertilizer(page, rowIndex, query) {
  const input = page.locator("#fertilizerSelectTable .searchable-combobox-input").nth(rowIndex);
  await input.fill(query);
  await input.press("Enter");
  await page.waitForFunction(({ index, expected }) => {
    const inputs = document.querySelectorAll("#fertilizerSelectTable .searchable-combobox-input");
    return inputs[index]?.value.toLowerCase().includes(expected);
  }, { index: rowIndex, expected: query.toLowerCase() });
}

async function exerciseSelectedCalculatorRowRemoval(page) {
  await chooseCalculatorFertilizer(page, 0, "313");
  await page.locator("#addFertilizerRow").click();
  await page.locator("#addFertilizerRow").click();
  await chooseCalculatorFertilizer(page, 1, "haka");
  await chooseCalculatorFertilizer(page, 2, "solusop");
  await page.locator("#copyCalculatorResults:not([disabled])").waitFor();

  await page.locator("#calculatorTable tbody input").nth(1).focus();
  for (const selector of ["#fertilizerSelectTable tbody tr", "#calculatorTable tbody tr"]) {
    if (await page.locator(selector).nth(1).getAttribute("aria-selected") !== "true") {
      throw new Error(`Focused calculator row was not selected in ${selector}`);
    }
  }

  await page.locator("#removeFertilizerRow").click();
  await page.locator("#copyCalculatorResults:disabled").waitFor();
  await page.locator("#copyCalculatorResults:not([disabled])").waitFor();
  const remainingNames = await page.locator(
    "#fertilizerSelectTable .searchable-combobox-input",
  ).evaluateAll((inputs) => inputs.map((input) => input.value));
  if (remainingNames.length !== 2
      || remainingNames.some((name) => name.toLowerCase().includes("haka"))
      || !remainingNames.some((name) => name.includes("313"))
      || !remainingNames.some((name) => name.toLowerCase().includes("solusop"))) {
    throw new Error(`Selected calculator row was not removed exactly: ${JSON.stringify(remainingNames)}`);
  }

  await page.locator("#removeFertilizerRow").click();
  await page.locator("#removeFertilizerRow").click();
  const finalRowCount = await page.locator("#fertilizerSelectTable tbody tr").count();
  if (finalRowCount !== 1) {
    throw new Error(`Calculator removed its final component row: ${finalRowCount}`);
  }
}

async function exerciseExistingEditorRowRemoval(page) {
  const rows = page.locator("#fertilizerEditorTable tbody tr");
  const initialCount = await rows.count();
  const removedName = await rows.nth(1).locator('input[data-field="name"]').inputValue();
  await rows.nth(1).click();
  await page.locator("#fertEditorDeleteRow").click();
  const remainingNames = await page.locator(
    '#fertilizerEditorTable input[data-field="name"]',
  ).evaluateAll((inputs) => inputs.map((input) => input.value));
  if (remainingNames.length !== initialCount - 1 || remainingNames.includes(removedName)) {
    throw new Error(`Editor did not remove the selected row: ${JSON.stringify({
      removedName,
      initialCount,
      remainingCount: remainingNames.length,
    })}`);
  }
  await page.locator("#fertEditorLoad").click();
  await page.waitForFunction((expected) => document.querySelectorAll(
    "#fertilizerEditorTable tbody tr",
  ).length === expected, initialCount);
}

async function assertEditorLocaleDraft(page) {
  const language = page.locator("#languageSelect");
  const originalLocale = await language.inputValue();
  const density = page.locator('#fertilizerEditorTable input[data-row-index="0"][data-field="weight_factor"]');
  const limit = page.locator('#fertilizerEditorTable input[data-row-index="0"][data-field="solver_max_dose_per_l"]');
  const originalDensity = await density.inputValue();
  const originalLimit = await limit.inputValue();
  await density.fill("0x10");
  await limit.fill("۰");
  await limit.blur();
  const captions = {
    fa: ["نام کود", "نیتروژن کل % (کنترل اختیاری)"],
    en: ["Fertilizer name", "Total N % (optional check)"],
    de: ["Düngername", "Gesamt-N % (optionale Kontrolle)"],
    es: ["Nombre del fertilizante", "N total % (comprobación opcional)"],
    nl: ["Meststofnaam", "Totaal N % (optionele controle)"],
    zh: ["肥料名称", "总氮 %（可选核对）"],
  };
  await page.locator(".rail-settings").evaluate(details => { details.open = true; });
  try {
    for (const [locale, [name, total]] of Object.entries(captions)) {
      await language.selectOption(locale);
      assert.equal(await density.inputValue(), "0x10");
      assert.equal(await limit.inputValue(), "0");
      assert.equal(await page.locator("#fertilizerEditorTable thead th:nth-child(2) button").textContent(), name);
      assert.equal(await page.locator("#fertLabelValues .fert-label-caption").first().textContent(), total);
      assert.equal(await page.locator('#fertLabelValues option[value="N_total"]').textContent(), "N %");
      assert.equal(await page.locator("html").getAttribute("dir"), locale === "fa" ? "rtl" : "ltr");
      await assertNoPageOverflow(page, "fertilizer editor " + locale);
    }
  } finally {
    await language.selectOption(originalLocale);
    await density.fill(originalDensity);
    await limit.fill(originalLimit);
    await limit.blur();
  }
}

async function assertProfilePickerLayout(page, selector, expectedStacked, label) {
  const layout = await page.locator(selector).evaluate((select) => {
    const row = select.closest(".profile-picker-row");
    const actions = row?.querySelector(".profile-picker-actions");
    if (!row || !actions) return null;
    const rowRect = row.getBoundingClientRect();
    const selectRect = select.getBoundingClientRect();
    const actionsRect = actions.getBoundingClientRect();
    return {
      contained: selectRect.left >= rowRect.left - 1 && selectRect.right <= rowRect.right + 1,
      rowClientWidth: row.clientWidth,
      rowScrollWidth: row.scrollWidth,
      stacked: actionsRect.top >= selectRect.bottom - 1,
    };
  });
  if (!layout || !layout.contained || layout.rowScrollWidth > layout.rowClientWidth + 1) {
    throw new Error(`${label} overflows its picker row: ${JSON.stringify(layout)}`);
  }
  if (layout.stacked !== expectedStacked) {
    throw new Error(`${label} stacked state was ${layout.stacked}, expected ${expectedStacked}`);
  }
}

async function assertSelectedOptionTooltip(page, selector, label) {
  const select = page.locator(selector);
  const selectedText = (await select.locator("option:checked").innerText()).trim();
  const title = await select.getAttribute("title");
  if (title !== selectedText) {
    throw new Error(`${label} tooltip was ${JSON.stringify(title)}, expected ${JSON.stringify(selectedText)}`);
  }
}

async function assertProfilePickerBreakpoints(page, selector, label) {
  for (const [width, expectedStacked] of [[1280, false], [960, true], [640, true]]) {
    await page.setViewportSize({ width, height: 900 });
    await assertProfilePickerLayout(
      page,
      selector,
      expectedStacked,
      `${label} at ${width}px`,
    );
  }
  await page.setViewportSize({ width: 1280, height: 900 });
}

async function assertHistoryPreviewLayout(page, historyEntry) {
  if (await historyEntry.getAttribute("title")) {
    throw new Error("Solver history row still exposes a competing native tooltip");
  }
  await historyEntry.hover();
  const historyPreview = page.locator(".solver-history-preview:not(.is-hidden)");
  await historyPreview.waitFor();
  const previewLayout = await historyPreview.evaluate((element) => ({
    overflow: element.ownerDocument.defaultView.getComputedStyle(element).overflow,
    scrollHeight: element.scrollHeight,
    clientHeight: element.clientHeight,
  }));
  if (previewLayout.overflow !== "hidden" || previewLayout.scrollHeight > previewLayout.clientHeight + 1) {
    throw new Error(`Solver history hover preview is scrollable: ${JSON.stringify(previewLayout)}`);
  }
}

async function waitForSmokeCondition(page, predicate, errorMessage) {
  for (let attempt = 0; attempt < 20 && !predicate(); attempt += 1) {
    await page.waitForTimeout(25);
  }
  if (!predicate()) {
    throw new Error(typeof errorMessage === "function" ? errorMessage() : errorMessage);
  }
}

async function exerciseProfileFavorite(page, button) {
  if (await button.getAttribute("aria-pressed") === "true") {
    await button.click();
    await page.locator("#favoriteProfile[aria-pressed='false']").waitFor();
  }
  await button.click();
  await page.locator("#favoriteProfile[aria-pressed='true']").waitFor();
  await button.click();
}

async function assertCrossViewLocalization(page) {
  const languageSelect = page.locator("#languageSelect");
  const originalLocale = await languageSelect.inputValue();
  const calculatorTypeCell = page.locator("#fertilizerSelectTable tbody td:nth-child(3)").first();

  await languageSelect.selectOption("zh");
  const chineseType = (await calculatorTypeCell.innerText()).trim();
  const germanType = new Map([
    ["固体", "Fest"],
    ["液体", "Flüssig"],
  ]).get(chineseType);
  if (!germanType) {
    throw new Error(`Calculator type was not localized in Chinese: ${JSON.stringify(chineseType)}`);
  }

  await page.locator("[data-shell-view='solver']").click();
  await page.locator("#solverMode:not(.is-hidden)").waitFor();
  await languageSelect.selectOption("de");
  await page.locator("[data-shell-view='fertilizers']").click();
  await page.locator("#calculatorMode:not(.is-hidden)").waitFor();
  const refreshedType = (await calculatorTypeCell.innerText()).trim();
  if (refreshedType !== germanType) {
    throw new Error(`Calculator type stayed stale after returning from Solver: ${JSON.stringify({
      expected: germanType,
      actual: refreshedType,
    })}`);
  }

  await languageSelect.selectOption("zh");
  await page.locator("[data-shell-view='solver']").click();
  await page.locator("#solverMode:not(.is-hidden)").waitFor();
  const firstPriority = (await page.locator("#solverTargetsTable select").first()
    .locator("option").first().innerText()).trim();
  if (firstPriority !== "1 · 必须") {
    throw new Error(`Solver priority stayed stale after returning from Calculator: ${JSON.stringify(firstPriority)}`);
  }

  await languageSelect.selectOption("fa");
  const persianFont = await page.evaluate(async () => {
    const faces = await document.fonts.load("400 16px Vazirmatn", "فارسی");
    return { loaded: faces.some(face => face.status === "loaded"),
      family: document.defaultView.getComputedStyle(document.body).fontFamily,
      control: document.defaultView.getComputedStyle(document.querySelector("#languageSelect")).fontFamily,
      lang: document.documentElement.lang, dir: document.documentElement.dir };
  });
  assert.equal(persianFont.loaded, true);
  assert.match(persianFont.family, /Vazirmatn/i);
  assert.match(persianFont.control, /Vazirmatn/i);
  assert.equal(persianFont.lang, "fa");
  assert.equal(persianFont.dir, "rtl");
  await page.evaluate(() => {
    const caption = document.createElement("span");
    caption.id = "testDynamicLocaleCaption";
    caption.dataset.i18n = "monitor.start";
    document.body.append(caption);
  });
  const dynamicCaption = page.locator("#testDynamicLocaleCaption");
  await dynamicCaption.filter({ hasText: /[\u0600-\u06FF]/ }).waitFor();
  await languageSelect.selectOption("en");
  await dynamicCaption.filter({ hasText: "Start read-only monitoring" }).waitFor();
  await dynamicCaption.evaluate(element => element.remove());

  await languageSelect.selectOption(originalLocale);
  await page.locator("[data-shell-view='fertilizers']").click();
  await page.locator("#calculatorMode:not(.is-hidden)").waitFor();
}

async function exerciseTargetProfileLoadModes(page, getLoadCount, savedFixedGrams) {
  await page.locator("#profileSelect").selectOption("Browser_solver_setup.yml");
  await page.locator("#includeSolverSetup").uncheck();
  await page.locator("#loadProfile").click();
  await waitForSmokeCondition(
    page,
    () => getLoadCount() === 1,
    "Target-only profile load did not complete",
  );
  if (await page.locator("#solverFixedTable input").count()) {
    throw new Error("Target-only profile load unexpectedly restored the Solver setup");
  }
  if (await page.locator("#includeSolverSetup").isChecked()) {
    throw new Error("Target-only profile load changed the setup checkbox");
  }

  await page.locator("#includeSolverSetup").check();
  await page.locator("#loadProfile").click();
  await page.waitForFunction(() => Array.from(
    document.querySelectorAll("#solverFixedTable input"),
    (input) => Number(input.value),
  ).some((value) => value === 2));
  if (getLoadCount() !== 2) {
    throw new Error(`Setup profile load count was ${getLoadCount()}, expected 2`);
  }
  const restoredFixedValues = await page.locator("#solverFixedTable input")
    .evaluateAll((inputs) => inputs.map((input) => input.value));
  if (!restoredFixedValues.some((value) => Number(value) === 2)) {
    throw new Error(
      `Loading a target profile did not restore its fixed amount: ${JSON.stringify({
        saved: savedFixedGrams,
        restored: restoredFixedValues,
      })}`,
    );
  }
}

(async () => {
  if (!executablePath) {
    throw new Error("Chrome or Chromium is required; set HORTICALC_BROWSER_PATH if it is installed elsewhere");
  }
  const browser = await chromium.launch({ headless: true, executablePath });
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors = [];
  const dialogs = [];
  const smokeHistory = [];
  let acceptNextDialog = false;
  page.on("pageerror", (error) => errors.push(String(error)));
  page.on("console", (message) => {
    if (message.type() === "error" && !message.text().startsWith("Failed to load resource:")) {
      errors.push(message.text());
    }
  });
  page.on("dialog", async (dialog) => {
    dialogs.push(dialog.message());
    if (acceptNextDialog) {
      acceptNextDialog = false;
      await dialog.accept();
    } else {
      await dialog.dismiss();
    }
  });

  await page.route("**/preferences", async (route) => {
    if (route.request().method() !== "PUT") {
      await route.continue();
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: route.request().postData() || "{}",
    });
  });
  await page.route("**/solver-history**", async (route) => {
    const request = route.request();
    const pathname = new URL(request.url()).pathname;
    if (request.method() === "DELETE") {
      smokeHistory.splice(0, smokeHistory.length, ...smokeHistory.filter((entry) => entry.pinned));
      await route.fulfill({ status: 200, contentType: "application/json", body: '{"status":"ok"}' });
      return;
    }
    if (request.method() === "PUT") {
      const entryId = decodeURIComponent(pathname.split("/").pop());
      const entry = smokeHistory.find(({ id }) => id === entryId);
      if (entry) entry.pinned = Boolean(request.postDataJSON().pinned);
      await route.fulfill({
        status: entry ? 200 : 404,
        contentType: "application/json",
        body: JSON.stringify(entry ? { status: "ok", pinned: entry.pinned } : { detail: "not found" }),
      });
      return;
    }
    if (pathname === "/solver-history") {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          limit: 1000,
          entries: [...smokeHistory].sort((left, right) => Number(right.pinned) - Number(left.pinned)).map((entry) => ({
            id: entry.id,
            created_at: entry.created_at,
            pinned: Boolean(entry.pinned),
            liters: entry.result.liters,
            solver_model: entry.result.solver_model,
            targets_mg_per_l: {
              N_total: entry.result.targets_mg_per_l.N_total || 0,
              P: entry.result.targets_mg_per_l.P || 0,
              K: entry.result.targets_mg_per_l.K || 0,
            },
            fertilizer_count: entry.result.fertilizers.length,
          })),
        }),
      });
      return;
    }
    const entryId = decodeURIComponent(pathname.split("/").pop());
    const entry = smokeHistory.find(({ id }) => id === entryId);
    await route.fulfill({
      status: entry ? 200 : 404,
      contentType: "application/json",
      body: JSON.stringify(entry || { detail: "not found" }),
    });
  });

  try {
    // Block startup resources so the initial HTML is inspected before the app mounts.
    const coldContext = await browser.newContext({ viewport: { width: 360, height: 800 } });
    const cold = await coldContext.newPage();
    let unblock;
    const gate = new Promise(resolve => { unblock = resolve; });
    let releasePreferences;
    const preferencesGate = new Promise(resolve => { releasePreferences = resolve; });
    let releaseCalculation;
    const calculationGate = new Promise(resolve => { releaseCalculation = resolve; });
    await cold.route("**/calculate", async route => {
      await calculationGate;
      await route.continue();
    });
    await cold.route("**/preferences", async route => {
      if (route.request().method() === "GET") await preferencesGate;
      await route.continue();
    });
    await cold.route("**/app/main.js?*", async route => {
      await gate;
      await route.continue();
    });
    try {
      await cold.goto(baseUrl, { waitUntil: "commit" });
      await cold.locator("#appStartup").waitFor({ state: "visible" });
      assert.equal(await cold.locator("#calculatorMode").isVisible(), false);
      assert.equal(await cold.locator(".app-rail").isVisible(), false);
      assert.equal(await cold.locator("#homeDashboard").isVisible(), false);
      assert.equal(await cold.locator(".app-shell").getAttribute("data-workspace"), "workspace-directory");
      unblock();
      await cold.locator(".app-shell:not([inert])").waitFor({state:"visible"});
      await cold.locator("#homeDashboard").waitFor({ state: "visible" });
      assert.equal(await cold.locator(".app-shell").evaluate(el => el.hasAttribute("inert")), false);
      assert.equal(await cold.locator("#appStartup").isVisible(), false);
      assert.equal(await cold.locator("#apiStatus").getAttribute("data-state"), "loading");
      // The dashboard must respond even with the engine's real preferences request held.
      await cold.locator('#mobileAppNavigation [data-dashboard-route="modules"]').click();
      await cold.locator("#mobileModules").waitFor({ state: "visible" });
      assert.equal(await cold.locator("#apiStatus").getAttribute("data-state"), "loading");
      await cold.locator('#mobileAppNavigation [data-dashboard-route="home"]').click();
      await cold.locator("#homeDashboard").waitFor({ state: "visible" });
      releasePreferences();
      await cold.locator("#appStartup").waitFor({ state: "hidden" });
      assert.equal(await cold.locator(".app-shell").evaluate(el => el.hasAttribute("inert")), false);
      await cold.locator("#homeDashboard").waitFor({ state: "visible" });
      assert.equal(await cold.locator("html").getAttribute("data-ui-layout"), "mobile");
      assert.equal(await cold.locator("html").getAttribute("data-ui-platform"), "web");
      assert.equal(await cold.locator("#calculatorMode").isVisible(), false);
      assert.equal(await cold.locator(".app-rail").isVisible(), false);
      assert.equal(await cold.locator("#homeV3 .hv3-actiongrid").evaluate(node =>
        node.ownerDocument.defaultView.getComputedStyle(node).gridTemplateColumns.split(" ").length), 3);
      assert.equal(await cold.evaluate(() => document.body.scrollTop), 0);
      await assertMobileHomeLayout(cold);
      assert.equal(await cold.locator("#apiStatus").getAttribute("data-state"), "loading");
      await cold.locator('#mobileAppNavigation [data-dashboard-route="modules"]').click();
      await cold.locator("#mobileModules").waitFor({ state: "visible" });
      releaseCalculation();
      await cold.locator('#apiStatus[data-state="ready"]').waitFor({ state: "attached" });
    } finally {
      unblock();
      releasePreferences();
      releaseCalculation();
      await coldContext.close();
    }

    await page.goto(baseUrl, { waitUntil: "networkidle" });
    await page.waitForTimeout(250);
    if (errors.length) throw new Error(`Browser errors:\n${errors.join("\n")}`);
    await page.locator("#apiStatus[data-state]:not([data-state='loading'])").waitFor({ state: "attached" });
    if (dialogs.length) throw new Error(`Application dialogs:\n${dialogs.join("\n")}`);
    const apiState = await page.locator("#apiStatus").getAttribute("data-state");
    if (apiState !== "ready") {
      throw new Error(`API startup state was ${apiState}: ${await page.locator("#apiStatus").innerText()}`);
    }
    const health = await page.evaluate(() => globalThis.fetch("/health").then((response) => response.json()));
    const displayedVersion = await page.locator("#appVersion").innerText();
    if (displayedVersion !== `v${health.version}`) {
      throw new Error(`Displayed version was ${displayedVersion}, expected v${health.version}`);
    }
    await page.locator("#homeDashboard:not(.is-hidden)").waitFor();
    assert.equal(await page.locator(".dash-tiles button").count(), 4);
    assert.deepEqual(await page.locator(".dash-tab").allTextContents(), ["Home", "Modules", "Map", "Nutrition Engine", "Climate"]);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator("#mobileAppNavigation").waitFor();
    await assertNoPageOverflow(page, "mobile dashboard");
    await page.locator("#homeV3 [data-dashboard-route='laboratory']").click();
    await page.locator("[data-dashboard-menu='laboratory'] [data-dashboard-route='water-lab']").click();
    await page.locator("#waterLab [data-water-tab=analysis]").click();
  await page.locator("#waterLabInterpret:not([disabled])").waitFor();
    await page.locator("#mobileAppNavigation [data-dashboard-route='home']").click();
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.locator('#mobileModules [data-route-view="nutrition"]').click();
    await page.locator("[data-shell-view='fertilizers']").click();
    await page.locator("#calculatorMode:not(.is-hidden)").waitFor();
    await assertNoPageOverflow(page, "desktop calculator");
    await assertUiScaleControls(page);
    await assertNitrogenFormShares(page);
    await assertFlexibleDesktopFrame(page);
    await assertContentAwareWorkspaceBreakpoints(page);
    await assertTouchNavigation(page);
    await assertInventoryControls(page);
    await exerciseCalculatorFertilizerSearch(page);
    await exerciseSelectedCalculatorRowRemoval(page);

    const profileFavorite = page.locator("#favoriteProfile");
    await page.locator("#favoriteProfile:disabled").waitFor();
    await page.locator("#profileSelect").selectOption({ index: 1 });
    await assertSelectedOptionTooltip(page, "#profileSelect", "calculator profile picker");
    await assertProfilePickerBreakpoints(page, "#profileSelect", "calculator profile picker");
    await exerciseProfileFavorite(page, profileFavorite);
    await page.locator("#loadProfile").click();

    await page.locator("#calculateBtn").click();
    await page.locator("#copyCalculatorResults:not([disabled])").waitFor();

    const volumeUnit = page.locator("#configVolumeUnit");
    if (await volumeUnit.locator("option").count() > 1) {
      await volumeUnit.selectOption({ index: 1 }, { force: true });
      if (await volumeUnit.inputValue() === "") throw new Error("Volume unit selection was not applied");
    }

    const themes = [
      "horticalc-dark", "horticalc-light", "high-contrast", "soil",
      "gch-classic", "vt-green", "blue-matrix", "tokyo-night",
      "solarized-light", "dracula", "gruvbox-dark", "catppuccin-mocha",
      "monokai-classic", "windows-95", "amber-crt",
    ];
    const newThemePalettes = {
      "solarized-light": { panel: "#fdf6e3", text: "#073642", solver: "#6c71c4" },
      dracula: { panel: "#282a36", text: "#f8f8f2", solver: "#ff79c6" },
      "gruvbox-dark": { panel: "#282828", text: "#fbf1c7", solver: "#d3869b" },
      "catppuccin-mocha": { panel: "#1e1e2e", text: "#cdd6f4", solver: "#cba6f7" },
      "monokai-classic": { panel: "#272822", text: "#f8f8f2", solver: "#ae81ff" },
      "windows-95": { panel: "#c0c0c0", text: "#000", solver: "#800080" },
      "amber-crt": { panel: "#0b0700", text: "#ffc247", solver: "#ff8f1f" },
    };
    for (const theme of themes) {
      await page.locator("#themeSelect").selectOption(theme, { force: true });
      const appliedTheme = await page.locator("body").getAttribute("data-theme");
      if (appliedTheme !== theme) throw new Error(`Theme ${theme} was not applied`);
      if (newThemePalettes[theme]) await assertThemePalette(page, theme, newThemePalettes[theme]);
    }

    await page.locator("[data-shell-view='water']").click();
    await page.locator("#waterSection:not(.is-hidden)").waitFor();
    await page.locator("#waterProfileSelect").selectOption({ index: 1 });
    await assertSelectedOptionTooltip(page, "#waterProfileSelect", "water profile picker");
    await assertProfilePickerBreakpoints(page, "#waterProfileSelect", "water profile picker");

    await page.locator("[data-shell-view='editor']").click();
    await page.locator("#fertilizerEditorMode:not(.is-hidden)").waitFor();
    await page.locator("#fertilizerEditorTable thead th:last-child[title]:not([title=''])").waitFor();
    const identity = page.locator("#fertilizerEditorTable tbody tr").first().locator("details");
    await identity.locator("summary").click();
    await identity.locator("textarea").waitFor({ state: "visible" });
    assert.equal(await identity.locator('a[href="/fertilizers/chemistry-identities"]').isVisible(), true);
    await identity.locator("summary").click();
    await exerciseExistingEditorRowRemoval(page);
    await assertEditorLocaleDraft(page);

    await page.locator("[data-shell-view='solver']").focus();
    await page.keyboard.press("Enter");
    await page.locator("#solverMode:not(.is-hidden)").waitFor();
    await page.locator("#cropFilter-cultivation").selectOption("soil");
    await page.locator("#cropFilter-substrates").selectOption("soil");
    await page.locator("#cropFilter-crop").selectOption("pepper");
    await page.locator("#cropFilter-stage").selectOption("base");
    assert.deepEqual(await page.locator("#profileSelect option").evaluateAll(options => options.map(o => o.value)), ["", "AGR001_Yara2026_p53_Base.yml"]);
    await page.locator("#profileSelect").selectOption("AGR001_Yara2026_p53_Base.yml");
    const profileLoaded = page.waitForResponse(r => r.url().endsWith("/nutrient-solutions/AGR001_Yara2026_p53_Base.yml"));
    await page.locator("#loadProfile").click();
    // The existing controller loads the genuine catalogue entry.
    await profileLoaded;
    await page.locator("#clearCropFilters").click();
    await page.locator("#profileSelect").selectOption({ index: 1 });
    await page.locator("#deleteProfile:disabled").waitFor();
    await exerciseProfileFavorite(page, profileFavorite);
    await page.locator("#loadProfile").click();
    await page.locator("#solverAllowedFromRecipe").click();

    let savedTargetPayload = null;
    let savedTargetLoadCount = 0;
    let acceptedOverwriteCount = 0;
    await page.route("**/nutrient-solutions/Browser_solver_setup*", async (route) => {
      if (route.request().method() === "DELETE") {
        savedTargetPayload = null;
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ status: "ok", filename: "Browser_solver_setup.yml" }),
        });
        return;
      }
      savedTargetLoadCount += 1;
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(savedTargetPayload || {}),
      });
    });
    await page.route("**/nutrient-solutions", async (route) => {
      if (route.request().method() === "POST") {
        const requestPayload = route.request().postDataJSON();
        if (savedTargetPayload && !requestPayload.overwrite) {
          await route.fulfill({
            status: 409,
            contentType: "application/json",
            body: JSON.stringify({
              detail: {
                code: "nutrient_solution_exists",
                name: savedTargetPayload.name,
                filename: "Browser_solver_setup.yml",
                has_solver_setup: true,
              },
            }),
          });
          return;
        }
        const storedPayload = { ...requestPayload };
        delete storedPayload.overwrite;
        if (requestPayload.overwrite) acceptedOverwriteCount += 1;
        savedTargetPayload = storedPayload;
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ status: "ok", filename: "Browser_solver_setup.yml" }),
        });
        return;
      }
      const response = await route.fetch();
      const profiles = await response.json();
      if (savedTargetPayload) {
        profiles.push({
          name: savedTargetPayload.name,
          filename: "Browser_solver_setup.yml",
          deletable: true,
        });
      }
      await route.fulfill({ response, json: profiles });
    });

    await page.locator("#solverOverrides").waitFor({ state: "visible" });
    const firstFixedAmount = page.locator("#solverFixedTable input").first();
    await firstFixedAmount.fill("2");
    await page.locator("#includeSolverSetup").uncheck();
    await page.locator("#solverSetupSaveWarning:not(.is-hidden)").waitFor();
    await page.locator("#profileName").fill("Browser solver setup");
    await page.locator("#saveProfile").click();
    if (dialogs.length !== 1 || !dialogs[0].includes("1")) {
      throw new Error(`Expected fixed-amount save warning, got: ${JSON.stringify(dialogs)}`);
    }
    dialogs.length = 0;
    if (savedTargetPayload) throw new Error("Dismissed target-only warning still saved the profile");

    await page.locator("#includeSolverSetup").check();
    await page.locator("#saveProfile").click();
    await page.locator("#profileSelect option", { hasText: "Browser solver setup" })
      .waitFor({ state: "attached" });
    if (!savedTargetPayload?.water_profile || savedTargetPayload.liters <= 0) {
      throw new Error(`Saved Solver setup is incomplete: ${JSON.stringify(savedTargetPayload)}`);
    }
    if (Object.values(savedTargetPayload.fixed_grams || {}).length !== 1) {
      throw new Error(`Saved fixed amounts are incomplete: ${JSON.stringify(savedTargetPayload)}`);
    }

    await page.locator("#solverAllowedClear").click();
    if (await page.locator("#solverFixedTable input").count()) {
      throw new Error("Clearing allowed fertilizers did not clear the fixed-amount table");
    }
    await exerciseTargetProfileLoadModes(
      page,
      () => savedTargetLoadCount,
      savedTargetPayload.fixed_grams,
    );

    dialogs.length = 0;
    acceptNextDialog = true;
    await page.locator("#saveProfile").click();
    await waitForSmokeCondition(
      page,
      () => acceptedOverwriteCount === 1 && dialogs.length === 1,
      () => `Confirmed profile overwrite did not resubmit safely: ${JSON.stringify({
        acceptedOverwriteCount,
        dialogs,
      })}`,
    );
    dialogs.length = 0;

    await page.locator("#solverFixedTable input").first().fill("0");
    await page.locator("#includeSolverSetup").uncheck();
    await page.locator("#saveProfile").click();
    await waitForSmokeCondition(page, () => dialogs.length > 0, "Expected stored-setup removal warning");
    if (dialogs.length !== 1 || !dialogs[0].toLowerCase().includes("setup")) {
      throw new Error(`Expected stored-setup removal warning, got: ${JSON.stringify(dialogs)}`);
    }
    dialogs.length = 0;
    await page.locator("#includeSolverSetup").check();
    await page.locator("#solverFixedTable input").first().fill("2");

    const litersInput = page.locator("#configLiters");
    const previousVolume = Number(await litersInput.inputValue());
    await litersInput.fill(String(previousVolume * 2));
    const scaledFixedValues = (await page.locator("#solverFixedTable input")
      .evaluateAll((inputs) => inputs.map((input) => input.value))).map(Number);
    if (!scaledFixedValues.some((value) => Math.abs(value - 4) <= 0.0001)) {
      throw new Error(`Fixed amount did not scale from 2 to 4: ${JSON.stringify(scaledFixedValues)}`);
    }

    dialogs.length = 0;
    acceptNextDialog = true;
    await page.locator("#deleteProfile:not(:disabled)").click();
    await waitForSmokeCondition(
      page,
      () => savedTargetPayload === null && dialogs.length === 1,
      "Confirmed profile deletion did not remove the saved target",
    );
    await page.locator("#profileSelect option[value='Browser_solver_setup.yml']")
      .waitFor({ state: "detached" });
    await page.locator("#deleteProfile:disabled").waitFor();
    dialogs.length = 0;

    // A verified handoff requires a real attainable target with measured water.
    // Keep the existing stale-response and stock-handoff checks on a valid solution.
    await page.locator("#solverTargetsTable tbody input[type='text']").evaluateAll(inputs => {
      for (const input of inputs) {
        input.value = "";
        input.dispatchEvent(new globalThis.Event("input", { bubbles: true }));
      }
    });
    await page.locator("#solverFixedTable input").first().fill("0");
    await page.locator('[data-shell-view="water"]').click();
    await page.locator('[data-water-key="K"]').fill("0");
    await page.locator('[data-shell-view="solver"]').click();
    let solveRequestCount = 0;
    await page.route("**/solve", async (route) => {
      solveRequestCount += 1;
      const requestNumber = solveRequestCount;
      const requestPayload = route.request().postDataJSON();
      const response = await route.fetch();
      const responsePayload = await response.json();
      smokeHistory.unshift({
        schema_version: 1,
        id: `smoke-${requestNumber}`,
        created_at: new Date().toISOString(),
        setup: {
          liters: requestPayload.liters,
          targets: requestPayload.targets,
          water_profile: requestPayload.water_profile,
          fertilizers_allowed: requestPayload.fertilizers_allowed,
          fixed_grams: requestPayload.fixed_grams,
          urea_as_nh4: requestPayload.urea_as_nh4,
          solver_config: requestPayload.solver_config,
        },
        result: responsePayload,
        fertilizer_kinds: Object.fromEntries(responsePayload.fertilizers.map(({ name }) => [name, "solid"])),
        calculation: {},
        pinned: false,
      });
      if (requestNumber === 1) await new Promise((resolve) => setTimeout(resolve, 500));
      await route.fulfill({ response, json: responsePayload });
    });
    const potassiumInput = page.locator("#solverTargetsTable tbody tr")
      .filter({ has: page.locator("td:first-child", { hasText: /^K$/ }) })
      .locator('input[type="text"]');
    await potassiumInput.fill("50");
    await page.locator("#solveBtn").click();
    await potassiumInput.fill("100");
    await page.locator("#solveBtn").click();
    await page.locator("#copySolverResults:not([disabled])").waitFor();
    await assertSolverFrameAlignment(page, "1280px calculated solver");
    const potassiumResult = page.locator("#solverTargetsResultsTable tbody tr")
      .filter({ has: page.locator("td:first-child > span", { hasText: /^K$/ }) });
    await potassiumResult.locator("td:nth-child(2)").filter({ hasText: "100" }).waitFor();
    await page.waitForTimeout(650);
    if (!(await potassiumResult.locator("td:nth-child(2)").innerText()).includes("100")) {
      throw new Error("A stale solver response replaced the latest result");
    }
    await page.locator("#applySolverToCalculatorInline").click();
    await page.locator("#calculatorMode:not(.is-hidden)").waitFor();
    await page.locator("[data-shell-view='solver']").click();
    await page.locator("#solverMode:not(.is-hidden)").waitFor();
    await assertSolverStockHandoff(page);
    const firstHistoryRow = page.locator("#solverHistoryList .rail-history-row").first();
    await firstHistoryRow.locator(".rail-history-pin").click();
    await firstHistoryRow.locator(".rail-history-pin[aria-pressed='true']").waitFor();
    const historyEntry = page.locator("#solverHistoryList .rail-history-entry").first();
    await historyEntry.waitFor();
    await assertHistoryPreviewLayout(page, historyEntry);
    await potassiumInput.fill("1");
    await historyEntry.click();
    await page.locator("#solverHistoryDialog[open]").waitFor();
    await page.locator("#solverHistoryDialogOutput", { hasText: "100" }).waitFor();
    await page.locator("#copySolverHistoryEntry").click();
    await page.locator("#solverHistoryDialogStatus:not(:empty)").waitFor();
    await page.locator("#restoreSolverHistoryEntry").click();
    await page.waitForFunction(() => {
      const row = Array.from(document.querySelectorAll("#solverTargetsTable tbody tr"))
        .find((candidate) => candidate.querySelector("td")?.textContent.trim() === "K");
      return Number(row?.querySelector('input[type="text"]')?.value) === 100;
    });
    if (!(await page.locator("#copySolverResults").isDisabled())) {
      throw new Error("Restoring solver history unexpectedly retained a solved result");
    }
    dialogs.length = 0;
    acceptNextDialog = true;
  await page.locator(".rail-settings").evaluate((element) => { element.open = true; });
  await page.locator("#clearSolverHistory").click();
  await page.locator("#solverHistoryCount", { hasText: /^1$/ }).waitFor();
  await page.locator("#solverHistoryList .rail-history-pin[aria-pressed='true']").waitFor();
    dialogs.length = 0;
    await page.locator("[data-shell-view='fertilizers']").click();
    await page.waitForTimeout(250);
    if (errors.length) throw new Error(`Browser errors:\n${errors.join("\n")}`);
    if (dialogs.length) throw new Error(`Application dialogs:\n${dialogs.join("\n")}`);
    await page.locator("#calculatorMode:not(.is-hidden)").waitFor();
    await assertCrossViewLocalization(page);
    await assertStockWorkflow(page, assertNoPageOverflow);

    for (const width of [900, 600, 500, 390]) {
      await page.setViewportSize({ width, height: 900 });
      await page.waitForTimeout(50);
      await assertNoPageOverflow(page, `${width}px layout`);
      if (width === 500) {
        await page.locator("#solverHistoryList .rail-history-entry").first().click();
        await page.locator("#solverHistoryDialog[open]").waitFor();
        await page.locator("#solverHistoryDialog form button[value='close']").click();
        await page.locator("#solverHistoryDialog").waitFor({ state: "hidden" });
      }
    }
    await assertAdaptivePresentation(page);

    if (errors.length) throw new Error(`Browser errors:\n${errors.join("\n")}`);
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
