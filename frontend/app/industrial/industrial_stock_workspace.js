import equipmentMessages from "../../i18n/industrial/catalog.js";
import { createSensorMonitorView } from "./sensor_monitor_view.js";
import { equipmentProfileControls } from "./equipment_profile_view.js";
import * as api from "./api_v1.js";

// Standalone read-only equipment workspace. No recipe, tank plan or science inputs.
export function createIndustrialEquipmentWorkspace({ panel, i18n, notifications, textElement }) {
  i18n.registerDomainMessages(equipmentMessages);
  const request = {};
  const monitor = createSensorMonitorView({ api, t: i18n.t, textElement, getLocale: i18n.getLocale });
  const equipment = equipmentProfileControls({ api, t: i18n.t, textElement, request,
    clear: () => monitor.stop(), notifications, onGatewayRead: () => {}, onProfileChange: () => monitor.refresh() });
  panel.append(equipment.panel, monitor.panel);
  return { close: () => monitor.stop(), refresh: () => monitor.refresh() };
}
