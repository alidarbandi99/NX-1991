import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { dossierSources } from "../../frontend/app/atlas/dossier_sources.js";
import messages from "../../frontend/app/tissue/tissue_messages.js";

const source = path => readFileSync(new URL("../../frontend/" + path, import.meta.url), "utf8");

test("Atlas receives read functions only and v1 storage keys stay with their owners", () => {
  assert.ok(Object.isFrozen(dossierSources));
  assert.deepEqual(Object.keys(dossierSources).sort(), ["tissue", "water"]);
  for (const read of Object.values(dossierSources)) assert.equal(typeof read, "function");
  for (const [owner, keys] of Object.entries({
    water: ["waterLab.samples"], soil: ["soil.samples"], tissue: ["tissue.profiles", "tissue.diagnoses"],
  })) {
    const archive = source("app/" + owner + "/archive.js");
    assert.ok(archive.includes('"../storage.js"'));
    for (const key of keys) assert.ok(archive.includes('"horticalc.' + key + '.v1"'));
    const dir = new URL("../../frontend/app/" + owner + "/", import.meta.url);
    for (const file of readdirSync(dir).filter(name => name.endsWith(".css"))) {
      assert.equal(source("index.html").split('href="app/' + owner + "/" + file).length, 2);
    }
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

test("dossier V1 snapshots are isolated and cannot mutate lab archives", t => {
  const values = {
    "horticalc.waterLab.samples.v1": [{id:"a", name:"A", date:"2026-04-04", measurements:{pH:7}}, {name:"bad", id:"b", measurements:[]}],
    "horticalc.tissue.diagnoses.v1": [{name:"B", samplingDate:"2026-05-05", input:{reference_id:"ref"}}, {name:"bad", input:3}],
  };
  const old = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { configurable:true, value:{ getItem:key => JSON.stringify(values[key]) } });
  t.after(() => old ? Object.defineProperty(globalThis, "localStorage", old) : delete globalThis.localStorage);
  for (const [kind, read] of Object.entries(dossierSources)) {
    const rows = read();
    assert.equal(rows.length, 1);
    assert.deepEqual(Object.keys(rows[0]).sort(), ["date", "name", "snapshot"]);
    assert.equal(rows[0].date, kind === "water" ? "2026-04-04" : "2026-05-05");
    rows[0].snapshot.name = "changed";
    assert.notEqual(read()[0].snapshot.name, "changed");
  }
  values["horticalc.waterLab.samples.v1"] = {};
  assert.throws(dossierSources.water, /Invalid archive/);
});
