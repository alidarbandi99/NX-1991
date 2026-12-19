import { applyPresentationTheme, applyPresentationScale } from "./platform_layout.js";
import { DEFAULT_THEME, DEFAULT_UI_SCALE } from "./constants.js";
import * as api from "./api.js";
import * as i18n from "../i18n/runtime.js";
import { createNotifications } from "./notifications.js";
import { createShellController } from "./shell.js";
import { mountSolarCalendar } from "./solar_calendar.js";
import { createDisplayUnits } from "./units.js";
import { discoverWorkspaces, mountDiscoveredWorkspaces, mountStartupNavigation, prepareOwnerCatalog, preloadHomeResources } from "./science_modules.js";

const notifications = createNotifications(i18n);
let startupControllersReady = false;
const mark = name => globalThis.performance?.mark?.(name);
let startupQueuedControl = null;
let startupPreviewVisible = false;
const startupSurfaces = [document.querySelector(".app-shell"), document.getElementById("mobileAppNavigation"), document.getElementById("mobileSharedHeader")].filter(Boolean);

function showStartupSurfaces() {
  i18n.applyDomTranslations();
  for (const surface of startupSurfaces) {
    surface.inert = false;
    surface.setAttribute("aria-busy", "true");
    surface.hidden = false;
  }
  document.querySelector("#appStartup strong").textContent = i18n.t("status.loadingData");
  document.documentElement.dataset.startupPreview = "";
  if (!startupPreviewVisible) document.addEventListener("click", queueStartupControl, true);
  startupPreviewVisible = true;
}
function queueStartupControl(event) {
  const control=event.target.closest("button, a, [data-route-view], [data-route-owner], [role=button]");
  if(!control||!startupSurfaces.some(surface=>surface.contains(control)))return;
  event.preventDefault();event.stopImmediatePropagation();
  startupQueuedControl=control;
  document.querySelector("#appStartup strong").textContent=i18n.t("status.loadingData");
}

function finishStartupSurfaces() {
  for (const surface of startupSurfaces) {
    surface.hidden = false;
    surface.inert = false;
    surface.removeAttribute("aria-busy");
  }
  startupPreviewVisible = false;
  document.documentElement.removeAttribute("data-startup-directory-preview");
  document.documentElement.removeAttribute("data-startup-preview");
  document.documentElement.removeAttribute("data-booting");
  document.removeEventListener("click",queueStartupControl,true);
  const pending=startupQueuedControl;startupQueuedControl=null;
  if(startupControllersReady&&pending?.isConnected)window.requestAnimationFrame(()=>pending.click());
}

async function firstPaintPreview() {
  // Static, generated owner metadata is independent of the Python/API runtime.
  let validManifest;
  mark("agrinest:startup-manifest-request");
  const controller = new AbortController();
  const deadline = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetch(new URL("../workspace-startup.json", import.meta.url), { signal: controller.signal });
    if (!response.ok) return;
    const manifest = await response.json();
    if (![1, 2].includes(manifest.schema) || !Array.isArray(manifest.domains) || !manifest.domains.every(name => typeof name === "string" && /^[a-z][a-z0-9_-]*$/.test(name))) return;
    validManifest = manifest;
    mark("agrinest:startup-manifest-ready");
    if (typeof manifest.home !== "string" || !manifest.domains.includes(manifest.home)) return manifest;
    mountStartupNavigation(manifest);
    preloadHomeResources(manifest);
    const [catalog, mounted] = await Promise.allSettled([
      prepareOwnerCatalog(new URL("../i18n/" + manifest.home + "/i18n_register.js", import.meta.url)),
      mountDiscoveredWorkspaces([manifest.home]),
    ]);
    if (catalog.status === "rejected") console.warn("Home catalog unavailable", catalog.reason);
    if (mounted.status === "rejected") throw mounted.reason;
    if (mounted.value[0]?.status === "rejected") throw mounted.value[0].reason;
    mountStartupNavigation(manifest);
    const root = Array.from(document.querySelectorAll("[data-module-name][data-module-home]"))
      .find(node => node.dataset.moduleName === manifest.home);
    if (!root) return manifest;
    document.documentElement.removeAttribute("data-startup-directory-preview");
    document.getElementById("workspaceDirectory")?.classList.add("is-hidden");
    document.querySelector(".app-shell").dataset.workspace = root.dataset.workspaceOwner || manifest.home;
    showStartupSurfaces();
    // Two frame callbacks permit a real painted frame before requesting Python.
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    mark("agrinest:first-home-paint");
    return manifest;
  } catch (error) {
    // Metadata is an optimization, never a new mandatory dependency.
    console.warn("Startup preview unavailable", error);
    return validManifest;
  } finally {
    clearTimeout(deadline);
  }
}

async function init() {
  applyPresentationTheme(DEFAULT_THEME);
  applyPresentationScale(DEFAULT_UI_SCALE);
  notifications.setApiStatus(i18n.t("status.loadingData"), "loading");
  const errors = [];
  function failed(error) {
    const message = i18n.t("errors.unknown");
    errors.push({ error, message });
    notifications.reportError(error, message);
  }
  // A slow resource must not leave the full-screen logo indefinitely.
  // The generic directory is a shell-owned loading surface, not a fake home.
  const previewDeadline = setTimeout(() => {
    if (startupPreviewVisible || !document.documentElement.hasAttribute("data-booting")) return;
    document.documentElement.dataset.startupDirectoryPreview = "";
    document.getElementById("workspaceDirectory")?.classList.remove("is-hidden");
    showStartupSurfaces();
    mark("agrinest:shell-preview");
  }, 1200);
  const startupManifest = await firstPaintPreview();
  clearTimeout(previewDeadline);
  // Fall back to the live catalogue only if the generated metadata is absent.
  const info = startupManifest ?? await api.fetchAppInfo();
  const domains = info.domains;
  const display = createDisplayUnits(startupManifest?.units);
  mountStartupNavigation(startupManifest);
  const mounted = startupManifest?.schema === 2 ? [] : await mountDiscoveredWorkspaces(domains).catch(error => { failed(error); return []; });
  for (const item of mounted) if (item.status === "rejected") failed(item.reason);
  mark("agrinest:workspaces-mounted");
  const workspaces = [];
  const shell = createShellController({ i18n, workspaces, onError: failed });
  const entries = await discoverWorkspaces(domains, { api, shell, notifications, i18n, display }, failed);
  for (const item of entries) {
    if (item.status === "rejected") { failed(item.reason); continue; }
    if (item.value) workspaces.push(item.value);
  }
  mark("agrinest:workspace-declarations-loaded");
  // Only the home owner mounts at startup; optional environment hooks restore
  // public preferences without loading their private HTML or controllers.
  const eager = workspaces.filter(owner => owner.eager);
  const prepared = await Promise.allSettled(eager.map(owner => owner.prepare()));
  prepared.forEach((result, index) => {
    if (result.status === "rejected") {
      failed(result.reason);
      const ownerIndex = workspaces.indexOf(eager[index]);
      if (ownerIndex >= 0) workspaces.splice(ownerIndex, 1);
    }
  });
  shell.mount({ version: info?.version });
  mountSolarCalendar(i18n);
  i18n.onLocaleChange(notifications.refreshApiStatus);
  clearTimeout(previewDeadline);
  startupControllersReady = true;
  finishStartupSurfaces();
  mark("agrinest:shell-interactive");
  await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  const liveMetadata = Promise.all([
    api.fetchAppInfo().then(live => {
      shell.setVersion(live.version);
      mark("agrinest:app-info-ready");
      mark("agrinest:engine-ready");
    }).catch(failed),
    api.fetchUnitDefinitions(i18n.t("errors.loadUnitSchema")).then(display.configure).catch(failed),
  ]);
  const started = await Promise.allSettled([
    ...eager.filter(owner => owner.prepared).map(owner => owner.start()),
    ...workspaces.filter(owner => !owner.eager).map(owner => owner.bootstrap()),
  ]);
  await liveMetadata;
  const pending = [];
  for (const result of started) {
    if (result.status === "rejected") failed(result.reason);
    else if (Array.isArray(result.value)) errors.push(...result.value);
    else if (result.value?.pending) {
      errors.push(...result.value.errors);
      pending.push(result.value.pending);
    }
  }
  mark("agrinest:eager-controllers-ready");
  // Navigation is already interactive. Do not reset another owner's
  // visible loading state while background startup requests finish.
  for (const result of await Promise.allSettled(pending)) {
    if (result.status === "rejected") failed(result.reason);
    else errors.push(...result.value);
  }
  mark("agrinest:api-ready");
  notifications.finishStartup(errors);
}

init().catch(error => {
  notifications.reportError(error, i18n.t("errors.unknown"));
  notifications.setApiStatus(i18n.t("status.dataIncomplete"), "error");
  if (!startupControllersReady) {
    document.getElementById("workspaceDirectory")?.classList.remove("is-hidden");
    finishStartupSurfaces();
  }
});
