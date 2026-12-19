import assert from "node:assert/strict";
import test from "node:test";
import faFormulaNames from "../../frontend/i18n/nutrition/fa_formula_names.js";
import { labelsFor } from "../../frontend/i18n/runtime.js";

test("the structured locale registry owns formula labels without inventing translated names", () => {
  assert.equal(labelsFor("fa").formulaNames, faFormulaNames);
  assert.equal(Object.keys(labelsFor("fa").formulaNames).length, 103);
  for (const locale of ["en", "de", "es", "nl", "zh"]) assert.deepEqual(labelsFor(locale).formulaNames, {});
});
