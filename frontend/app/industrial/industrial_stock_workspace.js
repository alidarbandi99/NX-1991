import "../../i18n/industrial/i18n_register.js";
import "../../i18n/industrial/private_interface_labels.js";
import { createTextElement } from "../dom.js";
import { createSensorMonitorView } from "./sensor_monitor_view.js";
import { equipmentProfileControls } from "./equipment_profile_view.js";
import * as api from "./api_v1.js";

// Standalone read-only equipment workspace. No recipe, tank plan or science inputs.
export function createIndustrialEquipmentWorkspace({ panel, i18n, notifications, textElement }) {
  const request = {};
  const monitor = createSensorMonitorView({ api, t: i18n.t, textElement, getLocale: i18n.getLocale });
  const equipment = equipmentProfileControls({ api, t: i18n.t, textElement, request,
    clear: () => monitor.stop(), notifications, onGatewayRead: () => {}, onProfileChange: () => monitor.refresh() });
  panel.append(equipment.panel, monitor.panel);
  return { close: () => monitor.stop(), refresh: () => monitor.refresh() };
}

export function register({ i18n, notifications }) {
  let workspace;
  return {
    routes: { industrial: ["industrial", "industrial", null, { label: "home.automation" }] },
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
