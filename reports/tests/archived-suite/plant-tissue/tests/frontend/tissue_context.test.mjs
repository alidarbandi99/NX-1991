import test from "node:test";
import assert from "node:assert/strict";
import { numericDocument, readNumericDocument } from "../../frontend/runtime/data_contract.js";
import { batchCredits, readBatchCredits } from "../../frontend/app/nutrition/batch_credit_contract.js";

// Current mother-map contract (G10/G17/G25): tissue never feeds Nutrition live. It exports only a
// user-confirmed, versioned numeric JSON file; Nutrition validates the elements privately.
const schema = "element-batch-credit-v1";

test("numeric export keeps schema and the exact confirmed value without shared mutation", () => {
  const values = { Fe: 0.25 };
  const document = numericDocument(values, schema, "grams");
  assert.deepEqual(document, { schema, grams: { Fe: 0.25 } });
  values.Fe = 9;
  assert.equal(document.grams.Fe, 0.25);
});

test("numeric contract is structural only and rejects non-numeric, unknown-shape and empty content", () => {
  for (const bad of [null, [], {}, { Fe: null }, { Fe: "1" }, { Fe: Infinity }, { "1Fe": 1 }]) {
    assert.throws(() => numericDocument(bad, schema, "grams"), /Invalid numeric/);
  }
  assert.throws(() => readNumericDocument({ schema: "other", grams: { Fe: 1 } }, schema, "grams"), /Invalid data contract/);
  assert.throws(() => readNumericDocument({ schema, grams: { Fe: 1 }, live: true }, schema, "grams"), /Invalid data contract/);
});

test("nutrition validates elements privately, accepts aliases and refuses zero, negative or unknown elements", () => {
  assert.deepEqual(readBatchCredits({ schema, grams: { NO3_N: 1.5, Fe: 0.1 } }).grams, { N_NO3: 1.5, Fe: 0.1 });
  assert.throws(() => batchCredits({ Fe: 0 }), /Invalid elemental mass/);
  assert.throws(() => batchCredits({ Fe: -1 }), /Invalid elemental mass/);
  assert.throws(() => batchCredits({ Unobtainium: 1 }), /Invalid element/);
  assert.throws(() => readBatchCredits({ schema, grams: { N: 1, N_total: 2 } }), /duplicate/);
});
