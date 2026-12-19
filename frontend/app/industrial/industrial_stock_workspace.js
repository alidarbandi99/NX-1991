import { workspaceRoutes } from "./routes.js";
import "../../i18n/industrial/i18n_register.js";
import { createTextElement } from "../dom.js";
import { createSensorMonitorView } from "./sensor_monitor_view.js";
import { equipmentProfileControls } from "./equipment_profile_view.js";
import { createManualAcidSimulation } from "./manual_acid_simulation.js";
import { createInjectionExecutionView } from "./injection_execution_view.js";
import * as api from "./api_v1.js";

// Standalone read-only equipment workspace. No recipe, tank plan or science inputs.
export function createIndustrialEquipmentWorkspace({ panel, i18n, notifications, textElement }) {
  const request = {};
  const monitor = createSensorMonitorView({ api, t: i18n.t, textElement, getLocale: i18n.getLocale });
  const equipment = equipmentProfileControls({ api, t: i18n.t, textElement, request,
    clear: () => monitor.stop(), notifications, onGatewayRead: () => {}, onProfileChange: () => { monitor.stop(); monitor.refresh(); } });
  const simulation = createManualAcidSimulation({api, t: i18n.t, getLocale: i18n.getLocale});
  const execution = createInjectionExecutionView({api,t:i18n.t,getLocale:i18n.getLocale,notifications});
  panel.append(equipment.panel, monitor.panel, simulation.panel, execution.panel);
  return { close: () => { execution.close(); simulation.close(); monitor.stop(); }, refresh: () => monitor.refresh() };
}

export function register({ i18n, notifications }) {
  let workspace;
  return {
    routes: workspaceRoutes,
    layout(mode) { document.getElementById("industrialWorkspace")?.classList.toggle("is-hidden", mode !== "industrial"); },
    leave(view) { if (view === "industrial") workspace?.close(); },
    view(view) {
      if (view !== "industrial") return;
      workspace ??= createIndustrialEquipmentWorkspace({
        panel: document.getElementById("industrialEquipmentHost"), i18n, notifications, textElement: createTextElement,
      });
      workspace.refresh();
    },
  };
}
