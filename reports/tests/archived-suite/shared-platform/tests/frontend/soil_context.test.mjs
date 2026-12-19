import test from "node:test";
import assert from "node:assert/strict";
import { soilBatchCreditContext } from "../../frontend/app/soil/context.js";
const input = { measurements: { P: { value: 0, unit: "mg/kg_dry_soil", method: "olsen" } } };
const result = { field_use_approved: false, measurements: input.measurements, professional_report: {} };
test("soil context is opt-in and preserves original units and zero without shared mutation", () => {
  assert.equal(soilBatchCreditContext(false, input, result), null);
  assert.equal(soilBatchCreditContext(true, null, result), null);
  assert.equal(soilBatchCreditContext(true, input, {}), null);
  const context = soilBatchCreditContext(true, input, result);
  assert.equal(context.input.measurements.P.value, 0);
  assert.equal(context.input.measurements.P.unit, "mg/kg_dry_soil");
  context.input.measurements.P.value = 10;
  assert.equal(input.measurements.P.value, 0);
});
