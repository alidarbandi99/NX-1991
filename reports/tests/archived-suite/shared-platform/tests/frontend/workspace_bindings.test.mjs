import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { translate, translationCoverage, clearMissingTranslationKeys, missingTranslationKeys } from "../../frontend/i18n/runtime.js";
const readFragment = (path) => readFileSync(new URL("../../frontend/" + path, import.meta.url), "utf8");
const html = readFragment("index.html");
// Owner workspaces load lazily from their own fragments; the shell page alone no longer holds them.
const ownerFragments = ["atlas", "climate", "dashboard", "industrial", "nutrition", "settings", "soil", "tissue", "water"]
  .map((owner) => readFragment("app/" + owner + "/workspace.html"));
const allHtml = [html, ...ownerFragments].join("\n");

test("all six locales resolve explicit HTML translation bindings", () => {
  const keys = new Set(Array.from(html.matchAll(/\bdata-i18n(?:-placeholder|-aria-label|-title)?="([^"]+)"/g), match => match[1]));
  clearMissingTranslationKeys();
  for (const locale of ["en", "fa", "de", "es", "nl", "zh"]) {
    for (const key of keys) {
      const value = translate(locale, key);
      assert.equal(typeof value, "string", locale + ": " + key);
      assert.ok(value.trim(), locale + ": " + key);
    }
  }
  assert.deepEqual(missingTranslationKeys(), []);
});

test("one language form and unique workspace anchors survive layout changes", () => {
  const ids = Array.from(allHtml.matchAll(/\bid="([^"]+)"/g), match => match[1]);
  const unique = new Set(ids);
  assert.equal(unique.size, ids.length);
  assert.ok(unique.has("languageSelect"));
  assert.ok(!unique.has("dashboardLanguage"));
  assert.ok(!unique.has("desktopModuleSearch"));
  for (const match of allHtml.matchAll(/data-workspace-jump="([^"]+)"/g)) assert.ok(unique.has(match[1]), match[1]);
  for (const id of ["waterLab", "soilTestDialog", "plantTissueDialog", "climateDetailPanel", "calculatorMode", "solverMode", "mobileModules", "mobileSettings", "mobileReports"]) assert.ok(unique.has(id), id);
});

test("water laboratory workspace and report captions use all six shared catalogs", () => {
  const source = readFileSync(new URL("../../frontend/app/water/water_lab.js", import.meta.url), "utf8");
  assert.ok(!source.includes("const texts ="));
  assert.ok(!source.includes("ui("));
  const keys = ["waterLab.workspace.overview","waterLab.workspace.analysis","waterLab.workspace.ions","waterLab.workspace.charts","waterLab.workspace.history","waterLab.workspace.newTest","waterLab.workspace.compare","waterLab.workspace.viewReport","waterLab.workspace.source","waterLab.workspace.date","waterLab.workspace.compareWith","waterLab.workspace.pdf","waterLab.workspace.samples","waterLab.workspace.sources","waterLab.workspace.avgEC","waterLab.workspace.avgPH","waterLab.workspace.missing","waterLab.workspace.bounded","waterLab.workspace.exact","waterLab.workspace.not_applicable","waterLab.workspace.outside_domain","waterLab.workspace.iwqi","waterLab.workspace.ussl","waterLab.workspace.ionsTitle","waterLab.workspace.balance","waterLab.workspace.indices","waterLab.workspace.clogging","waterLab.workspace.missingFields","waterLab.workspace.sample","waterLab.workspace.difference","waterLab.workspace.recommendation","waterLab.workspace.salinityAdvice","waterLab.workspace.sodiumAdvice","waterLab.workspace.clogAdvice","waterLab.workspace.traceAdvice","waterLab.workspace.hydroAdvice","waterLab.workspace.independent","waterLab.workspace.noSample","waterLab.workspace.basic","waterLab.workspace.cation","waterLab.workspace.anion","waterLab.workspace.hardness","waterLab.workspace.micro","waterLab.workspace.other","waterLab.workspace.sourceUnknown","waterLab.workspace.noCompare","waterLab.workspace.pdfError","waterLab.workspace.report","waterLab.workspace.NR","waterLab.workspace.LR","waterLab.workspace.MR","waterLab.workspace.HR","waterLab.workspace.SR","waterLab.workspace.magnesium_hazard_percent","waterLab.workspace.kelly_ratio","waterLab.workspace.sodium_percent_including_K","waterLab.workspace.carbonate_alkalinity_as_CaCO3","waterLab.workspace.reported_alkalinity_as_CaCO3","waterLab.workspace.KH_as_CaCO3","waterLab.workspace.piper","waterLab.workspace.stiff","waterLab.workspace.usslGraph","waterLab.workspace.H2S","waterLab.workspace.bacteria","waterLab.caption.samplesShort","waterLab.caption.sourcesShort","waterLab.caption.avgEcShort","waterLab.caption.avgPhShort","waterLab.caption.about","waterLab.caption.qualityTitle","waterLab.caption.qualityNote","waterLab.caption.classificationTitle","waterLab.caption.usslNote","waterLab.caption.saltHazard","waterLab.caption.sodiumHazard","waterLab.caption.low","waterLab.caption.medium","waterLab.caption.high","waterLab.caption.veryHigh","waterLab.caption.mainIons","waterLab.caption.stiffTitle","waterLab.caption.missingIonNote","waterLab.caption.alkalinity","waterLab.caption.sampleInfo","waterLab.caption.sampleId","waterLab.caption.intendedUse","waterLab.caption.evidenceRanges","waterLab.caption.keyAnalytes","waterLab.caption.hydroDiagrams","waterLab.caption.allEvidence","waterLab.caption.allRisks","waterLab.caption.openCharts","waterLab.caption.alkalineAdvice","waterLab.caption.reviewAcidity","waterLab.caption.managementTarget","waterLab.caption.caution","waterLab.caption.alkaline","waterLab.caption.labSettings","waterLab.caption.analyze","waterLab.caption.saveSample","waterLab.caption.print","waterLab.caption.searchSamples","waterLab.caption.measuredTrend","waterLab.caption.ionsMg","waterLab.caption.sourceNeeded","waterLab.caption.measuredValue","waterLab.caption.trendNote","waterLab.caption.noSavedSamples","waterLab.caption.phGuidance","waterLab.caption.phOptimal","waterLab.caption.phCaution","waterLab.caption.phAlkaline","waterLab.caption.phNote","waterLab.caption.phEnter","waterLab.caption.phTarget","waterLab.caption.phAlkalineAdvice","waterLab.caption.outsideScale","waterLab.caption.subtitle","waterLab.caption.newWaterTest","waterLab.caption.compareSamples","waterLab.caption.firstSample","waterLab.caption.scientificReport","waterLab.caption.viewReport","waterLab.caption.defaultUse","waterLab.caption.precision","waterLab.caption.saveSettings"];
  clearMissingTranslationKeys();
  for (const locale of ["en", "fa", "de", "es", "nl", "zh"]) {
    for (const key of keys) assert.ok(translate(locale, key).trim(), locale + ": " + key);
  }
  assert.deepEqual(missingTranslationKeys(), []);
});

test("complete shared translation catalogs contain nonblank messages for every reference key", () => {
  for (const locale of ["en", "fa", "de", "es", "nl", "zh"]) {
    const coverage = translationCoverage(locale);
    assert.ok(coverage.total > 0, locale);
    assert.deepEqual(coverage.missing, [], locale + ": missing or blank messages");
    assert.equal(coverage.translated, coverage.total, locale);
  }
});
