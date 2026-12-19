import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { compactFertilizerLabel } from "../../frontend/app/nutrition/fertilizer_identity.js";

test("compact fertilizer name omits assay and internal identifier but keeps chemistry", () => {
  const fertilizer = { name: "reference record", chemical_catalogue_identity: {
    label: "Potassium nitrate (KNO3) — K2O 46%; NO3-N 13% [fert-0036]",
    label_fa: "نیترات پتاسیم (KNO3) — K2O 46%; NO3-N 13% [fert-0036]",
  } };
  assert.equal(compactFertilizerLabel(fertilizer, "fa"), "نیترات پتاسیم (KNO3)");
  assert.equal(compactFertilizerLabel(fertilizer, "en"), "Potassium nitrate (KNO3)");
  assert.equal(fertilizer.name, "reference record");
  assert.equal(compactFertilizerLabel({ name: "Custom material" }, "fa"), "Custom material");
});

test("obsolete nutrition wizard does not ship in current markup or controller", () => {
  for (const path of ["frontend/index.html", "frontend/app/nutrition/nutrition_overview.js", "frontend/app/nutrition/nutrition-overview.css"]) {
    const source = readFileSync(new URL("../../" + path, import.meta.url), "utf8");
    assert.doesNotMatch(source, /nutritionStepMenu|nutritionJourney|nutrition-journey|guidedSteps/);
  }
});


test("independent nutrition vector symbols use the central scientific font", () => {
  const html = readFileSync(new URL("../../frontend/index.html", import.meta.url), "utf8");
  const palette = readFileSync(new URL("../../frontend/styles/agrinest-palette.css", import.meta.url), "utf8");
  assert.match(palette, /--ag-font-latin:/);
  assert.doesNotMatch(html, /id="nutritionIndustrial"/);
  const owned = ["overview.html", "workspace.html"].map(name => readFileSync(new URL("../../frontend/app/nutrition/" + name, import.meta.url), "utf8")).join("\n");
  const scoped = owned.split("\n").filter(line => (line.includes('data-dashboard-route="solver"') && line.includes("<text "))
    || line.includes('<text x="960"'));
  assert.equal(scoped.length, 2);
  assert.doesNotMatch(html + owned, /font-family="sans-serif"/);
  for (const line of scoped) {
    const declaredFonts = Array.from(line.matchAll(/\bfont-family="([^"]+)"/g), match => match[1]);
    assert.ok(declaredFonts.length > 0, "module SVG must declare its scientific font");
    for (const font of declaredFonts) assert.equal(font, "var(--ag-font-latin)");
  }
});
