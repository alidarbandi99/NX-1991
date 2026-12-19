import "../../i18n/settings/i18n_register.js";
import { mountSettingsOverview } from "./settings_overview.js";
import { workspaceRoutes } from "./settings_routes.js";
import { qs } from "../dom.js";
import { startDisplayPreferences } from "./display_preferences.js";
export { createSettingsController } from "./display_preferences.js";

export function register({ display, shell, notifications, i18n, api }) {
  let overview;
  const workspace = qs("#mobileSettings");
  const controls = qs(".rail-settings");
  const home = document.createComment("settings-controls");
  controls?.before(home);
  return {
    layout(mode) {
      const active = mode === "settings";
      workspace.classList.toggle("is-hidden", !active);
      if (active && controls) {
        controls.open = true;
        workspace.append(controls);
      } else if (controls?.parentElement === workspace) home.after(controls);
    },
    routes: workspaceRoutes,
    async start() {
      const settings = await startDisplayPreferences({ display, i18n, notifications });
      settings.attachControls();
      overview = mountSettingsOverview({ i18n, shell, api, settings });
    },
    leave(view) { if (view === "settings") overview?.leaveDetail(); },
    detail(view, key) { if (view === "settings") overview?.renderDetail(key); },
  };
}
