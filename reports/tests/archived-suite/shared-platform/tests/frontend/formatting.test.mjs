import assert from "node:assert/strict";
import test from "node:test";

import {
  formatNumber,
  roundDisplaySignificant,
  formatDisplayPrecision,
  formatDisplayList,
  formatLocalizedNumber,
  formatEpochSeconds,
  parseDecimalInput,
} from "../../frontend/app/formatting.js";
import { sidebarRatioRows } from "../../frontend/app/nutrition/nutrient_display.js";
import { createDisplayUnits } from "../../frontend/app/units.js";
import { createRecipeUnits } from "../../frontend/app/nutrition/recipe_units.js";
import { buildAlignedRows, buildDoseTable, reportNumber } from "../../frontend/app/nutrition/nutrition_report_format.js";
import { formatVolumeValue, formatScaleFactor } from "../../frontend/app/nutrition/nutrition_value_format.js";


test("decimal parsing accepts both supported separators and rejects invalid values", () => {
  assert.equal(parseDecimalInput(" 12,5 "), 12.5);
  assert.equal(parseDecimalInput("12.5"), 12.5);
  assert.equal(parseDecimalInput(""), null);
  assert.equal(parseDecimalInput("Infinity"), null);
  for (const invalid of ["0x10", "0b10", "0o10"]) {
    assert.equal(parseDecimalInput(invalid), null);
  }
});

test("localized numbers keep zero and feed the shared volume and dose conversions", () => {
  const display = createDisplayUnits();
  const units = createRecipeUnits(display);
  assert.equal(parseDecimalInput(" ۱۳٫۲ "), 13.2);
  assert.equal(parseDecimalInput("٠"), 0);
  assert.equal(parseDecimalInput("۲٫۵e-۲"), 0.025);
  assert.equal(parseDecimalInput("١٬٢٣٤"), null);
  assert.equal(parseDecimalInput("۱۲٫۳٫۴"), null);
  assert.equal(units.displayVolumeToLiters("۱۰۰۰٫۵"), 1000.5);
  assert.equal(units.displayDoseToCanonical("١٢٫٥", "A"), 12.5);
});

test("fertilizer tables align names, amounts and units through one formatter", () => {
  const display = createDisplayUnits();
  const units = createRecipeUnits(display);
  const t = (key) => ({ "common.fertilizer": "Dünger", "common.amount": "Menge", "common.unit": "Einheit" })[key];
  assert.deepEqual(buildDoseTable([
    { name: "A", grams: 63.558 }, { name: "Liquid", grams: 2 },
  ], { t, units, fertilizerKinds: { Liquid: "liquid" } }), [
    "Dünger   Menge  Einheit",
    "A       63.558  g",
    "Liquid       2  mL",
  ]);
  display.setSolidDoseUnit("kilogram");
  assert.equal(units.formatDoseDisplay(0.000001, "A"), "1.0000E-9");
  assert.equal(units.formatDoseInput(0.000001, "A"), "1.0000e-9");
  assert.equal(units.formatDoseDisplay(0, "A"), "0");
});

test("sidebar ratio rows retain domain values and label nitrogen shares", () => {
  const rows = sidebarRatioRows({
    npk_ratios_ion: { "Ca:Mg": "Ca:Mg=1:0.4", "N:K": "N:K=1:2", "Fe:Mg": "Fe:Mg=1:20" },
    n_form_pct: { no3: 90, nh4: 7, urea: 3 },
  });
  assert.deepEqual(rows, [
    ["Ca:Mg", "2.5 Ca : 1 Mg"], ["N:K", "1:2"], ["Ca:K", "-"],
    ["NO3:NH4:UR (%)", "90:7:3", "live.nitrogenFormsHint"],
    ["SO4:P", "-"], ["P:K", "-"], ["Fe:Mg", "1:20"],
  ]);
  assert.equal(sidebarRatioRows()[0][1], "-");
  assert.equal(sidebarRatioRows({ npk_ratios_ion: { "Ca:Mg": "Ca:Mg=0:0" } })[0][1], "0 Ca : 0 Mg");
  assert.equal(sidebarRatioRows({ npk_ratios_ion: { "Ca:Mg": "Ca:Mg=1:0" } })[0][1], "1 Ca : 0 Mg");
});

test("number and clipboard formatting are deterministic", () => {
  assert.equal(formatNumber(1.23456), "1.235");
  assert.equal(formatNumber(Number.NaN), "-");
  assert.deepEqual(
    buildAlignedRows(["name", "g"], [["A", "2"], ["long", "10"]], [1]),
    ["name   g", "A      2", "long  10"],
  );
});

test("milliliter and milligram use shared canonical conversions and preserve trace volume", () => {
  const display = createDisplayUnits();
  const units = createRecipeUnits(display);
  display.setVolumeUnit("milliliter");
  assert.equal(units.displayVolumeToLiters("۲۵۰"), 0.25);
  assert.equal(units.litersToDisplayVolume(0.25), 250);
  for (const { key } of units.volumeUnits) {
    for (const liters of [0.001, 0.25, 1, 1000]) {
      const displayed = units.formatVolumeValue(units.litersToDisplayVolume(liters, key));
      assert.notEqual(Number(displayed), 0);
      const roundtrip = units.displayVolumeToLiters(displayed, key);
      assert.ok(Math.abs(roundtrip / liters - 1) < 1e-12, key);
    }
  }
  units.setFertilizers([{ name: "solid", liquid: false }, { name: "liquid", liquid: true }]);
  display.setSolidDoseUnit("milligram");
  display.setLiquidDoseUnit("milliliter");
  assert.equal(units.displayDoseToCanonical("250", "solid"), 0.25);
  assert.equal(units.formatDoseInput(0.25, "solid"), "250");
  assert.equal(units.displayDoseToCanonical("250", "liquid"), 250);
  assert.equal(units.formatDoseInput(250, "liquid"), "250");
  assert.equal(units.doseUnitDefinition("solid").symbol, "mg");
  assert.equal(units.doseUnitDefinition("liquid").symbol, "mL");
});

test("localized display lists preserve canonical identifiers across all six locales", () => {
  const values = ["N_NO3", "Ca", "Tank A"];
  assert.equal(formatDisplayList(values, "fa"), "N_NO3، Ca، Tank A");
  for (const locale of ["en", "de", "es", "nl", "zh"]) {
    assert.equal(formatDisplayList(values, locale), "N_NO3, Ca, Tank A");
  }
  assert.equal(formatDisplayList([], "fa"), "");
  assert.equal(formatDisplayList(["Ca"], "fa"), "Ca");
});

test("nutrition and industrial number presentation shares the report formatting owner", async () => {
  const report = await import("../../frontend/app/nutrition/nutrition_report_format.js");
  assert.equal(report.reportNumber, reportNumber);
  for (const locale of ["en", "fa", "de", "es", "nl", "zh"]) {
    for (const value of [0, 0.00012345, 1.23456, 12345.678]) {
      const options = { maximumSignificantDigits: 4, useGrouping: false };
      assert.equal(formatLocalizedNumber(value, locale, options), new Intl.NumberFormat(locale, options).format(value));
    }
  }
  assert.equal(reportNumber(Number.NaN), "—");
  assert.equal(reportNumber(1.239, "en", true), "1.23");
  assert.equal(reportNumber(1.239, "en"), "1.24");
});

test("industrial time display and nutrient trace display use central formatting", async () => {
  const { industrialDateTime } = await import("../../frontend/app/industrial/industrial_display.js");
  const { formatTraceValue } = await import("../../frontend/app/nutrition/nutrition_value_format.js");
  for (const locale of ["en", "fa", "de", "es", "nl", "zh"]) {
    for (const seconds of [null, 0, 1700000000]) assert.equal(industrialDateTime(seconds, locale), formatEpochSeconds(seconds, locale));
  }
  assert.equal(formatTraceValue(0.00012345), "0.0001");
  assert.equal(formatTraceValue(0), "0");
});

test("stock and industrial significant-digit display preserves existing rounding", () => {
  for (const digits of [5, 6, 8]) {
    for (const value of [0, -0, -1.23456789, 1e-20, 0.000123456789, 0.9999999, 1.23456789, 123456789, Number.MAX_VALUE, NaN, Infinity, -Infinity]) {
      assert.equal(roundDisplaySignificant(value, digits), Number(value.toPrecision(digits)));
      assert.equal(formatDisplayPrecision(value, digits), value.toPrecision(digits));
    }
  }
});

test("shared volume, dose and scale formatting preserves the previous display policies", () => {
  const display = createDisplayUnits();
  const units = createRecipeUnits(display);
  const values = [0, -0, -1.23456789, 1e-20, 0.000049, 0.00005, 0.009999, 0.01, 0.99999, 1, 1.23456789, 123456789, Number.MAX_VALUE, NaN, Infinity, -Infinity];
  for (const value of values) {
    for (const compact of [false, true]) {
      const rounded = Math.round(value * 10000) / 10000;
      const expected = !Number.isFinite(value) ? "" : compact && Number.isFinite(rounded) && (rounded !== 0 || value === 0) ? String(rounded) : String(Number(value.toPrecision(15)));
      assert.equal(formatVolumeValue(value, { compact }), expected);
      assert.equal(units.formatVolumeValue(value, { compact }), expected);
    }
    const abs = Math.abs(value);
    const decimals = abs >= 1 ? 4 : abs >= 0.01 ? 6 : 8;
    const fixed = value.toFixed(decimals).replace(/(\.\d*?[1-9])0+$/, "$1").replace(/\.0+$/, "");
    const expectedDose = !Number.isFinite(value) ? "-" : value !== 0 && Number(fixed) === 0 ? value.toExponential(4) : fixed;
    if (Number.isFinite(value)) {
      assert.equal(units.formatDoseInput(value, "A"), expectedDose);
      assert.equal(Number(units.formatDoseDisplay(value, "A")), Number(expectedDose));
    } else {
      assert.equal(units.formatDoseDisplay(value, "A"), "—");
    }
    assert.equal(formatScaleFactor(value, "en"), (Number.isFinite(value) ? new Intl.NumberFormat("en", {minimumFractionDigits:2, maximumFractionDigits:2, useGrouping:false}).format(value) : "—") + "x");
  }
});
