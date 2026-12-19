import test from "node:test";
import assert from "node:assert/strict";
import { buildCalculatorClipboardText } from "../../frontend/app/nutrition/calculator_report.js";

test("calculator report receives result and water context without constructing a controller", () => {
  const t = key => key;
  const units = { liters: 1000, getVolumeUnitDefinition: () => ({ symbol: "L" }), formatVolumeDisplay: String, litersToDisplayVolume: v => v };
  const water = { osmosisPercent: 0, formatOxideValue: (_key, value) => String(value ?? "-") };
  const text = buildCalculatorClipboardText({ fertilizers: [], lastCalculation: { ion_balance: { error_percent_signed: -2 }, water_calculation_provisional: true }, t, units, water });
  assert.match(text, /calculator.clipboardTitle/);
  assert.match(text, /solver.diagnostic.undetermined_missing_water/);
  assert.match(text, /calculator.ionBalance.dinRaw\s+-4/);
});
