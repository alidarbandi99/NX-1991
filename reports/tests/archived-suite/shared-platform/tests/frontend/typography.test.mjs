import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { reportFontFamily } from "../../frontend/app/typography.js";

test("PDF reports derive their locale font from the canonical CSS tokens", () => {
  const css = readFileSync(new URL("../../frontend/styles/agrinest-palette.css", import.meta.url), "utf8");
  const style = {
    getPropertyValue: key => css.match(new RegExp(key + ": ([^;]+);"))?.[1] || "",
    fontFamily: "fallback",
  };
  assert.match(reportFontFamily(style, true), /vazirmatn/i);
  assert.match(reportFontFamily(style, false), /inter/i);
  assert.equal(reportFontFamily({ getPropertyValue: () => "", fontFamily: "fallback" }, true), "fallback");
  for (const path of ["nutrition/nutrition_report_pdf.js", "water/water_report_pdf.js", "soil/soil_report_pdf.js", "tissue/tissue_report_pdf.js", "climate/climate_report_pdf.js"]) {
    const source = readFileSync(new URL("../../frontend/app/" + path, import.meta.url), "utf8");
    assert.match(source, /loadReportTypography\(rtl\)/);
    assert.doesNotMatch(source, /ctx\.font\s*=\s*["'][^"']*(?:sans-serif|Vazirmatn|Inter)/i);
  }
});
