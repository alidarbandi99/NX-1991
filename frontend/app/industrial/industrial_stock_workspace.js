import {sessionEvidence} from "./session_evidence.js";
import { observationReview } from "./observation_review.js";
import { processConversion } from "./process_conversion.js";
import { workspaceRoutes } from "./routes.js";
import "../../i18n/industrial/i18n_register.js";
import { createTextElement } from "../dom.js";
import { createSensorMonitorView } from "./sensor_monitor_view.js";
import { equipmentProfileControls, equipmentProfileCurrent } from "./equipment_profile_view.js";
import { createManualAcidSimulation } from "./manual_acid_simulation.js";
import { createInjectionExecutionView } from "./injection_execution_view.js";
import { createVolumeReviewView } from "./volume_review_view.js";
import { diagnosticLabel, industrialDateTime } from "./industrial_display.js";
import { industrialReportActions } from "./industrial_report_actions.js";
import { numberFormatter } from "../formatting.js";
import * as api from "./api_v1.js";

// Standalone read-only equipment workspace. No recipe, tank plan or science inputs.
export function createIndustrialEquipmentWorkspace({ panel, i18n, notifications, textElement }) {
  const request = {};
  const monitor = createSensorMonitorView({ api, t: i18n.t, textElement, getLocale: i18n.getLocale });
  let volume,conversion,observations,evidence;
  const snapshot = document.createElement("section");
  const body = document.createElement("pre");
  body.style.whiteSpace = "pre-wrap";
  const title = () => i18n.t("industrial.volume.snapshot");
  const actions = industrialReportActions({
    t:i18n.t, getLocale:i18n.getLocale, title,
    filename:"industrial-gateway-snapshot", readText:()=>body.textContent || null,
  });
  snapshot.hidden = true;
  snapshot.append(body,actions.panel);
  function showGateway(event) {
    snapshot.hidden = true;
    body.textContent = "";
    actions.refresh();
    const review = event?.review;
    if (review?.accepted !== true || review.device_authentication_verified !== true ||
        review.hardware_command !== false || review.automatic_restart_allowed !== false ||
        review.live_measurement !== false || !equipmentProfileCurrent(event.profile)) return;
    const checkpoint = review.checkpoint;
    const locale = i18n.getLocale();
    const fmt = numberFormatter(locale,{maximumFractionDigits:4});
    const lines = [title(),event.profile.profile_id+" · #"+fmt.format(checkpoint.sequence)];
    for (const [channel,time] of Object.entries(checkpoint.sample_times)) {
      lines.push(channel+" · "+industrialDateTime(time,locale));
    }
    for (const [name,sensor] of Object.entries(review.process_observations ?? {})) {
      const reading = sensor.status === "valid" && Number.isFinite(sensor.value) && sensor.unit
        ? fmt.format(sensor.value)+" "+sensor.unit : "—";
      lines.push([name,reading,diagnosticLabel(i18n.t,"status",sensor.status),
        industrialDateTime(checkpoint.process_times?.[name],locale)].join(" · "));
    }
    if (review.panel_receipt_review) lines.push("PLC · "+diagnosticLabel(i18n.t,"status",review.panel_receipt_review.status));
    body.textContent = lines.join("\n");
    snapshot.hidden = false;
    actions.refresh();
  }
  const equipment = equipmentProfileControls({ api, t: i18n.t, textElement, request,
    clear: () => { monitor.stop(); evidence?.close(); observations?.close(); showGateway(null); volume?.close(); conversion?.close(); }, notifications, onGatewayRead: showGateway, onProfileChange: () => { evidence?.close(); observations?.close(); showGateway(null); volume?.close(); conversion?.close(); monitor.stop(); monitor.refresh(); } });
  const simulation = createManualAcidSimulation({api, t: i18n.t, getLocale: i18n.getLocale});
  const execution = createInjectionExecutionView({api,t:i18n.t,getLocale:i18n.getLocale,notifications});
  const getProfile=()=>{
    const profile=request.equipment_profile;
    return profile && equipment.panel.dataset.profilePending!=="true" && equipment.panel.dataset.wiredPending!=="true"
      && equipmentProfileCurrent(profile) ? structuredClone(profile) : null;
  };
  evidence=sessionEvidence({api,i18n,textElement,getProfile});
  observations=observationReview({api,i18n,getProfile});
  conversion=processConversion({getProfile,t:i18n.t,getLocale:i18n.getLocale});
  volume=createVolumeReviewView({api,t:i18n.t,getLocale:i18n.getLocale,getProfile});
  panel.append(equipment.panel, snapshot, monitor.panel, conversion.panel, simulation.panel, execution.panel, observations.panel, evidence.panel, volume.panel);
  return { close: () => { equipment.closeGateway(); evidence.close(); observations.close(); showGateway(null); conversion.close(); volume.close(); execution.close(); simulation.close(); monitor.stop(); }, refresh: () => monitor.refresh() };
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
