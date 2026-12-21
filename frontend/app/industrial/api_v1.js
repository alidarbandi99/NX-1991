import { getJson, postJson } from "../../runtime/json.js";

export const validateEquipmentProfile = (payload, message) => postJson("/stock-solutions/equipment-profile/validate", payload, message);
export const convertFlowmeterSample = (payload, message) => postJson("/stock-solutions/flowmeter/convert", payload, message);
export const probeWiredConnection = (payload, message) => postJson("/stock-solutions/modbus/connection-probe", payload, message);
export const previewModbusRead = (payload, message) => postJson("/stock-solutions/modbus/read-preview", payload, message);
export const readWiredMonitor = (payload, message) => postJson("/stock-solutions/modbus/monitor", payload, message);
export const prepareSimulationRequest = (payload, message) =>
  postJson("/stock-solutions/gateway/simulation-request", payload, message);
export const exchangeWindowsReceiptProbe = (payload, message) =>
  postJson("/stock-solutions/gateway/windows-receipt-probe", payload, message);
export const reviewGatewayFrame = (payload, message) => postJson("/stock-solutions/gateway/review", payload, message);
export const acceptGatewayFrame = (payload, message) => postJson("/stock-solutions/gateway/accept", payload, message);
// C16 private observation replay.
export const traceAcidFeedback = (payload, message) => postJson("/stock-solutions/acid-feedback/trace", payload, message);
export const replayAcidSimulation = (payload, message) => traceAcidFeedback(payload, message);

export const industrialRuntimeCapabilities = (message) => getJson("/stock-solutions/industrial-runtime/capabilities", message);
export const rehearseInjection = (payload, message) => postJson('/stock-solutions/industrial-runtime/injection-rehearsal', payload, message);

// Explicit caller action only; the public contract checks numeric structure.
import { readNumericDocument } from '../../runtime/data_contract.js';
export const reviewNumericHandoff = (document, message) => {
  const values = readNumericDocument(document, 'agrinest.injection.numeric.v1', 'values');
  return postJson('/stock-solutions/industrial-runtime/numeric-handoff',
    { schema: 'agrinest.injection.numeric.v1', values }, message);
};

export const reviewVolume = (payload,message) => postJson("/stock-solutions/industrial-runtime/volume-review",payload,message);
export const reviewExpansion = (payload,message) => postJson("/stock-solutions/industrial-runtime/expansion-review",payload,message);

export const reviewObservations = (payload,message) =>
  postJson("/stock-solutions/industrial-runtime/observation-review",payload,message);

export const reviewPanel = (payload,message) =>
  postJson("/stock-solutions/industrial-runtime/panel-review",payload,message);
