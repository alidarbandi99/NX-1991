import test from "node:test";
import assert from "node:assert/strict";
import { structuredLabels } from "../../frontend/i18n/structured_labels.js";
import { columns } from "../../frontend/i18n/locale_columns.js";
import { fertilizerSelectionLabel } from "../../frontend/app/nutrition/fertilizer_identity.js";

test("each supported locale exposes the same structured banks", () => {
  assert.deepEqual(Object.keys(structuredLabels), columns);
  for (const locale of columns) {
    const labels = structuredLabels[locale];
    assert.deepEqual(Object.keys(labels), Object.keys(structuredLabels.en));
    for (const [key, bank] of Object.entries(labels)) {
      assert.ok(bank && Object.keys(bank).length, locale + "/" + key);
    }
  }
});

test("selection labels preserve trade names without repeating plain names", () => {
  assert.equal(fertilizerSelectionLabel({ name: "MKP" }, "fa"), "MKP");
  const item = { name: "record", chemical_catalogue_identity: { label_fa: "کلسیم — Ca", catalogue_name: "Trade" } };
  assert.equal(fertilizerSelectionLabel(item, "fa"), "کلسیم · Trade");
});
