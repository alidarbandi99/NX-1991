import test from "node:test";
import assert from "node:assert/strict";
import { soilSampleStats, searchSoilSamples, compareSoilSamples, atlasSoilHistory } from "../../frontend/app/soil/soil_lab_samples.js";

const sample = (name, field, ph, method = "saturated_paste_extract") => ({
  name, input: { sample_metadata: { field_id: field }, sample_depth_cm: [0, 30], measurements: { pH: { value: ph, method, unit: "pH" } } },
});

test("sample statistics count distinct known fields and separate pH methods", () => {
  const samples = [sample("a", "north", 6), sample("b", "north", 8), sample("c", "south", 7, "water_1_2_5"), sample("d", "", 0, "unknown")];
  const result = soilSampleStats(samples);
  assert.equal(result.samples, 4);
  assert.equal(result.fields, 2);
  assert.deepEqual(result.ph.map(group => [group.count, group.mean]), [[2, 7], [1, 7]]);
  assert.deepEqual(searchSoilSamples(samples, "SOUTH").map(row => row.index), [2]);
});

test("comparison refuses different extraction methods and sample depths", () => {
  const a = sample("a", "north", 6), b = sample("b", "north", 8);
  assert.equal(compareSoilSamples(a, b)[0].delta, 2);
  b.input.measurements.pH.method = "water_1_2_5";
  assert.equal(compareSoilSamples(a, b)[0].delta, null);
  b.input.measurements.pH.method = "saturated_paste_extract";
  b.input.sample_depth_cm = [10, 30];
  assert.equal(compareSoilSamples(a, b)[0].delta, null);
});

test("atlas history uses explicit record links and groups repeat imagery without guessing manual IDs", () => {
  const field = { name: "North", box: [1, 2, 3, 4] };
  const a = { id: "a", field }, b = { id: "b", field };
  const c = { id: "c", field: { name: "North", box: [2, 3, 4, 5] } };
  const make = id => ({ name: id, input: { sample_metadata: { atlas_record_id: id } } });
  const samples = [make("a"), make("b"), make("c"), { input: { sample_metadata: { field_id: "North" } } }];
  assert.deepEqual(atlasSoilHistory(samples, [a, b, c], b).map(item => item.name), ["a", "b"]);
  assert.equal(soilSampleStats(samples, [a, b, c]).fields, 3);
});
