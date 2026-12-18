// Only public entry points are discoverable. Missing owners are skipped before
// import. A broken dependency in an installed entry remains a visible error.
const entries = [
  ["settings", "mobileSettings", "settings.js", ["display","shell","notifications","i18n","api"]],
  ["dashboard", "homeDashboard", "dashboard.js", ["i18n","shell"]],
  ["atlas", "mobileAtlas", "mobile_atlas.js", ["i18n","shell"]],
  ["soil", "soilTestDialog", "soil_workspace.js", ["api","shell","i18n"]],
  ["tissue", "plantTissueDialog", "plant_tissue.js", ["api","shell","i18n"]],
  ["climate", "climateModule", "index.js", ["i18n","shell","api"]],
  ["industrial", "industrialEquipmentHost", "industrial_stock_workspace.js", ["i18n","notifications"]],
  ["nutrition", "nutritionOverview", "index.js", ["display","shell","notifications","i18n"]],
];

export async function discoverWorkspaces(domains) {
  const declared = Array.from(document.querySelectorAll("[data-module-name][data-module-entry][data-module-services]"), node => [
    node.dataset.moduleName, node.id, node.dataset.moduleEntry, node.dataset.moduleServices.split(/\s+/),
  ]);
  return Promise.allSettled([...entries, ...declared].map(async ([name, root, entry, services]) => {
    if (!document.getElementById(root)) return null;
    if (domains && !domains.includes(name)) return null;
    const url = new URL("./" + name + "/" + entry, import.meta.url);
    const response = await fetch(url);
    if (response.status === 404 || response.headers.get("content-type")?.includes("text/html")) {
      throw new Error("Missing installed workspace entry: " + name);
    }
    if (!response.ok) throw new Error(name + ": " + response.status);
    const { register } = await import(url.href);
    if (typeof register !== "function") throw new Error("Missing workspace entry: " + name);
    return context => {
      const scoped = Object.fromEntries(services.map(service => {
        if (!(service in context)) throw new Error(name + ": missing service " + service);
        return [service, context[service]];
      }));
      return register(Object.freeze(scoped));
    };
  }));
}
