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

export async function discoverWorkspaces(domains) {
  const declared = Array.from(document.querySelectorAll("[data-module-name][data-module-entry][data-module-services]"), node => [
    node.dataset.moduleName, node.id, node.dataset.moduleEntry, node.dataset.moduleServices.split(/\s+/),
  ]);
  return Promise.allSettled(declared.map(async ([name, root, entry, services]) => {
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
