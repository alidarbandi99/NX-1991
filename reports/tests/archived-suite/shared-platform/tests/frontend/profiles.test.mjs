import assert from "node:assert/strict";
import test from "node:test";
import { plagronSchedules } from "../../frontend/app/nutrition/plagron_schedule_bank.js";

import { sortFavoriteProfiles } from "../../frontend/app/nutrition/profiles.js";

test("profile favorites sort first without changing order inside either group", () => {
  const profiles = [
    { filename: "a.yml", name: "A" },
    { filename: "b.yml", name: "B" },
    { filename: "c.yml", name: "C" },
    { filename: "d.yml", name: "D" },
  ];

  const sorted = sortFavoriteProfiles(profiles, ["c.yml", "a.yml"]);

  assert.deepEqual(sorted.map(({ filename }) => filename), ["a.yml", "c.yml", "b.yml", "d.yml"]);
  assert.deepEqual(profiles.map(({ filename }) => filename), ["a.yml", "b.yml", "c.yml", "d.yml"]);
});


test("manufacturer schedules preserve original dose rows and water-only final week", () => {
  assert.deepEqual(plagronSchedules.map(chart => chart.id), ["coco_de", "hydro_de"]);
  for (const chart of plagronSchedules) {
    assert.equal(chart.unit, "mL/10 L");
    assert.deepEqual(chart.weeks.map(row => row.week), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    assert.deepEqual(chart.weeks[10].doses, []);
    assert.ok(chart.weeks.slice(0, 10).every(row => row.doses.every(dose => Number.isFinite(dose.ml_per_10_l))));
  }
  assert.deepEqual(plagronSchedules.map(chart => chart.weeks.slice(0, 10).map(row => row.doses[0].ml_per_10_l)), [
    [15, 20, 25, 30, 35, 35, 35, 35, 35, 35],
    [14, 16, 18, 20, 22, 25, 25, 25, 25, 25],
  ]);
});
