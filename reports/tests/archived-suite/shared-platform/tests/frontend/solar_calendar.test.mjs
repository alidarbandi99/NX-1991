import assert from "node:assert/strict";
import test from "node:test";
import { calendarValue, solarMonth } from "../../frontend/app/solar_calendar.js";

test("Solar Hijri navigation keeps Gregorian dates and the leap day", () => {
  assert.equal(solarMonth("2024-03-19").at(-1), "2024-03-19");
  assert.equal(solarMonth("2024-03-19", 1)[0], "2024-03-20");
  assert.equal(solarMonth("2025-03-20").length, 30);
  assert.equal(solarMonth("2025-03-21", -1).at(-1), "2025-03-20");
  assert.equal(solarMonth("2025-03-21")[0], "2025-03-21");
  assert.throws(() => solarMonth("2025-02-30"), RangeError);
});

test("Selecting a new calendar day preserves an existing reading time", () => {
  assert.equal(calendarValue("2025-03-21", "2025-03-19T14:25", true), "2025-03-21T14:25");
  assert.equal(calendarValue("2025-03-21", "", false), "2025-03-21");
});
