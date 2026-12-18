// Only public entry points are discoverable. Missing owners are skipped before
// import. A broken dependency in an installed entry remains a visible error.

// Installed owners supply their own HTML.
export async function mountDiscoveredWorkspaces(domains) {
  const slot = document.querySelector("template[data-discovered-workspaces]");
  if (!slot) return [];
  if (!Array.isArray(domains)) throw new Error("Missing installed domain catalogue");
  const installed = new Set(Array.from(document.querySelectorAll("[data-module-name]"), node => node.dataset.moduleName));
  const names = [...new Set(domains)].filter(name => !installed.has(name));
  const results = await Promise.allSettled(names.map(async name => {
    if (typeof name !== "string" || !/^[a-z][a-z0-9_-]*$/.test(name)) throw new Error("Invalid domain name");
    const response = await fetch(new URL(`./${name}/workspace.html`, import.meta.url));
    if (!response.ok) throw new Error(`Missing workspace HTML: ${name}`);
    const fragment = document.createElement("template");
    fragment.innerHTML = await response.text();
    const roots = fragment.content.querySelectorAll("[data-module-name][data-module-entry][data-module-services]");
    if (roots.length !== 1 || roots[0].dataset.moduleName !== name || !roots[0].id) {
      throw new Error(`Invalid workspace declaration: ${name}`);
    }
    return fragment.content;
  }));
  const toolsSlot = document.querySelector("template[data-context-tools-slot]");
  const contributions = [];
  for (const result of results) {
    if (result.status !== "fulfilled") continue;
    for (const tool of result.value.querySelectorAll("template[data-owner-context-tool]")) {
      if (toolsSlot) toolsSlot.before(tool.content);
      tool.remove();
    }
    for (const fragment of result.value.querySelectorAll("template[data-owner-target]")) {
      contributions.push({ slotName: fragment.dataset.ownerTarget, content: fragment.content, order: Number(fragment.dataset.ownerOrder || 0) });
      fragment.remove();
    }
    slot.before(result.value);
  }
  contributions.sort((a, b) => a.order - b.order);
  const slots = new Map(Array.from(document.querySelectorAll("template[data-owner-slot]"), node => [node.dataset.ownerSlot, node]));
  for (const { slotName, content } of contributions) slots.get(slotName)?.before(content);
  return results;
}

// The owner catalogs and navigation metadata are lightweight. The private
// controller graph is imported exactly once, on explicit activation.
const validModuleName = name => /^[a-z][a-z0-9_-]*$/.test(name);
const validEntry = entry => /^[a-z][a-z0-9_-]*\.js$/.test(entry);
export async function discoverWorkspaces(domains, context, onError) {
  const declarations = Array.from(document.querySelectorAll(
    "[data-module-name][data-module-entry][data-module-services][data-module-route-entry]"
  ));
  return Promise.allSettled(declarations.map(async node => {
    const { moduleName: name, moduleEntry: entry, moduleRouteEntry: routeEntry,
      moduleServices, moduleHome, moduleStartup } = node.dataset;
    if (domains && !domains.includes(name)) return null;
    if (!node.id || !validModuleName(name) || !validEntry(entry) || !validEntry(routeEntry)) {
      throw new Error("Invalid installed workspace declaration");
    }
    const routeUrl = new URL("./" + name + "/" + routeEntry, import.meta.url);
    const catalogUrl = new URL("../i18n/" + name + "/i18n_register.js", import.meta.url);
    const [{ workspaceRoutes }] = await Promise.all([import(routeUrl.href), import(catalogUrl.href)]);
    if (!workspaceRoutes || typeof workspaceRoutes !== "object") throw new Error("Missing owner routes: " + name);
    const url = new URL("./" + name + "/" + entry, import.meta.url);
    let controller, preparing, starting, activating, ready = false;
    const owner = {
      name,
      routes: workspaceRoutes,
      eager: moduleHome === "true" || moduleStartup === "preferences",
      get prepared() { return Boolean(controller); },
      get ready() { return ready; },
      prepare() {
        return preparing ??= (async () => {
          globalThis.performance?.mark?.("agrinest:owner:" + name + ":import");
          const { register } = await import(url.href);
          if (typeof register !== "function") throw new Error("Missing workspace entry: " + name);
          const services = moduleServices.split(/\s+/);
          const scoped = Object.fromEntries(services.map(service => {
            if (!(service in context)) throw new Error(name + ": missing service " + service);
            return [service, context[service]];
          }));
          controller = register(Object.freeze(scoped));
          if (!controller) throw new Error("Invalid owner registration: " + name);
          globalThis.performance?.mark?.("agrinest:owner:" + name + ":registered");
        })();
      },
      start() {
        return starting ??= (async () => {
          await owner.prepare();
          const result = await controller.start?.();
          ready = true;
          globalThis.performance?.mark?.("agrinest:owner:" + name + ":ready");
          return result;
        })();
      },
      activate() {
        return activating ??= (async () => {
          const result = await owner.start();
          const errors = Array.isArray(result) ? result : result?.errors ?? [];
          errors.forEach(item => onError(item.error ?? item));
          if (result?.pending) {
            Promise.resolve(result.pending).then(items => {
              for (const item of items ?? []) onError(item.error ?? item);
            }, onError);
          }
        })();
      },
      layout(...args) { return controller?.layout?.(...args); },
      leave(...args) { return controller?.leave?.(...args); },
      view(...args) { return controller?.view?.(...args); },
      detail(...args) { return controller?.detail?.(...args); },
    };
    return owner;
  }));
}
