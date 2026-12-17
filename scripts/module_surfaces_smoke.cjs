const assert = require("node:assert/strict");
const fs = require("node:fs");
const { chromium } = require("playwright");
const { assertNutritionReportRoute } = require("./home_actions_smoke.cjs");

const workspaces = [
  ["map", "map", "#mobileAtlas"],
  ["soil", "soil", "#soilTestDialog"],
  ["water-lab", "water-lab", "#waterLab"],
  ["tissue", "tissue", "#plantTissueDialog"],
  ["climate", "climate", "#climateV4"],
  ["solver", "nutrition", "#nutritionOverview"],
  ["stocks", "stocks", "#stockSolutionPanel"],
  ["settings", "settings", "#mobileSettings"],
];
const modules = workspaces.filter(([route]) => route !== "stocks");
const viewportCases = [
  ["fa", 320, 24, 18],
  ["en", 390, 59, 34],
  ["de", 430, 0, 0],
  ["es", 320, 0, 0],
  ["nl", 390, 24, 18],
  ["zh", 430, 59, 34],
];

async function shellGeometry(page) {
  return page.evaluate(() => {
    const rect = element => {
      const { x, y, width, height, bottom } = element.getBoundingClientRect();
      return { x, y, width, height, bottom };
    };
    const header = document.querySelector("#mobileSharedHeader");
    const shell = document.querySelector(".app-shell");
    const nav = document.querySelector("#mobileAppNavigation");
    const surfaces = [document.documentElement, document.body, header, shell, nav];
    const colors = surfaces.map(node => globalThis.getComputedStyle(node).backgroundColor);
    return {
      header: rect(header),
      main: rect(shell),
      footer: rect(nav),
      viewport: globalThis.innerHeight,
      overflow: Math.max(document.body.scrollWidth - document.body.clientWidth, shell.scrollWidth - shell.clientWidth),
      colors,
    };
  });
}

async function assertSharedSurface(page, top, bottom, geometry) {
  const view = await shellGeometry(page);
  assert.ok(Math.abs(view.header.y - top) <= 1, JSON.stringify(view));
  assert.ok(Math.abs(view.viewport - view.footer.bottom - bottom) <= 1, JSON.stringify(view));
  assert.ok(Math.abs(view.header.bottom - view.main.y) <= 1, JSON.stringify(view));
  assert.ok(Math.abs(view.main.bottom - view.footer.y) <= 1, JSON.stringify(view));
  if (view.overflow > 1) {
    const overflow = await page.locator(".app-shell").evaluate(shell => {
      const edge = shell.getBoundingClientRect();
      return [...shell.querySelectorAll("*")].filter(element => {
        if (!element.getClientRects().length || element.closest(".table-scroll, .summary-scroll, dialog")) return false;
        const bounds = element.getBoundingClientRect();
        return bounds.right > edge.right + 1 || bounds.left < edge.left - 1;
      }).map(node => {
        const rect = node.getBoundingClientRect();
        return [node.id || node.classList[0] || node.tagName, node.closest("[id]")?.id, Math.round(rect.left), Math.round(rect.right)];
      }).sort((a, b) => b[3] - a[3] || a[2] - b[2]).slice(0, 20);
    });
    assert.fail(JSON.stringify({ workspace: await page.locator(".app-shell").getAttribute("data-workspace"), view, overflow }));
  }
  assert.equal(new Set(view.colors).size, 1, "The header, footer and safe areas must have the same background");
  const workspace = await page.locator(".app-shell").getAttribute("data-workspace");
  assert.equal(view.colors[0], workspace === "climate" ? "rgb(6, 19, 19)" : "rgb(14, 21, 18)", workspace);
  if (geometry) {
    // Navigation keeps the identical bounds; only the active workspace palette changes.
    assert.deepEqual({...view, colors: geometry.colors}, geometry);
  }
  return view;
}

async function visibleTitleMatchesLocale(card) {
  const checked = await card.evaluate(async element => {
    const { t } = await import("/i18n/runtime.js");
    const bindings = [...element.querySelectorAll(".mobile-module-label [data-i18n], .nutrition-label [data-i18n]")];
    return bindings.map(node => ({ text: node.textContent.trim(), expected: t(node.dataset.i18n) }));
  });
  assert.equal(checked.length, 2);
  for (const { text, expected } of checked) {
    assert.ok(text);
    assert.equal(text, expected);
  }
}

const navigationTimings = [];

async function measuredRoute(page, control, workspace, selector, name) {
  const start = globalThis.performance.now();
  await control.click();
  await page.locator(selector).waitFor({ state: "visible" });
  assert.equal(await page.locator(".app-shell").getAttribute("data-workspace"), workspace);
  // Include a rendering opportunity after the destination is visible.
  await page.evaluate(() => new Promise(resolve => globalThis.requestAnimationFrame(() => globalThis.requestAnimationFrame(resolve))));
  navigationTimings.push({ name, ms: Math.round(globalThis.performance.now() - start) });
}

async function assertClimateContextCards(page) {
  for (const [metric, route, id] of [["zone_id", "zone", "climateZone"], ["crop", "crop", "climateChoiceBank"], ["period", "period", "climateChoiceBank"]]) {
    await page.locator('#climateTools button:has([data-cl-value="' + metric + '"])').click();
    const dialog = page.locator("#climateQuickEdit");
    await dialog.waitFor({ state: "visible" });
    assert.equal(await dialog.getAttribute("data-navigation-key"), route);
    assert.equal(await dialog.locator(id === "climateZone" ? "input" : "[data-cl-bank-value]").first().isVisible(), true);
    await page.waitForFunction(() => document.querySelector("#climateQuickEdit").contains(document.activeElement));
    if (route !== "zone") assert.ok(await dialog.locator("button[data-cl-bank-value]").count() > 0);
    assert.equal(await page.locator("#climateDetailPanel").isVisible(), true);
    assert.equal(await page.locator("#climateV4").isVisible(), false);
    assert.ok(await dialog.evaluate(el => el.matches(":modal")));
    await page.keyboard.press("Escape");
    await page.locator("#climateQuickEdit").waitFor({ state: "hidden" });
  }
}

async function assertClimateMeasurementCards(page) {
  for (const key of ["air_temp_c", "rh_percent", "co2_ppm", "ppfd_umol_m2_s", "leaf_temp_c"]) {
    await page.locator('#climateTools [data-cl-action="' + key + '"]').click();
    const dialog = page.locator("#climateQuickEdit");
    await dialog.waitFor({ state: "visible" });
    await page.waitForFunction(key => document.activeElement?.getAttribute("aria-label") === key, key);
    await page.keyboard.press("Escape");
    await page.locator("#climateQuickEdit").waitFor({ state: "hidden" });
  }
}

async function assertNutritionDetailControls(page) {
  const panel = page.locator("#nutritionDetailPanel");
  const routes = [
    ["water", "#waterValuesTable"], ["ro", "#nutritionRoDraft"],
    ["formula", ".nutrition-formula-list"], ["fertilizer", "#solverAllowedFertilizers"],
    ["targets", "#solverTargetsTable"],
    ["prepAcid", '[data-acid-edit="chemical"]'],
    ["method", "#stockDeliveryMode"], ["output", "button"],
    ["history", "#solverHistoryCard"],
  ];
  // The retired temperature card now uses the real inlet control inside Water analysis.
  assert.equal(await page.locator('#nutritionOverview [data-nutrition-action="temperature"]').count(), 0);
  assert.equal(await page.locator('#nutritionOverview [data-nutrition-action="volume"],#nutritionOverview [data-nutrition-action="acid"]').count(), 0);
  await page.locator('#nutritionOverview [data-nutrition-action="method"]').click();
  await panel.locator("#stockDeliveryMode").waitFor({state:"visible"});
  assert.equal(await panel.getAttribute("data-navigation-key"),"method");
  await page.goBack();
  await panel.waitFor({state:"hidden"});
  for (const [key, selector] of routes) {
    await page.locator('#nutritionOverview [data-nutrition-action="' + key + '"]').first().click();
    await panel.waitFor({state:"visible"});
    assert.equal(await panel.getAttribute("data-navigation-key"), key);
    const control = panel.locator("#nutritionDetailBody " + selector).first();
    await control.waitFor({state:"visible"});
    assert.equal(await control.isVisible(), true, `Missing visible nutrition control for ${key}`);
    if (key === "water") {
      const temperature = panel.locator('[data-liquid-scope="carrier_temperature"][data-liquid-field="temperature_c"]');
      assert.equal(await temperature.count(), 1);
      assert.equal(await temperature.isVisible(), true);
      assert.equal(await temperature.isEnabled(), true);
    }
    if (key === "method") {
      assert.equal(await control.isEnabled(), true);
      const available = await control.locator("option").evaluateAll(options => options.filter(o => !o.hidden && !o.disabled).map(o => o.value));
      for (const value of ["direct", "ab", "multi"]) assert.ok(available.includes(value), `Missing preparation mode ${value}`);
      await control.selectOption("direct");
      assert.equal(await panel.locator("#nutritionVolumeDraft").isVisible(),true);
    }
    assert.equal(await page.locator("dialog[open]").count(), 0);
    if (key === "prepAcid") {
      const bank = panel.locator('select[data-acid-bank="preparation"]').first();
      const values = await bank.locator("option").evaluateAll(options => options.map(option => option.value));
      assert.deepEqual(values, ["", "HNO3", "H2SO4", "H3PO4"]);
      assert.equal(await panel.locator('[data-acid-chemical="irrigation"]').count(),0);
    }
    await page.goBack();
    await panel.waitFor({state:"hidden"});
  }
  for (const key of ["N_total", "P", "K", "Ca", "Mg", "S", "Fe", "Mn", "Zn", "Cu", "B", "Mo"]) {
    await page.locator('#nutritionOverview [data-target-element="' + key + '"]').click();
    await panel.locator("#nutritionTargetDraft").waitFor({state:"visible"});
    assert.equal(await panel.getAttribute("data-navigation-key"), "target-"+key);
    assert.equal(await panel.getAttribute("data-presentation"),"number");
    await page.goBack();
    await panel.waitFor({state:"hidden"});
  }
}

async function assertNutritionAndSoilRoutes(page, locale) {
  const nav = page.locator("#mobileAppNavigation");
  await measuredRoute(page, nav.locator('[data-dashboard-route="modules"]'), "modules", "#mobileModules", locale + ":nutrition:modules");
  await measuredRoute(page, page.locator('#mobileModules [data-dashboard-route="solver"]'), "nutrition", "#nutritionOverview", locale + ":nutrition:overview");
  await page.locator('#nutritionOverview [data-nutrition-action="history"]').click();
  const history = page.locator('#nutritionDetailPanel[data-navigation-key="history"]');
  await history.waitFor({ state: "visible" });
  assert.equal(await history.locator("#solverHistoryCard").isVisible(), true);
  await page.goBack();
  await page.locator("#nutritionDetailPanel").waitFor({ state: "hidden" });
  for (const key of ["cultivation", "substrates", "crop", "stage"]) {
    await page.locator('#nutritionOverview [data-nutrition-action="' + key + '"]').click();
    await page.locator("#nutritionDetailBody [data-choice-value]").first().waitFor();
    assert.equal(await page.locator("#nutritionDetailPanel").getAttribute("data-navigation-key"),key);
    await page.goBack();
    await page.locator("#nutritionDetailPanel").waitFor({state:"hidden"});
  }
  if (locale === "fa") {
    await assertNutritionDetailControls(page);
    await assertNutritionReportRoute(page);
  }
  await measuredRoute(page, nav.locator('[data-dashboard-route="modules"]'), "modules", "#mobileModules", locale + ":soil:modules");
  await measuredRoute(page, page.locator('#mobileModules [data-dashboard-route="soil"]'), "soil", "#soilTestDialog", locale + ":soil:overview");
  const soil = page.locator("#soilTestDialog");
  await soil.locator("#soilCalculate:not([disabled])").waitFor({ state: "attached" });
  await soil.locator('.sl-status [data-sl-go="reference"]').click();
  const bank = soil.locator("#soilBankPage");
  await bank.waitFor({ state: "visible" });
  assert.equal(await bank.locator(".sl-options button").count(), await soil.locator("#soilReference option:not([disabled])").count());
  assert.equal(await bank.getAttribute("data-navigation-key"), "soilReference");
  assert.equal(await page.locator("dialog[open]").count(), 0);
  await page.waitForFunction(() => document.querySelector("#soilBankPage").contains(document.activeElement));
  await page.keyboard.press("Escape");
  await bank.waitFor({ state: "hidden" });
  assert.equal(await soil.getAttribute("data-sl-page"), "overview");
  await soil.locator('.sl-status [data-sl-go="reference"]').click();
  await bank.waitFor();
  await bank.locator('input[type="search"]').focus();
  await page.keyboard.press("Escape");
  await bank.waitFor({state:"hidden"});
  assert.equal(await soil.getAttribute("data-sl-page"), "overview");
  await soil.locator('.sl-tabs [data-sl-go="analysis"]').click();
  await soil.locator("#soilAdvancedEntry").check();
  await soil.locator("#soilSampleName").fill("route-test");
  await soil.locator('#soilMeasurements input[aria-label="pH"]').fill("7");
  await soil.locator('.sl-tabs [data-sl-go="overview"]').click();
  const newSample = soil.locator('.sl-overview .sl-actions [data-sl-new="true"]');
  await newSample.waitFor({state:"visible"});
  await newSample.click();
  assert.equal(await soil.getAttribute("data-sl-page"), "analysis");
  assert.equal(await soil.locator("#soilSampleName").inputValue(), "");
  assert.equal(await soil.locator("#soilAdvancedEntry").isChecked(), false);
  assert.equal(await soil.locator('#soilMeasurements input[aria-label="pH"]').inputValue(), "");
  await soil.locator('.sl-tabs [data-sl-go="overview"]').click();
  await soil.locator('.sl-actions [data-sl-go="compare"]').click();
  assert.equal(await soil.locator("#soilSavedSample").isVisible(), true);
  assert.equal(await soil.locator("#soilCompareWith").isVisible(), true);
  assert.equal(await soil.locator("#soilSearch").isVisible(), true);
}

async function assertSharedNavigation(page, locale) {
  const nav = page.locator("#mobileAppNavigation");
  const header = page.locator("#mobileSharedHeader");
  const navRoutes = [
    ["home", "dashboard", "#homeDashboard"], ["modules", "modules", "#mobileModules"],
    ["map", "map", "#mobileAtlas"], ["solver", "nutrition", "#nutritionOverview"],
    ["climate", "climate", "#climateV4"],
  ];
  for (const [route, workspace, selector] of navRoutes) {
    await measuredRoute(page, nav.locator('[data-dashboard-route="' + route + '"]'), workspace, selector, locale + ":nav:" + route);
    assert.equal(await nav.locator('[aria-current="page"]').count(), 1);
    assert.equal(await nav.locator('[aria-current="page"]').getAttribute("data-dashboard-route"), route);
  }
  await measuredRoute(page, header.locator('[data-dashboard-route="settings"]'), "settings", "#mobileSettings", locale + ":header:settings");
  const settings = page.locator("#settingsOverview");
  for (const name of ["General", "Devices", "Connectivity", "System", "About"]) {
    await settings.locator('[data-tab="' + name + '"]').click();
    assert.equal(await settings.locator('[aria-selected="true"]').getAttribute("data-tab"), name);
    await settings.locator("#st-panel button").first().waitFor({ state: "visible" });
  }
  // Search remains a desktop home action; the approved mobile header contains reports, alerts and settings.
  const mobileViewport = page.viewportSize();
  await nav.locator('[data-dashboard-route="home"]').click();
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.locator("html[data-ui-layout=desktop]").waitFor({ state: "attached" });
  await measuredRoute(page, page.locator("#homeDashboard .home-v7-search"), "modules", "#dashboardSearch", locale + ":desktop:search");
  await page.locator("#dashboardSearch").fill("nonexistent-nutrilab-module-98765");
  await page.locator("#dashboardSearchEmpty").waitFor({ state: "visible" });
  assert.equal(await page.locator("#mobileModules .dash-module-card:visible").count(), 0);
  await page.locator("#dashboardSearch").fill("");
  assert.equal(await page.locator("#mobileModules .dash-module-card:visible").count(), modules.length);
  await page.setViewportSize(mobileViewport);
  await page.locator("html[data-ui-layout=mobile]").waitFor({ state: "attached" });
  await header.locator('[data-dashboard-route="alerts"]').click();
  await page.locator("#dashboardMenu[open] [data-dashboard-menu=alerts]").waitFor({ state: "visible" });
  await page.locator("#dashboardMenu form button").click();
  await page.locator("#dashboardMenu").waitFor({ state: "hidden" });
  await measuredRoute(page, header.locator('[data-dashboard-route="reports"]'), "reports", "#mobileReports", locale + ":header:reports");

  await measuredRoute(page, nav.locator('[data-dashboard-route="home"]'), "dashboard", "#homeDashboard", locale + ":home:climate");
  // Check the real home entry, not just the module card.
  await measuredRoute(page, page.locator('#homeV3 [data-home-climate-overview]'), "climate", "#climateV4", locale + ":home:climate-overview");
  assert.equal(await page.locator("#climateDetailPanel").isVisible(), false);
  await page.locator('#climateV4 [data-cl-action="readings"]').click();
  await page.locator("#climateDetailPanel").waitFor({ state: "visible" });
  await page.locator("#climateTools details").evaluate(el => { el.open = true; });
  await assertClimateContextCards(page);
  await assertClimateMeasurementCards(page);
  await page.locator('#climateTools [data-cl-action="light"]').first().click();
  const climateDialog = page.locator("#climateDetailPanel");
  await climateDialog.waitFor({ state: "visible" });
  assert.equal(await climateDialog.getAttribute("data-navigation-key"), "light");
  assert.equal(await climateDialog.locator("#climateFields").isVisible(), false);
  assert.equal(await climateDialog.locator("#climateLightPlanner").isVisible(), true);
  assert.equal(await climateDialog.locator("#climateHistory").isVisible(), false);
  assert.equal(await page.locator("dialog[open]").count(), 0);
  await page.keyboard.press("Escape");
  await climateDialog.waitFor({ state: "hidden" });
  await page.locator('#climateV4 [data-cl-action="readings"]').click();
  await page.locator("#climateTools details").evaluate(el => { el.open = true; });
  await page.locator('#climateTools [data-cl-action="ventilation"]').first().click();
  await climateDialog.waitFor({ state: "visible" });
  assert.equal(await climateDialog.getAttribute("data-navigation-key"), "ventilation");
  assert.equal(await climateDialog.locator("#climateVentPlanner").isVisible(), true);
  assert.equal(await climateDialog.locator("#climateLightPlanner").isVisible(), false);
  assert.ok((await climateDialog.locator("#climateTitle").innerText()).trim());
  await page.keyboard.press("Escape");
  await page.locator("#climateDetailPanel").waitFor({ state: "hidden" });
  await measuredRoute(page, nav.locator('[data-dashboard-route="home"]'), "dashboard", "#homeDashboard", locale + ":home:reading");
  await page.locator('#homeV3 .hv3-action[data-dashboard-route="climate"]').click();
  await climateDialog.waitFor({ state: "visible" });
  assert.equal(await climateDialog.getAttribute("data-navigation-key"), "context");
  await page.keyboard.press("Escape");
  await page.locator("#climateDetailPanel").waitFor({ state: "hidden" });

  await measuredRoute(page, nav.locator('[data-dashboard-route="map"]'), "map", "#mobileAtlas", locale + ":atlas:details");
  await page.locator("#mobileAtlas .atlas-pick-location").click();
  const picker = page.locator("#atlasMapFrame .atlas-location-picker");
  await picker.waitFor();
  const initialZoom=Number(await picker.getAttribute("data-zoom-level"));
  assert.ok(Number.isInteger(initialZoom)&&initialZoom>=1&&initialZoom<=19);
  const zoomIn=picker.locator(".atlas-location-actions button").first();
  const zoomOut=picker.locator(".atlas-location-actions button").nth(1);
  const atMax=initialZoom===19;
  await (atMax?zoomOut:zoomIn).click();
  const expectedZoom=initialZoom+(atMax?-1:1);
  assert.equal(Number(await picker.getAttribute("data-zoom-level")),expectedZoom);
  for (const layer of ["fcc","map","road","tcc"]) {
    await page.locator('#mobileAtlas [data-atlas-layer="'+layer+'"]').click();
    assert.equal(await picker.getAttribute("data-preview-layer"),layer);
    assert.equal(Number(await picker.getAttribute("data-zoom-level")),expectedZoom,"Layer switching must preserve camera zoom");
    assert.equal(await page.locator("#mobileAtlas [data-atlas-layer], #mobileAtlas button[data-preview-layer]").count(),4);
    assert.ok(await picker.locator("[data-atlas-picker-confirm]").evaluate(el=>el.offsetWidth>110 && el.scrollWidth<=el.clientWidth+1));
    assert.ok(await picker.locator(".atlas-location-tiles").evaluate(el=>{
      const rect=el.getBoundingClientRect();
      const tiles=[...el.querySelectorAll("img")].map(i=>i.getBoundingClientRect());
      return rect.height>150 && [rect.left+1,rect.right-1].every(x=>[rect.top+1,rect.bottom-1].every(y=>
        tiles.some(t=>t.left<=x && t.right>=x && t.top<=y && t.bottom>=y)));
    }));
  }
  await picker.locator("[data-atlas-picker-close]").click();
  await picker.waitFor({state:"hidden"});
  await page.locator('#mobileAtlas [data-atlas-target="add"]').first().click();
  const atlasDialog = page.locator("#landAssessmentDialog[open]");
  await atlasDialog.waitFor({ state: "visible" });
  assert.equal(await atlasDialog.locator("#landName").isVisible(), true);
  assert.equal(await atlasDialog.locator("#landLayer").isVisible(), false);
  assert.equal(await atlasDialog.evaluate(el => el.matches(":modal")), false);
  await atlasDialog.locator('[data-land-page="layers"]').click();
  assert.equal(await atlasDialog.locator("#landName").isVisible(), false);
  assert.equal(await atlasDialog.locator("#landLayer").isVisible(), true);
  assert.ok((await atlasDialog.locator(".workspace-detail-help").innerText()).trim());
  await page.keyboard.press("Escape");
  await page.locator("#landAssessmentDialog").waitFor({ state: "hidden" });
  await page.locator("#atlasMapFrame").waitFor({ state: "visible" });
  await measuredRoute(page, nav.locator('[data-dashboard-route="modules"]'), "modules", "#mobileModules", locale + ":industrial:modules");
  await measuredRoute(page, page.locator('#mobileModules [data-dashboard-route="solver"]'), "nutrition", "#nutritionOverview", locale + ":industrial:nutrition");
  await measuredRoute(page, page.locator("#nutritionIndustrial"), "stocks", "#industrialOverview", locale + ":industrial:overview");
  await page.locator('#industrialOverview [data-open="monitor"]').first().click();
  assert.equal(await page.locator("#industrialOverview").isVisible(), false);
  assert.equal(await page.locator("#stockSensorMonitor").isVisible(), true);
  assert.equal(await page.locator("#industrialStopDock").isVisible(), true);
  await page.locator("#industrialOverviewBack").click();
  assert.equal(await page.locator("#industrialOverview").isVisible(), true);

  await assertNutritionAndSoilRoutes(page, locale);
  const reports = header.locator('[data-dashboard-route="reports"]');
  await reports.click();
  const reportPage=page.locator("#mobileReports");
  await reportPage.waitFor({state:"visible"});
  assert.equal(await reportPage.locator(".dash-module-card").count(),6);
  assert.equal(await reportPage.locator(".report-hero-art").getAttribute("viewBox"),"0 0 1920 1080");
  assert.equal(await reportPage.locator(".report-hero-art image, .report-hero-art foreignObject").count(),0);
  assert.equal(await reportPage.locator(".rail-history #solverHistoryCard").count(),1);
  assert.equal(await nav.locator('[data-dashboard-route="map"] use').getAttribute("href"),"#home-satellite");
  assert.equal(await page.locator("meta[name=theme-color]").getAttribute("content"),"#0E1512");
  const cards = [
    ["water-lab", "water-lab", '#waterLab[data-active-water-tab="history"]'],
    ["tissue", "tissue", '#plantTissueDialog[data-tm-tab="history"]'],
    ["soil", "soil", "#soilTestDialog"],
    ["map", "map", "#mobileAtlas"],
    ["solver", "nutrition", '#nutritionDetailPanel[data-navigation-key="history"]'],
  ];
  for (const [route, workspace, selector] of cards) {
    await measuredRoute(page, reports, "reports", "#mobileReports", locale + ":reports");
    await measuredRoute(page, page.locator('#mobileReports [data-dashboard-route="' + route + '"]'), workspace, selector, locale + ":report:" + route);
  }
  await measuredRoute(page, reports, "reports", "#mobileReports", locale + ":reports");
  await page.locator('#mobileReports [data-dashboard-route="climate"]').click();
  await page.locator("#climateDetailPanel").waitFor({ state: "visible" });
  assert.equal(await page.locator("#climateDetailPanel").getAttribute("data-navigation-key"), "history");
  assert.equal(await page.locator("#climateHistory").isVisible(), true);
  await page.keyboard.press("Escape");
  await page.locator("#climateDetailPanel").waitFor({ state: "hidden" });
}

async function assertLocalizedModuleSurfaces(page, locale, width, top, bottom) {
  await page.setViewportSize({ width, height: 844 });
  await page.evaluate(async ({ locale, top, bottom }) => {
    const { setLocale } = await import("/i18n/runtime.js");
    setLocale(locale, { persist: false });
    document.documentElement.style.setProperty("--safe-area-inset-top", `${top}px`);
    document.documentElement.style.setProperty("--safe-area-inset-bottom", `${bottom}px`);
    await document.fonts.ready;
  }, { locale, top, bottom });
  const shell = page.locator(".app-shell");
  const nav = page.locator("#mobileAppNavigation");
  assert.deepEqual(await nav.locator("button").evaluateAll(controls => controls.map(button => button.dataset.dashboardRoute)),
    ["home", "modules", "map", "solver", "climate"]);
  const modulesLink = nav.locator('[data-dashboard-route="modules"]');
  await modulesLink.click();
  const baseline = await assertSharedSurface(page, top, bottom);
  const catalogue = page.locator("#mobileModules");
  assert.equal(await catalogue.locator(".mobile-tab-description,.mobile-module-status,.mobile-module-quick").count(), 0);
  assert.equal(await catalogue.locator(".dash-module-card:visible").count(), modules.length);
  const art = await catalogue.locator(".dash-module-card > svg.module-art").evaluateAll(nodes => nodes.map(node => ({
    viewBox: node.getAttribute("viewBox"),
    raster: node.querySelectorAll("image, foreignObject").length,
    visible: node.getBoundingClientRect().height > 0,
  })));
  assert.equal(art.length, modules.length);
  assert.ok(art.every(item => item.viewBox === "0 0 1920 1080" && item.raster === 0 && item.visible));
  assert.equal(await catalogue.locator(".dash-module-card img").count(), 0);
  const heights = await catalogue.locator(".dash-module-card").evaluateAll(cards => cards.map(card => card.getBoundingClientRect().height));
  assert.ok(heights.every(height => height >= 109), JSON.stringify(heights));
  await shell.evaluate(node => node.scrollTo({ top: node.scrollHeight, behavior: "instant" }));
  const lastCard = await catalogue.locator(".dash-module-card").last().boundingBox();
  assert.ok(lastCard && lastCard.y+lastCard.height <= baseline.footer.y+1, "Last module must scroll above bottom navigation");
  for (const [route, workspace, selector] of workspaces) {
    if (route === "stocks") {
      await catalogue.locator('[data-dashboard-route="solver"]').click();
      await page.locator("#nutritionIndustrial").waitFor();
      assert.equal(await page.locator("#nutritionIndustrial > svg.module-art").getAttribute("viewBox"), "0 0 1920 1080");
      assert.equal(await page.locator("#nutritionIndustrial :is(image,foreignObject,img)").count(), 0);
    }
    const card = route === "stocks" ? page.locator("#nutritionIndustrial")
      : page.locator(`#mobileModules .dash-module-card[data-dashboard-route="${route}"]`);
    await visibleTitleMatchesLocale(card);
    await measuredRoute(page, card, workspace, selector, locale + ":module:" + route);
    await assertSharedSurface(page, top, bottom, baseline);
    const captionIssues = await page.locator(selector).evaluate((root, lang) => {
      const issues = [];
      for (const node of root.querySelectorAll("button, h2, h3, label, [role=status], [data-i18n]")) {
        if (!node.getClientRects().length || node.closest("[hidden], [aria-hidden=true], svg, .table-scroll, .summary-scroll, table") || node.childElementCount) continue;
        const value = node.textContent.trim();
        if (!value) continue;
        const rect = node.getBoundingClientRect();
        if (rect.width <= 1 || rect.height <= 1) continue;
        const range = document.createRange();
        range.selectNodeContents(node);
        const textRect = range.getBoundingClientRect();
        if (node.clientWidth > 0 && (textRect.left < rect.left - 2 || textRect.right > rect.right + 2 || textRect.bottom > rect.bottom + 2 || textRect.top < rect.top - 2)) {
          issues.push({ kind: "caption-outside-box", id: node.id || node.className || node.tagName, text: value.slice(0, 100) });
        }
        if (lang === "en" && node.hasAttribute("data-i18n") && /[\u0600-\u06ff]/u.test(value)) {
          issues.push({ kind: "persian-localized-caption", id: node.dataset.i18n, text: value.slice(0, 100) });
        }
      }
      return issues;
    }, locale);
    // Record exact evidence for review; real user labels and scroll regions
    // must not be auto-rewritten based only on a bounding-box heuristic.
    console.log("MODULE_CAPTION_AUDIT", JSON.stringify({ workspace, locale, issues: captionIssues }));
    assert.equal(await page.locator(".app-rail").isVisible(), false, workspace);
    assert.equal(await page.locator("#workspaceBack").isVisible(),false,workspace+" native back only");
    assert.equal(await page.locator("#solverMode").isVisible(), false);
    await shell.evaluate(node => node.scrollTo({ top: node.scrollHeight, behavior: "instant" }));
    assert.equal(await shell.getAttribute("data-workspace"), workspace, "Scrolling changed the workspace");
    for (const [, other, inactive] of workspaces) {
      if (workspace !== other) assert.equal(await page.locator(inactive).isVisible(), false, `${inactive} in ${workspace}`);
    }
    await modulesLink.click();
    await page.locator("#mobileModules").waitFor();
  }
}

(async () => {
  const fallback = ["/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(file => fs.existsSync(file));
  const browser = await chromium.launch({ headless: true, executablePath: process.env.HORTICALC_BROWSER_PATH || fallback });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    let releasePreferences;
    const preferenceGate = new Promise(resolve => { releasePreferences = resolve; });
    await page.route("**/preferences", async route => {
      if (route.request().method() === "GET") await preferenceGate;
      await route.continue();
    });
    await page.goto(process.env.HORTICALC_TEST_URL, { waitUntil: "domcontentloaded" });
    await page.locator(".app-shell:not([inert])").waitFor({ state: "visible" });
    const interactiveMs = await page.evaluate(() => Math.round(globalThis.performance.now()));
    try {
      await page.locator('#mobileAppNavigation [data-dashboard-route="modules"]').click();
      await page.locator("#mobileModules").waitFor({state:"visible"});
      assert.equal(await page.locator("#apiStatus").getAttribute("data-state"),"loading");
      await page.locator('#mobileModules [data-dashboard-route="water-lab"]').click();
      assert.equal(await page.locator(".app-shell").getAttribute("data-workspace"),"modules");
    } finally { releasePreferences(); }
    await page.locator('#apiStatus[data-state="ready"]').waitFor({ state: "attached" });
    await page.locator("#waterLab").waitFor({state:"visible"});
    assert.equal(await page.locator(".app-shell").getAttribute("data-workspace"),"water-lab");
    await page.unroute("**/preferences");
    const engineReadyMs = await page.evaluate(() => Math.round(globalThis.performance.now()));
    for (const args of viewportCases) {
      await assertLocalizedModuleSurfaces(page, ...args);
      if (["fa", "en"].includes(args[0])) await assertSharedNavigation(page, args[0]);
    }
    const sorted = navigationTimings.map(row => row.ms).sort((a, b) => a - b);
    console.log("UI_PERFORMANCE", JSON.stringify({
      environment: "Playwright HTTP browser; timings include automation and rendering waits",
      interactive_ms: interactiveMs, ready_ms: engineReadyMs,
      navigation_count: sorted.length,
      navigation_p50_ms: sorted[Math.ceil(sorted.length * 0.5) - 1],
      navigation_p95_ms: sorted[Math.ceil(sorted.length * 0.95) - 1],
      navigation_max_ms: sorted[sorted.length - 1],
      slowest: [...navigationTimings].sort((a, b) => b.ms - a.ms).slice(0, 10),
    }));
    assert.deepEqual(errors, []);
    console.log("MOBILE_MODULE_SURFACES_PASS 48 routes across six locales");
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
