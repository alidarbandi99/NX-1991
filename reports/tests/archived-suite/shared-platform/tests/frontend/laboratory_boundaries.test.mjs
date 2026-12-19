import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import messages from "../../frontend/i18n/tissue/tissue_messages.js";

const source = path => readFileSync(new URL("../../frontend/" + path, import.meta.url), "utf8");

// Current mother map (G15/G16/G17/G20): every laboratory keeps its own versioned archive key, the shell
// does not link owner stylesheets, and Atlas holds no reader of another owner's archive.
test("v1 storage keys stay with their owners and the shell links no owner stylesheet", () => {
  for (const [owner, keys] of Object.entries({
    water: ["waterLab.samples"], soil: ["soil.samples"], tissue: ["tissue.profiles", "tissue.diagnoses"],
  })) {
    const archive = source("app/" + owner + "/archive.js");
    assert.ok(archive.includes('"../storage.js"'));
    for (const key of keys) assert.ok(archive.includes('"horticalc.' + key + '.v1"'), key);
    assert.ok(!source("index.html").includes('href="app/' + owner + "/"), owner + " stylesheets load privately");
  }
});

test("Atlas has no reader of the water, soil or tissue archives", () => {
  const dir = new URL("../../frontend/app/atlas/", import.meta.url);
  assert.ok(!readdirSync(dir).includes("dossier_sources.js"));
  for (const file of readdirSync(dir).filter(name => name.endsWith(".js"))) {
    const text = source("app/atlas/" + file);
    assert.ok(!/(\.\.\/)(water|soil|tissue)\/archive\.js/.test(text), file);
    assert.ok(!/horticalc\.(waterLab|soil|tissue)\./.test(text), file);
  }
});

test("composed tissue catalogue has all six languages with matching keys and placeholders", () => {
  assert.deepEqual(Object.keys(messages).sort(), ["de", "en", "es", "fa", "nl", "zh"]);
  const slots = text => (text.match(/\{[\w.]+\}/g) || []).sort();
  for (const entries of Object.values(messages)) {
    assert.deepEqual(Object.keys(entries).sort(), Object.keys(messages.en).sort());
    for (const [key, value] of Object.entries(entries)) {
      assert.ok(value.trim(), key);
      assert.deepEqual(slots(value), slots(messages.en[key]), key);
    }
  }
});
// Retired: the "dossier V1 snapshots" case exercised atlas/dossier_sources.js, a cross-owner reader removed
// by the mother map; original kept in reports/tests/original-before-V10.
