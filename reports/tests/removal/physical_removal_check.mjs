// Verification tool (not product code): physically removes one block in a DISPOSABLE copy and checks
// that nothing remaining references it. Usage: node physical_removal_check.mjs <source-root> <block|all>
import { cp, rm, readdir, readFile, access, mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

const layers = {
  nutrition: ["frontend/app/nutrition", "frontend/i18n/nutrition", "api/nutrition", "src/horticalc/nutrition"],
  industrial: ["frontend/app/industrial", "frontend/i18n/industrial", "api/industrial", "src/horticalc/industrial"],
  climate: ["frontend/app/climate", "frontend/i18n/climate", "api/climate"],
  water: ["frontend/app/water", "frontend/i18n/water", "api/water_lab", "src/horticalc/water_lab"],
  soil: ["frontend/app/soil", "frontend/i18n/soil", "api/soil_lab", "src/horticalc/soil"],
  tissue: ["frontend/app/tissue", "frontend/i18n/tissue", "api/plant_tissue", "src/horticalc/tissue"],
  atlas: ["frontend/app/atlas", "frontend/i18n/atlas", "api/atlas"],
  dashboard: ["frontend/app/dashboard", "frontend/i18n/dashboard", "api/dashboard"],
  settings: ["frontend/app/settings", "frontend/i18n/settings", "api/settings"],
};
const exists = p => access(p).then(() => true, () => false);
async function* walk(dir) {
  for (const e of await readdir(dir, { withFileTypes: true })) {
    if (e.name === "node_modules" || e.name === "__pycache__" || e.name === ".git") continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) yield* walk(p); else yield p;
  }
}
const [source, which] = process.argv.slice(2);
const blocks = which === "all" ? Object.keys(layers) : [which];
const report = [];
for (const block of blocks) {
  const work = await mkdtemp(path.join(tmpdir(), "agrinest-remove-" + block + "-"));
  for (const part of ["frontend", "api", "src"]) await cp(path.join(source, part), path.join(work, part), { recursive: true, filter: s => !s.includes("__pycache__") });
  for (const rel of layers[block]) await rm(path.join(work, rel), { recursive: true, force: true });
  const broken = [];
  const jsRef = /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)(["'])(\.{1,2}\/[^"']+|\/[^"']+)\1/g;
  for await (const file of walk(path.join(work, "frontend"))) {
    if (!/\.(m?js|cjs)$/.test(file)) continue;
    const text = await readFile(file, "utf8");
    for (const m of text.matchAll(jsRef)) {
      const target = path.resolve(path.dirname(file), m[2].split("?")[0]);
      if (!(await exists(target))) broken.push({ file: path.relative(work, file), imports: m[2] });
    }
  }
  const removedPy = new Map([["water", "water_lab"], ["soil", "soil_lab|soil"], ["tissue", "plant_tissue|tissue"]]);
  const pyNames = removedPy.get(block) ?? block;
  const pyRef = new RegExp("^\\s*(?:from|import)\\s+(?:api\\.(?:" + pyNames + ")\\b|horticalc\\.(?:" + pyNames.replace("soil_lab|", "") + ")\\b|\\.\\.(?:" + pyNames + ")\\b)", "m");
  for (const root of ["api", "src"]) {
    for await (const file of walk(path.join(work, root))) {
      if (!file.endsWith(".py")) continue;
      if (pyRef.test(await readFile(file, "utf8"))) broken.push({ file: path.relative(work, file), imports: "python import of removed " + block });
    }
  }
  report.push({ removed: block, work, broken });
}
console.log(JSON.stringify(report.map(({ removed, broken }) => ({ removed, broken })), null, 1));
process.exitCode = report.some(r => r.broken.length) ? 1 : 0;
