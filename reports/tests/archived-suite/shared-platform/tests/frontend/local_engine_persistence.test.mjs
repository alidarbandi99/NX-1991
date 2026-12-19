import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import test from "node:test";
import { declareImmutableReads, requiresPersistence } from "../../frontend/runtime/local_engine.js";

// Owners declare their audited constant reads in their API registration; the
// shell hard-codes none of them (mother map: owner-declared, no shell list).
async function ownerDeclarations() {
  const root = new URL("../../api/", import.meta.url);
  const declared = [];
  for (const entry of await readdir(root, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    let source;
    try { source = await readFile(new URL(entry.name + "/__init__.py", root), "utf8"); }
    catch (error) { if (error.code === "ENOENT") continue; throw error; }
    const match = source.match(/^IMMUTABLE_READS\s*=\s*\(([^)]*)\)/m);
    if (match) declared.push(...[...match[1].matchAll(/"([^"]+)"/g)].map(item => item[1]));
  }
  return declared;
}

test("only audited immutable GETs skip the local database persistence barrier", async () => {
  const owned = await ownerDeclarations();
  assert.deepEqual([...owned].sort(), ["/schema/fertilizer-comp-keys", "/schema/preferences", "/schema/solver-config"]);
  // Before the runtime reports the owner declarations, only the shell's own constants are skipped.
  for (const path of owned) assert.equal(requiresPersistence("GET", path), true, "undeclared " + path);
  declareImmutableReads(owned);
  const immutable = ["/health", ...owned, "/schema/units"];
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
