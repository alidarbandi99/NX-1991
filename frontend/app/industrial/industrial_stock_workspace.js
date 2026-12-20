import { workspaceRoutes } from "./routes.js";
import "../../i18n/industrial/i18n_register.js";
import { createTextElement } from "../dom.js";
import { createSensorMonitorView } from "./sensor_monitor_view.js";
import { equipmentProfileControls, equipmentProfileCurrent } from "./equipment_profile_view.js";
import { createManualAcidSimulation } from "./manual_acid_simulation.js";
import { createInjectionExecutionView } from "./injection_execution_view.js";
import { createVolumeReviewView } from "./volume_review_view.js";
import * as api from "./api_v1.js";

// Standalone read-only equipment workspace. No recipe, tank plan or science inputs.
export function createIndustrialEquipmentWorkspace({ panel, i18n, notifications, textElement }) {
  const request = {};
  const monitor = createSensorMonitorView({ api, t: i18n.t, textElement, getLocale: i18n.getLocale });
  let volume;
  const equipment = equipmentProfileControls({ api, t: i18n.t, textElement, request,
    clear: () => { monitor.stop(); volume?.close(); }, notifications, onGatewayRead: () => {}, onProfileChange: () => { volume?.close(); monitor.stop(); monitor.refresh(); } });
  const simulation = createManualAcidSimulation({api, t: i18n.t, getLocale: i18n.getLocale});
  const execution = createInjectionExecutionView({api,t:i18n.t,getLocale:i18n.getLocale,notifications});
  volume = createVolumeReviewView({api,t:i18n.t,getLocale:i18n.getLocale,getProfile:()=>{
    const profile=request.equipment_profile;
    return profile && equipment.panel.dataset.profilePending!=="true" && equipment.panel.dataset.wiredPending!=="true"
      && equipmentProfileCurrent(profile) ? structuredClone(profile) : null;
  }});
  panel.append(equipment.panel, monitor.panel, simulation.panel, execution.panel, volume.panel);
  return { close: () => { volume.close(); execution.close(); simulation.close(); monitor.stop(); }, refresh: () => monitor.refresh() };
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
