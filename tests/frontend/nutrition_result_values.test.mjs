import test from "node:test";
import assert from "node:assert/strict";
import { nutritionIonBalanceValues } from "../../frontend/app/nutrition/nutrition_result_values.js";

test("nutrition balance uses signed engine values and preserves measured zero", () => {
  const value = nutritionIonBalanceValues({ raw_cbe_percent_signed: 0, din_38402_62_percent_signed: -3, error_percent_signed: 8 });
  assert.equal(value.raw_cbe_percent_signed, 0);
  assert.equal(value.din_38402_62_percent_signed, -3);
});
test("nutrition balance supports legacy signed CBE without inventing missing zero", () => {
  assert.equal(nutritionIonBalanceValues({ error_percent_signed: -2 }).din_38402_62_percent_signed, -4);
  const value = nutritionIonBalanceValues({ raw_cbe_percent_signed: null });
  assert.equal(value.raw_cbe_percent_signed, null);
  assert.equal(value.din_38402_62_percent_signed, null);
});
