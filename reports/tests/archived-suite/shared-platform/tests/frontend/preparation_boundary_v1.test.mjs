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
// ownership.json lives in the development-tools branch, not in the product. When the
// pinned tools were not restored (python scripts/restore_audit_tools.py) the test is
// skipped with that reason and counted as not run, never as passed.
const ownershipFile = new URL("scripts/architecture-manager/ownership.json", root);
let ports = null;
try { ports = JSON.parse(await readFile(ownershipFile)).public_symbols; }
catch (error) { if (error.code !== "ENOENT") throw error; }
if (ports === null) {
  test("published bindings of every owner", { skip: "restore pinned development tools: python scripts/restore_audit_tools.py" }, () => {});
} else {
  for (const [file, names] of Object.entries(ports)) {
    if (!file.endsWith(".js")) continue;
    test("published bindings in " + file, async () => {
      const exports = await import(new URL(file, root));
      for (const name of names) assert.ok(name in exports, name);
    });
  }
}
