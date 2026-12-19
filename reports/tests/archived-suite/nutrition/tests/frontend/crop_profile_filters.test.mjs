import assert from "node:assert/strict";
import test from "node:test";
import { existsSync } from "node:fs";
import metadata from "../../frontend/app/nutrition/crop_profile_metadata.js";
import { filterCropProfiles, cropFilterValues } from "../../frontend/app/nutrition/crop_profile_filters.js";

const profiles = Object.keys(metadata).map(filename => ({ filename, deletable: false }));
test("classification only references real shipped profiles; custom profiles remain available", () => {
  for (const profile of profiles) {
    assert.ok(existsSync(new URL("../../data/nutrient_solutions/" + profile.filename, import.meta.url)), profile.filename);
  }
  const custom = { filename: "custom.yml", deletable: true };
  assert.equal(filterCropProfiles([...profiles, custom], {}).length, profiles.length + 1);
  assert.equal(filterCropProfiles([custom], { cultivation: "soil" }).length, 0);
});
test("soil pepper filters to existing Yara target", () => {
  assert.deepEqual(filterCropProfiles(profiles, { cultivation: "soil", substrates: "soil", crop: "pepper", stage: "base" }).map(p => p.filename),
    ["AGR001_Yara2026_p53_Base.yml"]);
});
test("rockwool tomato stage selects actual UF profile and coir is not invented", () => {
  assert.deepEqual(filterCropProfiles(profiles, { cultivation: "hydro", substrates: "rockwool", crop: "tomato", stage: "cluster2" }).map(p => p.filename),
    ["AGR001_UF_HS796_TOMATO_02.yml"]);
  assert.deepEqual(cropFilterValues(profiles, { cultivation: "hydro", substrates: "coir" }, "crop"), ["chrysanthemum", "pepper", "watermelon"]);
  assert.deepEqual(cropFilterValues(profiles, { cultivation: "soil" }, "substrates"), ["soil"]);
});

test("stage choice bank does not fabricate unsupported soil formulas", async () => {
 const {availableStageChoices}=await import("../../frontend/app/nutrition/crop_profile_filters.js");
 assert.ok(availableStageChoices(profiles).includes("flowering"));
 assert.deepEqual(filterCropProfiles(profiles,{cultivation:"soil",crop:"pepper",stage:"flowering"}),[]);
});


test("water culture exposes only documented water, DWC and NFT profiles", () => {
  const matched = filterCropProfiles(profiles, { cultivation: "water" });
  assert.ok(matched.length > 0);
  for (const { filename } of matched) {
    assert.ok(metadata[filename].substrates.some(value => ["water", "dwc", "nft"].includes(value)));
  }
  assert.ok(matched.some(({ filename }) => filename === "AGR001_CORNELL_CEA2013_LETTUCE_DWC_01.yml"));
  const substrates = cropFilterValues(profiles, { cultivation: "water" }, "substrates");
  assert.ok(substrates.length > 0);
  assert.ok(substrates.every(value => ["water", "dwc", "nft"].includes(value)));
  assert.deepEqual(filterCropProfiles(profiles, { cultivation: "water", substrates: "rockwool" }), []);
  assert.deepEqual(cropFilterValues(profiles, { cultivation: "aeroponic" }, "substrates"), []);
});

test("unsupported cultivation and growth choices never fabricate matching formulas", async () => {
  const { cultivationChoices, growthChoices, cultivationOrStageLabel } = await import("../../frontend/app/nutrition/crop_profile_filters.js");
  for (const value of ["aeroponic", "aquaponic"]) {
    assert.ok(cultivationChoices.includes(value));
    assert.deepEqual(filterCropProfiles(profiles, { cultivation: value }), []);
  }
  assert.ok(growthChoices.includes("fruiting"));
  assert.deepEqual(filterCropProfiles(profiles, { cultivation: "soil", stage: "fruiting" }), []);
  for (const locale of ["en", "fa", "de", "es", "nl", "zh"]) {
    for (const value of cultivationChoices) assert.ok(!cultivationOrStageLabel(value, "cultivation", key => key, locale).startsWith("cropFilter."));
  }
});

test("perlite and cocopeat is selectable as a distinct hydroponic medium without invented formulas", async () => {
  const { availableSubstrateChoices, cultivationOrStageLabel } = await import("../../frontend/app/nutrition/crop_profile_filters.js");
  const choices = availableSubstrateChoices(profiles, { cultivation: "hydro" });
  for (const value of ["coir", "perlite", "organic", "inert", "coirPerlite"]) assert.ok(choices.includes(value), value);
  assert.equal(choices.filter(value => value === "coirPerlite").length, 1);
  assert.ok(availableSubstrateChoices([], { cultivation: "hydro" }).includes("coirPerlite"));
  assert.ok(availableSubstrateChoices(profiles, {}).includes("coirPerlite"));
  for (const cultivation of ["soil", "water", "aeroponic", "aquaponic"]) {
    assert.ok(!availableSubstrateChoices(profiles, { cultivation }).includes("coirPerlite"));
  }
  for (const crop of ["pepper", "tomato", "cucumber"]) {
    assert.deepEqual(filterCropProfiles(profiles, { cultivation: "hydro", substrates: "coirPerlite", crop }), []);
  }
  assert.equal(cultivationOrStageLabel("coirPerlite", "substrates", key => key, "fa"), "پرلیت و کوکوپیت");
  for (const locale of ["en", "fa", "de", "es", "nl", "zh"]) {
    assert.ok(!cultivationOrStageLabel("coirPerlite", "substrates", key => key, locale).startsWith("cropFilter."));
  }
});
