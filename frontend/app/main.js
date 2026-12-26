import { createPublicInformation } from "./public_information.js";
import { applyPresentationTheme, applyPresentationScale } from "./platform_layout.js";
import { DEFAULT_THEME, DEFAULT_UI_SCALE, THEME_STORAGE_KEY, migrateTheme, FALLBACK_UI_SCALES } from "./constants.js";
import * as api from "./api.js";
import * as i18n from "../i18n/runtime.js";
import { createNotifications } from "./notifications.js";
import { createShellController } from "./shell.js";
import { mountSolarCalendar } from "./solar_calendar.js";
import { storageGet } from "./storage.js";
import { createDisplayUnits } from "./units.js";
import { discoverWorkspaces, mountDiscoveredWorkspaces, mountStartupNavigation, preloadHomeResources, preloadRouteEntries } from "./science_modules.js";

const notifications = createNotifications(i18n);
let startupControllersReady = false;
const mark = name => globalThis.performance?.mark?.(name);
const startupSurfaces = [document.querySelector(".app-shell"), document.getElementById("mobileAppNavigation"), document.getElementById("mobileSharedHeader")].filter(Boolean);

function finishStartupSurfaces() {
  for (const surface of startupSurfaces) {
    surface.hidden = false;
    surface.removeAttribute("inert");
    surface.removeAttribute("aria-busy");
  }
  document.documentElement.removeAttribute("data-startup-directory-preview");
  document.documentElement.removeAttribute("data-startup-preview");
  document.documentElement.removeAttribute("data-booting");
}

async function loadStartupManifest() {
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
    mountStartupNavigation(manifest);
    preloadHomeResources(manifest);
    preloadRouteEntries(manifest);
    // Do not await private dashboard HTML, its styles or translation catalogue.
    // They are not required to operate the shell's real module directory.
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
  applyPresentationTheme(migrateTheme(storageGet(THEME_STORAGE_KEY, DEFAULT_THEME)));
  const scale = Number(storageGet("horticalc.uiScale", DEFAULT_UI_SCALE));
  applyPresentationScale(FALLBACK_UI_SCALES.includes(scale) ? scale : DEFAULT_UI_SCALE);
  i18n.applyDomTranslations();
  notifications.setApiStatus(i18n.t("status.loadingData"), "loading");
  const errors = [];
  function failed(error) {
    const message = i18n.t("errors.unknown");
    errors.push({ error, message });
    notifications.reportError(error, message);
  }
  const startupManifest = await loadStartupManifest();
  // Fall back to the live catalogue only if the generated metadata is absent.
  const info = startupManifest ?? await api.fetchAppInfo();
  const domains = info.domains;
  const display = createDisplayUnits(startupManifest?.units);
  const mounted = startupManifest?.schema === 2 ? [] : await mountDiscoveredWorkspaces(domains).catch(error => { failed(error); return []; });
  for (const item of mounted) if (item.status === "rejected") failed(item.reason);
  mark("agrinest:workspaces-mounted");
  const workspaces = [];
  const shell = createShellController({ i18n, workspaces, onError: failed });
  const publicInfo = createPublicInformation({onError:failed});
  const entries = await discoverWorkspaces(domains, { api, shell, notifications, i18n, display, publicInfo }, failed);
  for (const item of entries) {
    if (item.status === "rejected") { failed(item.reason); continue; }
    if (item.value) workspaces.push(item.value);
  }
  mark("agrinest:workspace-declarations-loaded");
  // Mount the shell and real directory before any private home resources.
  // Route entries are lightweight; owner registration, styles, translations
  // and Python requests remain outside the interactive startup critical path.
  const eager = workspaces.filter(owner => owner.eager);
  shell.mount({ version: info?.version, deferHome: true });
  mountSolarCalendar(i18n);
  i18n.onLocaleChange(notifications.refreshApiStatus);
  i18n.applyDomTranslations();
  // The shell and module directory are usable at once; the home loads behind
  // the shell's small loading notice.
  startupControllersReady = true;
  finishStartupSurfaces();
  mark("agrinest:shell-interactive");
  shell.setInitialHomeLoading(true);
  const homes = Promise.allSettled(eager.map(owner => owner.start()));
  const liveMetadata = Promise.all([
    (startupManifest ? api.fetchAppInfo() : Promise.resolve(info)).then(live => {
      shell.setVersion(live.version);
      mark("agrinest:app-info-ready");
      mark("agrinest:engine-ready");
    }).catch(failed),
    api.fetchUnitDefinitions(i18n.t("errors.loadUnitSchema")).then(display.configure).catch(failed),
  ]);
  const backgroundStarts = Promise.allSettled(workspaces.filter(owner => !owner.eager).map(owner => owner.bootstrap()));
  const homeResults = await homes;
  if (homeResults.some(result => result.status === "fulfilled")) {
    // showInitialHome checks the navigation ticket captured by mount.
    try {
      const shown = await shell.showInitialHome();
      i18n.applyDomTranslations();
      if (shown) requestAnimationFrame(() => requestAnimationFrame(() => mark("agrinest:first-home-paint")));
    } catch (error) { failed(error); }
  }
  shell.setInitialHomeLoading(false);
  const started = [...homeResults, ...await backgroundStarts];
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
