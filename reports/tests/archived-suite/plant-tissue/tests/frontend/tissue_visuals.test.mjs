import test from "node:test";
import assert from "node:assert/strict";
import { tissueChartModel, tissueSampleSummary } from "../../frontend/app/tissue/tissue_visuals.js";

test("chart normalizes only comparable measurements to each reference midpoint, not a target", () => {
  const model = tissueChartModel([
    { element: "N", value: 0, rule: [1, 2, 4, 5], status: "deficient" },
    { element: "P", value: 3, rule: [1, 2, 4, 5], status: "sufficient" },
    { element: "K", value: 6, rule: [1, 2, 4, 5], status: "excess" },
    { element: "Fe", value: 15, rule: [1, 2, 4, 5], status: "contamination" },
    { element: "B", value: null, rule: [1, 2, 4, 5], status: "unknownValue" },
    { element: "Na", value: 4, rule: null, status: "noReference" },
  ]);
  assert.equal(model.measured, 5);
  assert.equal(model.classified, 3);
  assert.deepEqual(model.counts, { below: 1, sufficient: 1, above: 1, toxicity: 0 });
  assert.deepEqual(model.points.map(p => [p.element, p.value]), [["N", 0], ["P", 100], ["K", 200]]);
  assert.equal(model.sufficientShare, 100 / 3);
  assert.equal(tissueChartModel([]).sufficientShare, null);
  assert.equal(tissueChartModel([{ element: "N", value: 3, status: "constructor" }]).classified, 0);
});
test("sample overview counts real crops and actual sampling dates; legacy dates remain unknown", () => {
  const samples = [{ input: { reference_id: "a" }, samplingDate: "2026-03-12" }, { input: { reference_id: "b" }, samplingDate: "2026-02-30" }, { input: { reference_id: "c" } }];
  assert.deepEqual(tissueSampleSummary(samples, [{ id: "a", crop: "pepper" }, { id: "b", crop: "pepper" }, { id: "c", crop: "tomato" }]), { samples: 3, crops: 2, lastDate: "2026-03-12" });
  assert.deepEqual(tissueSampleSummary([], []), { samples: 0, crops: 0, lastDate: null });
});

test("multi-element trends compare the same reference, preserve zero and omit unknown assays", async () => {
  const { tissueMultiTrend } = await import("../../frontend/app/tissue/tissue_history.js");
  const sample = (date, composition) => ({ name: date, samplingDate: date, samplingGroup: "North", input: { reference_id: "r", cultivar: "A", sample_matches_reference: true, possible_spray_contamination: false, composition } });
  const a = sample("2026-03-10", { N: 0, P: 3 }), b = sample("2026-03-20", { N: 3, P: null });
  const ref = { id: "r", rules: { N: [1, 2, 4, 5], P: [1, 2, 4, 5] } };
  const series = tissueMultiTrend([b, a], a, ref);
  assert.deepEqual(series.map(s => [s.key, s.points.map(p => p.value)]), [["N", [0, 100]], ["P", [100]]]);
  assert.deepEqual(tissueMultiTrend([a, b], a, { ...ref, id: "wrong" }), []);
});
