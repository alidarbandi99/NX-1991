import "../../i18n/climate/i18n_register.js";
import { mountClimateWorkspace } from "./climate_workspace.js";
import { climateDetailKeys, climateNavigationEvents, setClimateModuleView } from "./climate_routes.js";

export function register({ i18n, shell, api }) {
  const climate = mountClimateWorkspace({
    api, i18n, onNavigate: (detail, options) => shell.show("climate", { detail, ...options }),
    onBack: () => shell.back("climate"),
  });
  return {
    routes: { climate: ["climate", "climate-overview", climateDetailKeys, { label: "contextTools.climate", tab: "climate", top: true }] },
    layout(mode, key) { setClimateModuleView(document, mode, key); },
    view(view) {
      if (view === "climate") document.dispatchEvent(new window.Event(climateNavigationEvents.overviewOpen));
    },
    detail(view, key) { if (view === "climate") climate.renderDetail(key); },
  };
}
