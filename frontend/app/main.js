import { applyPresentationTheme, applyPresentationScale } from "./platform_layout.js";
import { DEFAULT_THEME, DEFAULT_UI_SCALE } from "./constants.js";
import * as api from "./api.js";
import * as i18n from "../i18n/runtime.js";
import { createNotifications } from "./notifications.js";
import { createShellController } from "./shell.js";
import { mountSolarCalendar } from "./solar_calendar.js";
import { createDisplayUnits } from "./units.js";
import { discoverWorkspaces } from "./science_modules.js";

const notifications = createNotifications(i18n);
let startupControllersReady = false;
let startupQueuedControl = null;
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
  document.addEventListener("click", queueStartupControl, true);
}
function queueStartupControl(event) {
  const control=event.target.closest("button, a, [data-route-view], [data-route-owner], [role=button]");
  if(!control||!startupSurfaces.some(surface=>surface.contains(control)))return;
  if(control.hasAttribute("data-startup-navigation")){
    startupQueuedControl=null;return;
  }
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
  document.documentElement.removeAttribute("data-startup-preview");
  document.documentElement.removeAttribute("data-booting");
  document.removeEventListener("click",queueStartupControl,true);
  const pending=startupQueuedControl;startupQueuedControl=null;
  if(startupControllersReady&&pending?.isConnected)window.requestAnimationFrame(()=>pending.click());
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
  const [info, definitions] = await Promise.all([
    api.fetchAppInfo().catch(failed),
    api.fetchUnitDefinitions(i18n.t("errors.loadUnitSchema")).catch(failed),
  ]);
  const display = createDisplayUnits(definitions);
  const workspaces = [];
  const shell = createShellController({ i18n, workspaces, onError: failed });
  const entries = await discoverWorkspaces(info?.domains);
  for (const item of entries) {
    if (item.status === "rejected") { failed(item.reason); continue; }
    if (!item.value) continue;
    try {
      workspaces.push(item.value({ api, shell, notifications, i18n, display }));
    } catch (error) {
      failed(error);
    }
  }
  shell.mount({ version: info?.version });
  showStartupSurfaces();
  mountSolarCalendar(i18n);
  i18n.onLocaleChange(notifications.refreshApiStatus);
  const started = await Promise.allSettled(workspaces.map(async owner => owner.start?.()));
  const pending = [];
  for (const result of started) {
    if (result.status === "rejected") failed(result.reason);
    else if (Array.isArray(result.value)) errors.push(...result.value);
    else if (result.value?.pending) {
      errors.push(...result.value.errors);
      pending.push(result.value.pending);
    }
  }
  startupControllersReady = true;
  // Navigation depends only on mounted controllers. Background results
  // still contribute to the public readiness indicator.
  finishStartupSurfaces();
  for (const result of await Promise.allSettled(pending)) {
    if (result.status === "rejected") failed(result.reason);
    else errors.push(...result.value);
  }
  notifications.finishStartup(errors);
}

init().catch(error => {
  notifications.reportError(error, i18n.t("errors.unknown"));
  notifications.setApiStatus(i18n.t("status.dataIncomplete"), "error");
  if (!startupControllersReady) finishStartupSurfaces();
});
