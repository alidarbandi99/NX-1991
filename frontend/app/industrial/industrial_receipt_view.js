import { exchangeGatewayReceiptProbe, receiptTransportKind, selectWebGatewayDevice } from "./ble_gateway.js";
import { isLocalRuntime } from "../../runtime/client.js";
import { diagnosticLabel, diagnosticWarning, industrialError } from "./industrial_display.js";

let receiptTransferActive = false;

export function receiptProbeControls({ report, profile, api, textElement, current, t, onOutcome, simulation = false }) {
  const request = report.plc_panel_request?.request;
  const binding = profile?.ble_binding;
  const valid = () => current() && Number.isFinite(request?.issued_at_s) &&
    Number.isFinite(request.expires_at_s) && request.issued_at_s <= Date.now()/1000 &&
    Date.now()/1000 < request.expires_at_s;
  const record = message => {
    status.textContent = message;
    onOutcome?.(message);
  };
  if (request?.route !== "ble" || !(simulation ? binding?.simulation_request_uuid : binding?.receipt_probe_uuid)) return [];
  const label = t(simulation ? "industrial.sendSimulation" : "industrial.testReceipt");
  const button = textElement("button", label, "btn btn--outline");
  button.type = "button";
  button.id = simulation ? "stockSendSimulationRequest" : "stockTestReceipt";
  const status = textElement("p", "");
  status.setAttribute("role", "status");
  button.addEventListener("click", async () => {
    if (button.disabled) return;
    if (!valid()) {
      button.disabled = true;
      status.textContent = t("industrial.warning.panel_receipt_request_mismatch_or_expired");
      return;
    }
    if (receiptTransferActive) {
      status.textContent = t("industrial.busy");
      return;
    }
    receiptTransferActive = true;
    button.disabled = true;
    let exchangeStarted = false;
    try {
      const transport = receiptTransportKind(isLocalRuntime());
      const windowsDesktop = transport === "windows";
      const device = transport === "web" ? await selectWebGatewayDevice(binding) : null;
      if (!valid()) return;
      const transfer = simulation && !windowsDesktop
        ? await api.prepareSimulationRequest({ profile, reference: request }, t("industrial.stock.failed")) : null;
      if (!valid()) return;
      exchangeStarted = true;
      const result = windowsDesktop
        ? await api.exchangeWindowsReceiptProbe({ profile, reference: request, simulation }, t("industrial.stock.failed"))
        : await exchangeGatewayReceiptProbe(binding, request,
          globalThis.navigator?.bluetooth, globalThis.crypto, undefined, valid, transfer, device);
      if (!valid()) return;
      const before = result.previous_evidence;
      const evaluated_at_s = Date.now() / 1000;
      const initial = await api.reviewGatewayFrame({ profile, evaluated_at_s, frame: before.frame, proof: before.proof },
        t("industrial.stock.failed"));
      if (!valid()) return;
      if (initial.accepted !== true || initial.device_authentication_verified !== true || !initial.checkpoint) throw new Error(t("industrial.initialEvidence"));
      const review = await api.acceptGatewayFrame({ profile, frame: result.frame, proof: result.proof,
        previous: initial.checkpoint, panel_receipt_reference: request }, t("industrial.stock.failed"));
      if (!valid()) return;
      if (review.accepted !== true || review.device_authentication_verified !== true || review.panel_receipt_review?.matched !== true
          || review.history_persisted !== true || review.boot_recovered !== false
          || review.hardware_command !== false) throw new Error(t("industrial.receiptRejected"));
      record(t("industrial.receiptConfirmed", {
        status: diagnosticLabel(t, "status", review.panel_receipt_review.status),
      }));
    } catch (error) {
      if (current()) {
        record([t("industrial.receiptFailed"), industrialError(t, error)].filter(Boolean).join(" · "));
      }
    } finally {
      receiptTransferActive = false;
      if (!valid() && status.isConnected) record(t("industrial.warning.panel_receipt_request_mismatch_or_expired"));
      // Only allow an explicit retry before any exchange could reach the PLC.
      if (!exchangeStarted && valid()) button.disabled = false;
    }
  });
  return [button, status];
}

export function panelRequestStatus(report, textElement, t) {
  const request = report.plc_panel_request;
  const receipt = report.gateway_review?.panel_receipt_review;
  const rows = [];
  if (request) rows.push(textElement("p", t("industrial.requestStatus", {
    status: diagnosticLabel(t, "status", request.status),
    reasons: (request.reasons??report.stop_reasons??[]).map(reason => diagnosticWarning(t, reason)).join(" "),
  })));
  if (receipt) rows.push(textElement("p", t("industrial.bleReceiptStatus", {
    status: diagnosticLabel(t, "status", receipt.status),
    reasons: (receipt.reasons??[]).map(reason => diagnosticWarning(t, reason)).join(" "),
  })));
  return rows;
}
