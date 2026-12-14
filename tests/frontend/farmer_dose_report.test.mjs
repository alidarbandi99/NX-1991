import test from "node:test";
import assert from "node:assert/strict";
import { farmerDoseLines } from "../../frontend/app/solver_printable.js";
import { createUnitService } from "../../frontend/app/units.js";

test("farmer dose report identifies only actual positive doses and retains the product grade and units", () => {
  const units = createUnitService();
  const catalogue = [
    { name: "KNO₃ grade A", liquid: false, chemical_catalogue_identity: { label_fa: "نیترات پتاسیم", label: "Potassium nitrate" } },
    { name: "Liquid grade B", liquid: true, chemical_catalogue_identity: { label_fa: "کود مایع", label: "Liquid fertilizer" } },
    { name: "Not used", liquid: false },
  ];
  const lines = farmerDoseLines([{ name: "KNO₃ grade A", grams: 63.558 }, { name: "Liquid grade B", grams: 2 }, { name: "Not used", grams: 0 }], {
    t: key => key, units, fertilizerCatalogue: catalogue, locale: "fa",
  });
  assert.equal(lines[0], "solver.farmer.usedFertilizers");
  assert.match(lines[2], /نیترات پتاسیم · KNO₃ grade A.*common.solid.*63\.558\s+g$/);
  assert.match(lines[3], /کود مایع · Liquid grade B.*common.liquid.*2\s+mL$/);
  assert.ok(!lines.join("\n").includes("Not used"));
});
