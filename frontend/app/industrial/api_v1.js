import { postJson } from "../../runtime/json.js";

export const planStocks = (payload, message) => postJson("/stock-solutions/plan", payload, message);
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
export const migrateStockSettings = (settings, message) => postJson("/stock-solutions/migrate-settings", { settings }, message);
