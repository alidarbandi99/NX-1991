import "../../i18n/climate/i18n_register.js";
import { mountClimateWorkspace } from "./climate_workspace.js";
import { workspaceRoutes, setClimateModuleView } from "./climate_routes.js";

export function register({ i18n, shell, api, publicInfo }) {
  const climate = mountClimateWorkspace({
    api, i18n, publicInfo, onNavigate: (detail, options) => shell.show("climate", { detail, ...options }),
    onBack: () => shell.back("climate"),
  });
  return {
    routes: workspaceRoutes,
    layout(mode, key) { if(mode!=="climate"||key!=="online")climate.cancel(); setClimateModuleView(document, mode, key); },
    view(view) {
      if (view === "climate") climate.onView();
    },
    detail(view, key) { if (view === "climate") climate.renderDetail(key); },
  };
}
