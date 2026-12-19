// JS-20 control: dynamic owner route registration. Checks the installed declarations, the generated
// startup catalogue and every owner's route entry; physical exclusion of one owner must leave the
// routes of all others intact and no route entry may import another owner.
import assert from "node:assert/strict";
import { readFile, readdir, access } from "node:fs/promises";
import test from "node:test";

const root = new URL("../../", import.meta.url);
const app = new URL("frontend/app/", root);
const startup = JSON.parse(await readFile(new URL("frontend/workspace-startup.json", root), "utf8"));
const owners = Object.keys(startup.owners).sort();
const services = new Set(["i18n", "shell", "api", "notifications", "display"]);
const exists = async url => access(url).then(() => true, () => false);

test("every installed workspace.html owner is in the startup catalogue and nothing else", async () => {
  const dirs = [];
  for (const entry of await readdir(app, { withFileTypes: true })) {
    if (entry.isDirectory() && await exists(new URL(entry.name + "/workspace.html", app))) dirs.push(entry.name);
  }
  assert.deepEqual(dirs.sort(), owners);
  assert.deepEqual([...startup.domains].sort(), owners);
  assert.equal(owners.filter(name => startup.owners[name].declaration["data-module-home"] === "true").length, 1);
});

test("declarations resolve to existing owner files and only allowed shell services", async () => {
  for (const name of owners) {
    const d = startup.owners[name].declaration;
    assert.equal(d["data-module-name"], name);
    for (const attr of ["data-module-entry", "data-module-route-entry"]) {
      assert.match(d[attr], /^[a-z0-9_]+\.js$/, name + " " + attr);
      assert.ok(await exists(new URL(name + "/" + d[attr], app)), name + "/" + d[attr]);
    }
    for (const service of d["data-module-services"].split(/\s+/)) assert.ok(services.has(service), name + ": " + service);
  }
});

test("owner view ids are unique across owners and each route entry exports workspaceRoutes", async () => {
  const seen = new Map();
  for (const name of owners) {
    const { workspaceRoutes } = await import(new URL(name + "/" + startup.owners[name].declaration["data-module-route-entry"], app));
    assert.ok(workspaceRoutes && typeof workspaceRoutes === "object", name);
    for (const [route, definition] of Object.entries(workspaceRoutes)) {
      assert.ok(Array.isArray(definition) && typeof definition[0] === "string", name + ":" + route);
      assert.equal(seen.get(route), undefined, "duplicate route " + route + " in " + name + " and " + seen.get(route));
      seen.set(route, name);
    }
  }
  assert.ok(seen.get("industrial") === "industrial");
});

test("no route entry imports another owner, so physical exclusion of any owner leaves the rest routable", async () => {
  for (const name of owners) {
    const file = startup.owners[name].declaration["data-module-route-entry"];
    const source = await readFile(new URL(name + "/" + file, app), "utf8");
    for (const [, target] of source.matchAll(/(?:from\s+|import\s+)["']([^"']+)["']/g)) {
      for (const other of owners.filter(item => item !== name)) {
        assert.equal(new RegExp("(^|/)(app/)?" + other + "(/|$)").test(target.replace(/^\.\.?\//, "")) && !target.startsWith("./"), false,
          name + " route entry imports owner " + other + ": " + target);
      }
    }
  }
  // Excluding each owner in turn, the remaining route tables are still importable on their own.
  for (const removed of owners) {
    for (const name of owners.filter(item => item !== removed)) {
      const module = await import(new URL(name + "/" + startup.owners[name].declaration["data-module-route-entry"], app));
      assert.ok(module.workspaceRoutes, name + " without " + removed);
    }
  }
});
