import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolvePresentation, installPresentation, syncViewportChrome, usesMobileChrome } from "../../frontend/app/platform_layout.js";
import { supportedLocales, translationCoverage, translate } from "../../frontend/i18n/runtime.js";

test("native presentation is mobile regardless of viewport; browsers are responsive", () => {
  for (const platform of ["android", "ios"]) {
    for (const narrow of [false, true]) {
      assert.deepEqual(resolvePresentation(platform, narrow), { platform, layout: "mobile" });
    }
  }
  assert.deepEqual(resolvePresentation("web", false), { platform: "web", layout: "desktop" });
  assert.deepEqual(resolvePresentation("web", true), { platform: "web", layout: "mobile" });
});

test("viewport changes update browser layout without changing native platform or locale", () => {
  let listener;
  const root = { dataset: {}, lang: "fa", dir: "rtl" };
  const mq = { matches: false, addEventListener(_name, fn) { listener = fn; },
    removeEventListener(_name, fn) { assert.equal(fn, listener); listener = null; } };
  const host = { document: { documentElement: root }, matchMedia: () => mq };
  const dispose = installPresentation(host);
  assert.equal(root.dataset.uiLayout, "desktop");
  mq.matches = true;
  listener();
  assert.equal(root.dataset.uiLayout, "mobile");
  assert.equal(root.lang, "fa");
  assert.equal(root.dir, "rtl");
  dispose();
  assert.equal(listener, null);
});

test("six catalogs include every shared dashboard translation and HTML binding", () => {
  assert.deepEqual([...supportedLocales].sort(), ["de", "en", "es", "fa", "nl", "zh"]);
  const html = readFileSync(new URL("../../frontend/index.html", import.meta.url), "utf8");
  const keys = new Set([...html.matchAll(/data-i18n(?:-placeholder|-aria-label|-title)?="([^"]+)"/g)].map(match => match[1]));
  for (const locale of supportedLocales) {
    const coverage = translationCoverage(locale);
    assert.deepEqual(coverage.missing.filter(key => key.startsWith("home.") || keys.has(key)), [], locale);
    for (const key of keys) {
      const value = translate(locale, key);
      assert.ok(typeof value === "string" && value.trim() && value !== key, locale + ": " + key);
    }
  }
});

test("native and web chrome share the canonical safe-area owner", () => {
  const color = {}, scheme = {};
  const doc = { documentElement: { dataset: { uiLayout: "mobile" } }, querySelector: key => key.includes("theme-color") ? color : scheme };
  const palette = { getPropertyValue: key => key === "--ag-background" ? "#0E1512" : "dark" };
  syncViewportChrome(doc, palette);
  assert.equal(color.content, "#0E1512");
  assert.equal(scheme.content, "dark");
  syncViewportChrome(doc, undefined);
  assert.equal(color.content, "#0E1512");
  doc.documentElement.dataset.uiLayout = "desktop";
  syncViewportChrome(doc, palette);
  assert.equal(color.content, "#0E1512");
  assert.equal(scheme.content, "dark");
  const config = JSON.parse(readFileSync(new URL("../../assets/native/capacitor.config.json", import.meta.url), "utf8"));
  const css = readFileSync(new URL("../../frontend/styles/mobile-shell.css", import.meta.url), "utf8");
  assert.equal(config.ios.contentInset, "never");
  assert.equal(config.plugins.SystemBars.insetsHandling, "css");
  assert.equal(config.plugins.SystemBars.hidden, false);
  assert.equal(config.plugins.SystemBars.style, "DARK");
  for (const side of ["top", "right", "bottom", "left"]) {
    assert.ok(css.includes(`--shell-safe-${side}: var(--safe-area-inset-${side}, env(safe-area-inset-${side}, 0px))`));
  }
});

test("Every workspace uses the same canonical mobile chrome",()=>{
  const color={},scheme={},workspace={dataset:{workspace:"map"}};
  const doc={documentElement:{dataset:{uiLayout:"mobile"}},querySelector:key=>key.includes("theme-color")?color:key.includes("color-scheme")?scheme:workspace};
  const palette={getPropertyValue:key=>key==="--ag-background"?"#0E1512":"#fffefa"};
  assert.equal(usesMobileChrome(doc),true);
  syncViewportChrome(doc,palette);assert.equal(color.content,"#0E1512");assert.equal(scheme.content,"dark");
  workspace.dataset.workspace="nutrition";
  assert.equal(usesMobileChrome(doc),true);
  syncViewportChrome(doc,palette);assert.equal(color.content,"#0E1512");assert.equal(scheme.content,"dark");
  workspace.dataset.workspace="modules";
  assert.equal(usesMobileChrome(doc),true);
  syncViewportChrome(doc,palette);assert.equal(color.content,"#0E1512");assert.equal(scheme.content,"dark");
  workspace.dataset.workspace="reports";
  assert.equal(usesMobileChrome(doc),true);
  syncViewportChrome(doc,palette);assert.equal(color.content,"#0E1512");assert.equal(scheme.content,"dark");
  workspace.dataset.workspace="dashboard";
  assert.equal(usesMobileChrome(doc),true);
  syncViewportChrome(doc,palette);assert.equal(color.content,"#0E1512");assert.equal(scheme.content,"dark");
  workspace.dataset.workspace="settings";
  assert.equal(usesMobileChrome(doc),true);
  syncViewportChrome(doc,palette);assert.equal(color.content,"#0E1512");assert.equal(scheme.content,"dark");
  workspace.dataset.workspace="soil";
  assert.equal(usesMobileChrome(doc),true);
  syncViewportChrome(doc,palette);assert.equal(color.content,"#0E1512");assert.equal(scheme.content,"dark");
  workspace.dataset.workspace="water-lab";
  assert.equal(usesMobileChrome(doc),true);
  syncViewportChrome(doc,palette);assert.equal(color.content,"#0E1512");assert.equal(scheme.content,"dark");
  workspace.dataset.workspace="tissue";
  assert.equal(usesMobileChrome(doc),true);
  syncViewportChrome(doc,palette);assert.equal(color.content,"#0E1512");assert.equal(scheme.content,"dark");
  workspace.dataset.workspace="climate";
  assert.equal(usesMobileChrome(doc),true);
  syncViewportChrome(doc,palette);assert.equal(color.content,"#0E1512");assert.equal(scheme.content,"dark");
  workspace.dataset.workspace="stocks";
  assert.equal(usesMobileChrome(doc),true);
  syncViewportChrome(doc,palette);assert.equal(color.content,"#0E1512");assert.equal(scheme.content,"dark");
  for (const mode of ["calculator","solver","water","editor","fertilizers"]) {
    workspace.dataset.workspace=mode;
    assert.equal(usesMobileChrome(doc),true);
    syncViewportChrome(doc,palette);
    assert.equal(color.content,"#0E1512");
    assert.equal(scheme.content,"dark");
  }
});
