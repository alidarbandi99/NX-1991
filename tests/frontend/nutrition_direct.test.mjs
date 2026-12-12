import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { compactFertilizerLabel } from "../../frontend/app/dom.js";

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
  for (const path of ["frontend/index.html", "frontend/app/nutrition_overview.js", "frontend/styles/nutrition-overview.css"]) {
    const source = readFileSync(new URL("../../" + path, import.meta.url), "utf8");
    assert.doesNotMatch(source, /nutritionStepMenu|nutritionJourney|nutrition-journey|guidedSteps/);
  }
});
