import assert from "node:assert/strict";
import test from "node:test";
import { requiresPersistence } from "../../frontend/runtime/local_engine.js";

test("only audited immutable GETs skip the local database persistence barrier", () => {
  const immutable = ["/health", "/schema/fertilizer-comp-keys", "/schema/solver-config", "/schema/preferences", "/schema/units"];
  for (const path of immutable) {
    assert.equal(requiresPersistence("GET", path), false, path);
    for (const method of ["POST", "PUT", "DELETE"]) {
      assert.equal(requiresPersistence(method, path), true, method + " " + path);
    }
  }
  for (const path of ["/preferences", "/solver-history", "/fertilizers", "/recipes/default", "/water-profiles", "/health?extra=1", "/schema/unknown", "/climate/journal", "/calculate", "/solve", "/stock-solutions/plan"]) {
    for (const method of ["GET", "POST", "PUT", "DELETE"]) {
      assert.equal(requiresPersistence(method, path), true, method + " " + path);
    }
  }
});
