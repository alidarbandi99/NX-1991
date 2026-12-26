// Only public entry points are discoverable. Missing owners are skipped before
// import. A broken dependency in an installed entry remains a visible error.

// A generated catalogue contains only public navigation contributions and
// declarations. The private HTML is fetched once, immediately before activation.
const previewOwners = new Set();
const mountedOwners = new Set();
const pendingContributions = [];

// Keep contributions until their owner slot is actually mounted.
function flushPendingContributions() {
  for (let i = 0; i < pendingContributions.length;) {
    const item = pendingContributions[i];
    const slot = [...document.querySelectorAll(item.selector)].find(node => item.name == null || node.dataset.ownerSlot === item.name);
    if (!slot) { i++; continue; }
    if (item.name == null) slot.before(item.content);
    else insertContribution(item.content, slot, item.order);
    pendingContributions.splice(i, 1);
  }
}
const isPreviewSlot = name => name === "module-directory" || name === "bottom-navigation" || name === "settings-header" || name.startsWith("dashboard-");
const validModuleName = name => /^[a-z][a-z0-9_-]*$/.test(name);
const validEntry = entry => /^[a-z][a-z0-9_-]*\.js$/.test(entry);
const resourceDeadline = 10000;
const catalogPromises = new Map();
const ownerStylePromises = new Map();

// Generated owner metadata supplies hints only; private assets remain owned
// and installed by their own workspace. No additional blocking requests.
export function preloadHomeResources(manifest) {
  const name = manifest?.home;
  if (!name || !validModuleName(name)) return;
  const spec = manifest.owners?.[name];
  const base = new URL("../", import.meta.url);
  for (const href of spec?.styles ?? []) {
    if (typeof href !== "string" || !href.startsWith(`app/${name}/`) || !/^[a-zA-Z0-9_./?=\-]+$/.test(href) || href.includes("..")) continue;
    const url = new URL(href, base);
    if ([...document.querySelectorAll('link[rel="preload"][as="style"]')].some(link => link.href === url.href)) continue;
    const link = document.createElement("link");
    link.rel = "preload";
    link.as = "style";
    link.href = url.href;
    document.head.append(link);
  }
}

// Fetch each installed owner's small route entry in parallel with startup.
// Names come only from the generated manifest, so a removed owner is never requested.
export function preloadRouteEntries(manifest) {
  for (const name of manifest?.domains ?? []) {
    const entry = manifest.owners?.[name]?.declaration?.["data-module-route-entry"];
    if (!validModuleName(name) || typeof entry !== "string" || !/^[a-zA-Z0-9_-]+\.js$/.test(entry)) continue;
    const link = document.createElement("link");
    link.rel = "modulepreload";
    link.href = new URL(name + "/" + entry, import.meta.url).href;
    document.head.append(link);
  }
}

// Bound the entire response, including a stalled body. Failed private HTML
// must not hold the other owner's navigation or the startup preview forever.
async function fetchWorkspaceMarkup(name) {
  const controller = new AbortController();
  const deadline = setTimeout(() => controller.abort(), resourceDeadline);
  try {
    const response = await fetch(new URL(`./${name}/workspace.html`, import.meta.url), { signal: controller.signal });
    if (!response.ok) throw new Error(`Missing workspace HTML: ${name}`);
    return await response.text();
  } finally {
    clearTimeout(deadline);
  }
}


function insertContribution(fragment, slot, order) {
  if (!slot) return;
  const preceding = Array.from(slot.parentElement.children).find(node =>
    node.dataset.ownerInsertionSlot === slot.dataset.ownerSlot &&
    Number(node.dataset.ownerInsertionOrder) > order);
  for (const node of fragment.children) {
    node.dataset.ownerInsertionSlot = slot.dataset.ownerSlot;
    node.dataset.ownerInsertionOrder = String(order);
  }
  (preceding ?? slot).before(fragment);
}

function installContributions(content, skipPreview = false, previewOnly = false) {
  const toolsSlot = document.querySelector("template[data-context-tools-slot]");
  for (const tool of content.querySelectorAll("template[data-owner-context-tool]")) {
    if (!skipPreview) {
      if (toolsSlot) toolsSlot.before(tool.content);
      else pendingContributions.push({ selector: "template[data-context-tools-slot]", content: tool.content });
    }
    tool.remove();
  }
  const slots = new Map(Array.from(document.querySelectorAll("template[data-owner-slot]"), node => [node.dataset.ownerSlot, node]));
  for (const fragment of content.querySelectorAll("template[data-owner-target]")) {
    const name = fragment.dataset.ownerTarget;
    if (["dashboard-mobile-actions","dashboard-quick-actions","dashboard-primary-actions"].includes(name)) {fragment.remove();continue;}
    if (!(skipPreview && isPreviewSlot(name)) && (!previewOnly || isPreviewSlot(name))) {
      const order = Number(fragment.dataset.ownerOrder || 0);
      if (slots.has(name)) insertContribution(fragment.content, slots.get(name), order);
      else pendingContributions.push({ selector: "template[data-owner-slot]", name, content: fragment.content, order });
    }
    fragment.remove();
  }
}

export function mountStartupNavigation(manifest) {
  const slot = document.querySelector("template[data-discovered-workspaces]");
  if (!slot || manifest?.schema !== 2) return;
  for (const name of manifest.domains) {
    if (mountedOwners.has(name) || previewOwners.has(name)) continue;
    const spec = manifest.owners?.[name];
    if (!spec || !validModuleName(name) || spec.declaration?.["data-module-name"] !== name) continue;
    // Inert declaration for settings navigation; never creates a real private workspace.
    const descriptor = document.createElement("template");
    descriptor.dataset.ownerDeclaration = "";
    for (const [key, value] of Object.entries(spec.declaration)) {
      if (key === "id") descriptor.dataset.moduleId = value;
      else if (key.startsWith("data-") && value != null) descriptor.setAttribute(key, value);
    }
    slot.before(descriptor);
    const fragment = document.createElement("template");
    fragment.innerHTML = (spec.navigation || []).join("");
    installContributions(fragment.content, false, true);
    previewOwners.add(name);
  }
  flushPendingContributions();
}

export async function mountDiscoveredWorkspaces(domains) {
  const slot = document.querySelector("template[data-discovered-workspaces]");
  if (!slot) return [];
  if (!Array.isArray(domains)) throw new Error("Missing installed domain catalogue");
  const names = [...new Set(domains)].filter(name => !mountedOwners.has(name));
  const results = await Promise.allSettled(names.map(async name => {
    if (typeof name !== "string" || !validModuleName(name)) throw new Error("Invalid domain name");
    const fragment = document.createElement("template");
    globalThis.performance?.mark?.("agrinest:owner:" + name + ":html-request");
    fragment.innerHTML = await fetchWorkspaceMarkup(name);
    globalThis.performance?.mark?.("agrinest:owner:" + name + ":html-ready");
    const roots = fragment.content.querySelectorAll("[data-module-name][data-module-entry][data-module-services]");
    if (roots.length !== 1 || roots[0].dataset.moduleName !== name || !roots[0].id) {
      throw new Error(`Invalid workspace declaration: ${name}`);
    }
    // Do not present the approved owner layout until its requested style
    // resources settle. Attach listeners before connecting the fragment.
    const styleLinks = [...fragment.content.querySelectorAll('link[rel="stylesheet"]')];
    const styles = () => styleLinks.map(link =>
      new Promise(resolve => {
        let settled = false;
        const finish = loaded => {
          if (settled) return;
          settled = true;
          clearTimeout(deadline);
          globalThis.clearInterval(cachedCheck);
          link.removeEventListener("load", success);
          link.removeEventListener("error", failure);
          resolve(loaded);
        };
        const success = () => finish(true);
        const failure = () => finish(false);
        // A stalled or unavailable resource must not freeze every workspace.
        const deadline = setTimeout(failure, resourceDeadline);
        // Some embedded WebViews reuse a previously preloaded CSS sheet
        // without dispatching a second load event to the inserted link.
        // A connected link with its own CSSStyleSheet proves it is available;
        // detached links and failed fetches cannot be treated as loaded.
        const cachedCheck = globalThis.setInterval(() => {
          if (link.isConnected && link.sheet) finish(true);
        }, 50);
        link.addEventListener("load", success, { once: true });
        link.addEventListener("error", failure, { once: true });

      }));
    return { name, content: fragment.content, styles };
  }));
  // Insert all roots before contributions, so slots declared by the home are
  // available no matter the order of installed owners.
  for (const result of results) {
    if (result.status !== "fulfilled") continue;
    const { name, content } = result.value;
    // Another request may have installed the same owner while markup was in flight.
    if (mountedOwners.has(name)) {
      result.value.duplicate = true;
      continue;
    }
    const contributions = document.createDocumentFragment();
    for (const template of [...content.querySelectorAll("template[data-owner-target], template[data-owner-context-tool]")]) {
      contributions.append(template);
    }
    result.value.styles = result.value.styles();
    slot.before(content);
    result.value.contributions = contributions;
    ownerStylePromises.set(name, Promise.all(result.value.styles));
    mountedOwners.add(name);
    const stub = [...document.querySelectorAll("template[data-owner-declaration]")].find(node => node.dataset.moduleName === name);
    stub?.remove();
  }
  for (const result of results) {
    if (result.status === "fulfilled" && !result.value.duplicate) {
      installContributions(result.value.contributions, previewOwners.has(result.value.name));
    }
  }
  flushPendingContributions();
  await Promise.all(results.filter(result => result.status === "fulfilled").map(async result => {
    const loaded = await ownerStylePromises.get(result.value.name);
    globalThis.performance?.mark?.("agrinest:owner:" + result.value.name + ":styles-settled");
    if (loaded.includes(false)) console.warn("Owner stylesheet unavailable", result.value.name);
  }));
  return results;
}

// Owners may defer their existing per-language banks as well as their HTML.
export async function prepareOwnerCatalog(url) {
  if (!catalogPromises.has(url.href)) {
    const pending = import(url.href).then(catalog => catalog.prepareCatalog?.()).catch(error => {
      catalogPromises.delete(url.href);
      throw error;
    });
    catalogPromises.set(url.href, pending);
  }
  await catalogPromises.get(url.href);
}

// The owner catalogs and navigation metadata are lightweight. The private
// controller graph is imported exactly once, on explicit activation.
export async function discoverWorkspaces(domains, context, onError) {
  const declarations = Array.from(document.querySelectorAll(
    "[data-module-name][data-module-entry][data-module-services][data-module-route-entry]"
  ));
  const unique = new Map(declarations.map(node => [node.dataset.moduleName, node]));
  return Promise.allSettled([...unique.values()].map(async node => {
    const { moduleName: name, moduleEntry: entry, moduleRouteEntry: routeEntry,
      moduleServices, moduleHome } = node.dataset;
    if (domains && !domains.includes(name)) return null;
    if (!(node.id || node.dataset.moduleId) || !validModuleName(name) || !validEntry(entry) || !validEntry(routeEntry)) {
      throw new Error("Invalid installed workspace declaration");
    }
    const routeUrl = new URL("./" + name + "/" + routeEntry, import.meta.url);
    const catalogUrl = new URL("../i18n/" + name + "/i18n_register.js", import.meta.url);
    const { workspaceRoutes, startEnvironment } = await import(routeUrl.href);
    if (!workspaceRoutes || typeof workspaceRoutes !== "object") throw new Error("Missing owner routes: " + name);
    const url = new URL("./" + name + "/" + entry, import.meta.url);
    const services = moduleServices.split(/\s+/);
    const scoped = Object.freeze(Object.fromEntries(services.map(service => {
      if (!(service in context)) throw new Error(name + ": missing service " + service);
      return [service, context[service]];
    })));
    let controller, preparing, starting, activating, bootstrapping, ready = false;
    let registrationAttempted = false;
    const owner = {
      name,
      routes: workspaceRoutes,
      initialView: Object.keys(workspaceRoutes).find(view => workspaceRoutes[view][3]?.home),
      eager: moduleHome === "true",
      bootstrap() {
        if (typeof startEnvironment !== "function") return;
        return bootstrapping ??= Promise.resolve().then(() => startEnvironment(scoped)).catch(error => {
          bootstrapping = undefined;
          throw error;
        });
      },
      get prepared() { return Boolean(controller); },
      get ready() { return ready; },
      prepare() {
        return preparing ??= (async () => {
          globalThis.performance?.mark?.("agrinest:owner:" + name + ":mount-start");
          // Fetch the requested entry alongside its CSS and HTML. Evaluate only after mount.
          const hint = document.createElement("link");
          if (hint.relList?.supports?.("modulepreload")) {
            hint.rel = "modulepreload";
            hint.href = url.href;
            document.head.append(hint);
            hint.onload = hint.onerror = () => hint.remove();
          }
          const [, mounted] = await Promise.all([
            prepareOwnerCatalog(catalogUrl),
            mountDiscoveredWorkspaces([name]),
          ]);
          if (mounted[0]?.status === "rejected") throw mounted[0].reason;
          await ownerStylePromises.get(name);
          // Markup may mount before its locale bank. Refresh captions after both settle.
          context.i18n?.applyDomTranslations?.();
          context.shell.refreshNavigation();
          globalThis.performance?.mark?.("agrinest:owner:" + name + ":mounted");
          globalThis.performance?.mark?.("agrinest:owner:" + name + ":import");
          const { register } = await import(url.href);
          if (typeof register !== "function") throw new Error("Missing workspace entry: " + name);
          registrationAttempted = true;
          controller = register(scoped);
          if (!controller) throw new Error("Invalid owner registration: " + name);
          globalThis.performance?.mark?.("agrinest:owner:" + name + ":registered");
        })().catch(error => {
          if (!registrationAttempted) preparing = undefined;
          throw error;
        });
      },
      start() {
        return starting ??= (async () => {
          await owner.prepare();
          await owner.bootstrap();
          const result = await controller.start?.();
          ready = true;
          globalThis.performance?.mark?.("agrinest:owner:" + name + ":ready");
          return result;
        })().catch(error => {
          if (!registrationAttempted) starting = undefined;
          throw error;
        });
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
        })().catch(error => {
          if (!registrationAttempted) activating = undefined;
          throw error;
        });
      },
      layout(...args) { return controller?.layout?.(...args); },
      leave(...args) { return controller?.leave?.(...args); },
      view(...args) { return controller?.view?.(...args); },
      detail(...args) { return controller?.detail?.(...args); },
    };
    return owner;
  }));
}
