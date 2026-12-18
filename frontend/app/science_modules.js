// Only public entry points are discoverable. Missing owners are skipped before
// import. A broken dependency in an installed entry remains a visible error.
const entries = [
  ["settings", "mobileSettings", "settings.js"],
  ["dashboard", "homeDashboard", "dashboard.js", false],
  ["atlas", "mobileAtlas", "mobile_atlas.js", false],
  ["water", "waterLab", "water_lab.js"],
  ["soil", "soilTestDialog", "soil_workspace.js"],
  ["tissue", "plantTissueDialog", "plant_tissue.js"],
  ["climate", "climateModule", "index.js"],
  ["industrial", "industrialEquipmentHost", "industrial_stock_workspace.js"],
  ["nutrition", "nutritionOverview", "index.js"],
];

export async function discoverWorkspaces(domains) {
  return Promise.allSettled(entries.map(async ([name, root, entry, requiresApi = true]) => {
    if (!document.getElementById(root)) return null;
    if (domains && requiresApi && !domains.includes(name)) return null;
    const url = new URL("./" + name + "/" + entry, import.meta.url);
    const response = await fetch(url);
    if (response.status === 404 || response.headers.get("content-type")?.includes("text/html")) return null;
    if (!response.ok) throw new Error(name + ": " + response.status);
    const { register } = await import(url.href);
    if (typeof register !== "function") throw new Error("Missing workspace entry: " + name);
    return register;
  }));
}
