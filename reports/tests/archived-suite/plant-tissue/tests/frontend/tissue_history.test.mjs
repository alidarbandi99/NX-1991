import test from "node:test";
import assert from "node:assert/strict";
import { filterTissueHistory, tissueHistoryComparison, validSamplingDate } from "../../frontend/app/tissue/tissue_history.js";

const sample = (name, date, value, overrides = {}) => ({
  name, samplingDate: date, samplingGroup: "North", input: {
    reference_id: "pepper_veg", cultivar: "A", sample_matches_reference: true,
    possible_spray_contamination: false, composition: { N: value }, ...overrides
  }
});

test("sampling date must be a real calendar date; legacy unknown dates stay unknown", () => {
  assert.equal(validSamplingDate("2024-02-29"), true);
  assert.equal(validSamplingDate("2026-02-29"), false);
  assert.equal(validSamplingDate("2026-03-10"), true);
  assert.equal(validSamplingDate(undefined), false);
  assert.equal(validSamplingDate("2026-3-1"), false);
});
test("history comparison sorts actual dates and preserves measured zero, excludes incompatible and missing values", () => {
  const a = sample("A", "2026-03-20", 3);
  const b = sample("B", "2026-03-10", 0);
  const rows = [a, b, sample("Missing", "2026-03-11", null), sample("Other", "2026-03-12", 8, { reference_id: "pepper_fruit" }),
    sample("Cultivar", "2026-03-13", 8, { cultivar: "B" }), sample("Sprayed", "2026-03-14", 8, { possible_spray_contamination: true }),
    sample("Mismatch", "2026-03-15", 8, { sample_matches_reference: false }),
    { ...sample("Different field", "2026-03-16", 8), samplingGroup: "South" },
    sample("No date", "", 8), { name: "Legacy", input: a.input }];
  assert.deepEqual(tissueHistoryComparison(rows, a, "N"), [
    { name: "B", date: "2026-03-10", value: 0 }, { name: "A", date: "2026-03-20", value: 3 }
  ]);
  assert.deepEqual(tissueHistoryComparison(rows, { ...a, samplingGroup: "" }, "N"), []);
  assert.deepEqual(tissueHistoryComparison(rows, a, "Fe"), []);
  assert.deepEqual(filterTissueHistory(rows, "south").map(row => row.name), ["Different field"]);
  assert.equal(filterTissueHistory(rows, "").length, rows.length);
  assert.deepEqual(filterTissueHistory([{ ...a, labSampleId: "LAB-001" }, b], "lab-001").map(row => row.name), ["A"]);
});
