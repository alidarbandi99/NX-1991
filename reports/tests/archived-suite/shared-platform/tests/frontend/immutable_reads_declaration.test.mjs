// JS-24 hardening: declarations are all-or-nothing and can never widen the persistence-barrier skip.
import assert from "node:assert/strict";
import test from "node:test";
import { declareImmutableReads, requiresPersistence } from "../../frontend/runtime/local_engine.js";

test("invalid, repeated or already declared paths reject the whole batch and apply nothing", () => {
  const bad = [
    "relative", "/with space", "/query?x=1", "/frag#x", "/a//b", "/a/../b", "/a/./b", "/trailing/", "/{id}", "", 7, null, "/é",
    "/health", "/schema/units",
  ];
  for (const path of bad) {
    assert.throws(() => declareImmutableReads(["/schema/ok-before", path]), Error, String(path));
    assert.equal(requiresPersistence("GET", "/schema/ok-before"), true, "partial application after " + String(path));
  }
  assert.throws(() => declareImmutableReads(["/schema/twice", "/schema/twice"]), /Duplicate/);
  assert.equal(requiresPersistence("GET", "/schema/twice"), true);
  assert.throws(() => declareImmutableReads("/schema/string"), TypeError);
  assert.throws(() => declareImmutableReads(null), TypeError);
});

test("a valid unique batch is accepted once and a second owner cannot redeclare it", () => {
  declareImmutableReads(["/schema/alpha", "/schema/beta"]);
  assert.equal(requiresPersistence("GET", "/schema/alpha"), false);
  assert.equal(requiresPersistence("POST", "/schema/alpha"), true);
  assert.throws(() => declareImmutableReads(["/schema/alpha"]), /Duplicate/);
  assert.throws(() => declareImmutableReads(["/schema/gamma", "/schema/beta"]), /Duplicate/);
  assert.equal(requiresPersistence("GET", "/schema/gamma"), true);
});
