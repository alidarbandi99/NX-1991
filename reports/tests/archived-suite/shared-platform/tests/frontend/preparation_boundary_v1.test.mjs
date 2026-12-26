import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { preparationSourceV1, buildStockPlanPayload } from "../../frontend/app/nutrition/preparation_request_v1.js";
import { labelsFor } from "../../frontend/i18n/runtime.js";
import { structuredLabels } from "../../frontend/i18n/structured_labels.js";

test("the optional override registry never changes a source title outside Persian", () => {
  for (const locale of Object.keys(structuredLabels)) {
    const labels = labelsFor(locale);
    assert.ok(Object.isFrozen(labels.formulaNames));
    assert.ok(Object.isFrozen(labels));
    for (const [key, table] of Object.entries(structuredLabels[locale])) {
      assert.equal(labels[key], table);
      assert.ok(Object.entries(table).length);
    }
    const names = labelsFor("fa").formulaNames;
    for (const key of Object.keys(names)) {
      const title = labels.formulaNames[key] ?? "original";
      assert.equal(title, locale === "fa" ? names[key] : "original");
    }
  }
});

test("stock draft options cannot overwrite the calculation, settings or chemistry gate", () => {
  const recipe = {liters: 10, fertilizers: [{name:"K", grams: 1}]};
  const settings = {mode: "direct"};
  const request = buildStockPlanPayload(recipe, settings, true, {recipe: {}, settings: {}, assess_chemistry: false});
  assert.deepEqual(request, {recipe, settings, assess_chemistry: true});
  const first = preparationSourceV1(recipe, {K: 1});
  assert.notEqual(first, preparationSourceV1(recipe, {K: 2}));
  recipe.fertilizers[0].grams = 2;
  assert.notEqual(first, preparationSourceV1(recipe, {K: 1}));
  assert.equal(preparationSourceV1(null, {}), null);
  assert.throws(() => preparationSourceV1({liters: NaN}, {}), TypeError);
});

const root = new URL("../../", import.meta.url);
// Verify current exports even when the external development checkout is absent.
const ports = JSON.parse(await readFile(new URL("./public_bindings.json", import.meta.url)));
for (const [file, names] of Object.entries(ports)) {
  test("published bindings in " + file, async () => {
    const exports = await import(new URL(file, root));
    for (const name of names) assert.ok(name in exports, name);
  });
}
for (const file of ["frontend/app/soil/context.js", "frontend/app/nutrition/batch_credit_contract.js"]) {
  test("retired cross-owner bridge stays absent " + file, async () => {
    await assert.rejects(readFile(new URL(file, root)), {code: "ENOENT"});
  });
}
