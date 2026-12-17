const assert = require("node:assert/strict");

async function assertSettingsOverview(page) {
  const settingsOverview = page.locator("#settingsOverview");
  await settingsOverview.waitFor();
  assert.equal(await settingsOverview.locator('[role="tab"]').count(), 5);
  const palette = await settingsOverview.evaluate(node => {
    const read = el => globalThis.getComputedStyle(el);
    const root = read(document.documentElement);
    const probe = document.createElement("span");
    probe.style.color = root.getPropertyValue("--ag-background");
    node.append(probe);
    const expected = read(probe).color;
    probe.remove();
    return { expected, background: read(document.querySelector("#mobileSettings")).backgroundColor,
      direction: read(node).direction, mobile: document.documentElement.dataset.uiLayout === "mobile",
      header: read(document.querySelector("#mobileSharedHeader")).backgroundColor,
      navigation: read(document.querySelector("#mobileAppNavigation")).backgroundColor };
  });
  assert.equal(palette.background, palette.expected);
  assert.equal(palette.direction, "ltr");
  if (palette.mobile) {
    assert.equal(palette.header, palette.expected);
    assert.equal(palette.navigation, palette.expected);
  }
  assert.equal(await page.locator("#mobileSettings > .rail-settings").isVisible(), false);
  assert.equal(await page.locator("#languageSelect").count(), 1);
  for (const [tab, control] of [["Devices", "equipment"], ["Connectivity", "network"], ["System", "history"], ["About", "version"], ["General", "units"]]) {
    await settingsOverview.locator('[data-tab="' + tab + '"]').click();
    assert.equal(await settingsOverview.locator('[data-tab="' + tab + '"]').getAttribute("aria-selected"), "true");
    await settingsOverview.locator('[data-open="' + control + '"]').first().waitFor();
    assert.equal(await settingsOverview.locator("#st-panel .card").first().evaluate(node => globalThis.getComputedStyle(node).colorScheme), "dark");
  }
  await settingsOverview.locator('[data-tab="Connectivity"]').click();
  const network = settingsOverview.locator("#st-network");
  assert.match(await network.innerText(), /network connection/);
  const context = page.context();
  try {
    await context.setOffline(true);
    await network.filter({ hasText: /offline/ }).waitFor();
    await settingsOverview.locator('[data-open="network"]').click();
    await page.locator("#settingsActionDialog[open] .settings-action-body").filter({ hasText: /offline/ }).waitFor();
    await context.setOffline(false);
    await page.locator("#settingsActionDialog[open] .settings-action-body").filter({ hasText: /network connection/ }).waitFor();
    const provider = "https://titiler.terrascope.be/wms?SERVICE=WMS&REQUEST=GetCapabilities";
    const modal = page.locator("#settingsActionDialog");
    await page.route(provider, route => route.fulfill({ contentType: "text/xml", body: "<WMS_Capabilities/>" }));
    try {
      await modal.getByRole("button", { name: "Check satellite service" }).click();
      await modal.getByRole("status").filter({ hasText: "Satellite service responded." }).waitFor();
    } finally {
      await page.unroute(provider);
    }
    await page.locator("#settingsActionDialog > button").click();
  } finally {
    await context.setOffline(false);
  }
  await settingsOverview.locator('[data-tab="General"]').click();
  await settingsOverview.locator('[data-open="backup"]').click();
  await page.locator("#settingsActionDialog[open]").waitFor();
  assert.match(await page.locator("#settingsActionDialog").innerText(), /preferences only/);
  await page.locator("#settingsActionDialog > button").click();
  await settingsOverview.locator('[data-open="diagnostics"]').click();
  await page.locator("#settingsActionDialog[open]").waitFor();
  await page.locator("#settingsActionDialog .settings-action-body").filter({ hasText: /API: ok/ }).waitFor();
  await page.locator("#settingsActionDialog > button").click();
  for (const [key, id] of [["theme", "themeSelect"], ["scale", "uiScaleSelect"], ["units", "configVolumeUnit"], ["batch", "configLiters"], ["history", "solverHistoryLimit"]]) {
    const trigger = settingsOverview.locator('[data-open="' + key + '"]').first();
    await trigger.click();
    await page.locator("#mobileSettings[data-preference-detail='" + key + "'] #" + id).waitFor();
    assert.equal(await settingsOverview.isVisible(), false);
    assert.equal(await page.locator("#mobileSettings #languageSelect").isVisible(), false);
    if (key === "units") {
      await page.locator("#mobileSettings #configSolidDoseUnit").waitFor();
      await page.locator("#mobileSettings #configLiquidDoseUnit").waitFor();
    }
    await page.goBack();
    await settingsOverview.waitFor();
    assert.equal(await page.locator("#mobileSettings > .rail-settings").isVisible(), false);
  }
  await settingsOverview.locator('[data-open="language"]').click();
  await page.locator("#mobileSettings #languageSelect").waitFor();
  assert.equal(await page.locator("#mobileSettings #languageSelect").evaluate(node => node === document.activeElement), true);
  assert.equal(await page.locator("#mobileSettings #themeSelect").isVisible(), false);
}

async function assertSettingsLocaleRoundTrip(page) {
  await page.locator("#mobileSettings #languageSelect").selectOption("fa");
  await page.locator("html[lang=fa]").waitFor({ state: "attached" });
  await page.locator("#settingsOverview").waitFor();
  assert.equal(await page.locator("#mobileSettings > .rail-settings").isVisible(), false);
  await page.locator('#settingsOverview [data-open="language"]').click();
  await page.locator("#mobileSettings #languageSelect").selectOption("en");
  await page.locator("html[lang=en]").waitFor({ state: "attached" });
  await page.locator("#settingsOverview").waitFor();
}

module.exports = { assertSettingsOverview, assertSettingsLocaleRoundTrip };
