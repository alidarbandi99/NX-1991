import { createAcidFeedbackView, acidSensorInputs } from "./acid_feedback_view.js";
import { panelRequestStatus, receiptProbeControls } from "./industrial_receipt_view.js";
import { parseAssayInput } from "./formatting.js";

import { diagnosticWarning, industrialText, industrialError } from "./industrial_display.js";
import { feedbackTable } from "./injection_feedback_view.js";
import { applyAcidReceipt, applyPanelIntent, applyPanelReceiptReference, preparedReference, panelRequestFields, modeControls, observationForm } from "./injection_session_fields.js";

export function createSessionPreviewView({ getEquipment = () => null, direct = false, api, t, textElement, activeTankIds = [], getPayload, isCurrent, requestGate, notifications, getConfirmedAcidReceipt = () => null }) {
  const panel = document.createElement("details");
  panel.id = "stockSessionPreview";
  const mode = document.createElement("select");
  mode.id = "stockSessionMode";
  for (const value of ["proportional", "fixed_session", "target_ec", "hybrid"]) {
    mode.add(new window.Option(t("stock.sessionMode." + value), value));
  }
  const label = textElement("label", t("stock.sessionMode") + " ");
  label.append(mode);
  const input = document.createElement("textarea");
  input.id = "stockSessionInput";
  input.className = "input-field";
  input.rows = 10;
  input.setAttribute("aria-label", t("stock.sessionInput"));
  input.placeholder = t("stock.sessionInput");
  const calculate = textElement("button", t("stock.sessionCalculate"), "btn btn--outline");
  calculate.type = "button";
  calculate.id = "stockSessionCalculate";
  const industrial = textElement("button", t("industrial.review"), "btn btn--outline");
  industrial.type = "button";
  industrial.id = "stockIndustrialReview";
  const acidReview = textElement("button", t("industrial.reviewAcid"), "btn btn--outline");
  acidReview.type = "button";
  acidReview.id = "stockAcidPumpReview";
  const output = textElement("section", "");
  output.id = "stockSessionResult";
  const clear = () => {
    requestGate.invalidate();
    output.replaceChildren();
    industrialFingerprint = null;
    pendingFingerprint = null;
    confirmIndustrial.disabled = true;
  };
  const panelRequest = panelRequestFields(textElement, clear, t);
  const observations = observationForm({ textElement, clear, input, getEquipment,
    channels: direct ? ["direct"] : activeTankIds, direct, t });
  const methodControls = modeControls({ mode, t, textElement, clear });
  const gatewayButton = textElement("button", t("stock.gatewayUsePreview"), "btn btn--outline");
  gatewayButton.type = "button";
  gatewayButton.id = "stockSessionUseGateway";
  gatewayButton.disabled = true;
  const leaveGateway = textElement("button", t("industrial.returnEntered"), "btn btn--outline");
  leaveGateway.type = "button";
  leaveGateway.id = "stockSessionLeaveGateway";
  leaveGateway.hidden = true;
  leaveGateway.addEventListener("click", () => {
    useGateway = false;
    leaveGateway.hidden = true;
    gatewayStatus.textContent = "";
    clear();
  });
  const gatewayStatus = textElement("p", "");
  gatewayStatus.setAttribute("role", "status");
  let snapshot = null;
  let lastPanelReference = null;
  let useGateway = false;
  let industrialFingerprint = null;
  const confirmIndustrial = textElement("button", t("industrial.confirm"), "btn btn--outline");
  confirmIndustrial.type = "button";
  confirmIndustrial.id = "stockIndustrialConfirm";
  confirmIndustrial.disabled = true;
  let pendingFingerprint = null;
  confirmIndustrial.addEventListener("click", () => {
    if (!pendingFingerprint || !isCurrent()) return;
    industrialFingerprint = pendingFingerprint;
    review(true);
  });
  function setGatewaySnapshot(value) {
    snapshot = value;
    useGateway = false;
    leaveGateway.hidden = true;
    gatewayButton.disabled = !value;
    gatewayStatus.textContent = "";
    clear();
  }
  gatewayButton.addEventListener("click", () => {
    if (!snapshot || !isCurrent()) return;
    useGateway = true;
    leaveGateway.hidden = false;
    gatewayStatus.textContent = t("stock.gatewayPreviewSelected");
    clear();
  });
  const targetLabel = textElement("div", "");
  targetLabel.id = "stockSessionChannelTargets";
  const targetCaption = textElement("span", "");
  const channelFields = document.createElement("span");
  targetLabel.append(targetCaption, channelFields);
  const drafts = new Map();
  let displayedMode = null;
  function refreshTargets() {
    if (displayedMode) {
      drafts.set(displayedMode, new Map(Array.from(channelFields.querySelectorAll("input"),
        field => [field.dataset.channel, field.value])));
    }
    displayedMode = mode.value;
    const tanks = activeTankIds;
    targetLabel.hidden = tanks.length === 0 || !["proportional", "fixed_session"].includes(mode.value);
    targetCaption.textContent = mode.value === "fixed_session" ? t("industrial.fixedTargets") : t("industrial.ratioTargets");
    channelFields.replaceChildren();
    for (const tank of tanks) {
      const field = document.createElement("input");
      field.inputMode = "decimal";
      field.dataset.channel = tank;
      field.id = "stockSessionTarget-" + mode.value + "-" + tank;
      field.placeholder = t("industrial.useRecipe");
      field.value = drafts.get(displayedMode)?.get(tank) ?? "";
      field.setAttribute("aria-label", tank + " · " + targetCaption.textContent);
      field.addEventListener("input", clear);
      const caption = textElement("label", tank + " ");
      caption.append(field);
      channelFields.append(caption);
    }
  }
  refreshTargets();
  mode.addEventListener("change", () => { refreshTargets(); methodControls.refresh(); clear(); });
  input.addEventListener("input", clear);
  async function readSession(version) {
    const manual = observations.enabled.checked ? observations.read(useGateway && snapshot) : null;
    const session = manual ? manual.session : JSON.parse(input.value);
    if (manual) {
      const validated = await api.validateEquipmentProfile(manual.profile, t("stock.failed"));
      if (!requestGate.isCurrent(version) || !isCurrent()) return;
      session.profile = validated.profile;
      session.profile_fingerprint = validated.fingerprint;
      if (useGateway && snapshot && snapshot.fingerprint !== validated.fingerprint) {
        throw new Error(t("industrial.gatewayMismatch"));
      }
    }
    if (!session || typeof session !== "object" || Array.isArray(session)) throw new Error(t("stock.sessionInput"));
    if (useGateway && snapshot) {
      delete session.samples;
      session.profile = snapshot.profile;
      session.profile_fingerprint = snapshot.fingerprint;
      session.gateway_frame = snapshot.frame;
      session.gateway_proof = snapshot.proof;
      session.gateway_previous = snapshot.previous;
      session.evaluated_at_s = Date.now() / 1000;
    }
    return session;
  }

  function applySelectedMode(session, industrialReview, acidOnly) {
    const importedMode = session.mode_settings?.mode ?? "proportional";
    if (importedMode !== mode.value && session.mode_settings) {
      // L per irrigation and L per cubic metre cannot be interchanged.
      delete session.mode_settings.channel_targets;
    }
    session.mode_settings = { ...session.mode_settings, mode: mode.value, industrial_review: industrialReview, acid_review: acidOnly };
    methodControls.apply(session.mode_settings);
    if (!targetLabel.hidden) {
      const inputs = Array.from(channelFields.querySelectorAll("input"));
      for (const field of inputs) {
        if (field.value.trim() && !(parseAssayInput(field.value) > 0)) {
          throw new Error(targetCaption.textContent + " · " + field.dataset.channel);
        }
      }
      const entries = inputs.filter(field => field.value.trim() !== "");
      if (entries.length && entries.length !== inputs.length) {
        throw new Error(t("industrial.incompleteTargets"));
      }
      if (entries.length) session.mode_settings.channel_targets = Object.fromEntries(entries.map((field) => [field.dataset.channel, parseAssayInput(field.value)]));
    }
  }

  function renderSessionResult(report, session, version) {
    const state = textElement("p", t(report.stop_required ? "stock.sessionStop" : "stock.sessionReviewed"));
    state.id = "stockSessionState";
    const details = document.createElement("details");
    const data = textElement("pre", JSON.stringify(report, null, 2));
    details.append(textElement("summary", t("industrial.readinessDetails")), data);
    data.dir = "ltr";
    data.style.whiteSpace = "pre-wrap";
    data.style.overflowWrap = "anywhere";
    const copy = textElement("button", t("stock.sessionCopy"), "btn btn--outline");
    copy.type = "button";
    copy.id = "stockSessionCopyReport";
    copy.addEventListener("click", async () => {
      if (!requestGate.isCurrent(version) || !isCurrent()) return;
      try { await notifications.copyText(JSON.stringify(report, null, 2)); }
      catch (error) { notifications.reportError(error, t("errors.copyFailed")); }
    });
    lastPanelReference = preparedReference(report, lastPanelReference);
    const readiness = report.mode_review.industrial_readiness;
    pendingFingerprint = readiness?.contract?.fingerprint ?? null;
    confirmIndustrial.disabled = !pendingFingerprint || readiness.contract_confirmed;
    const summary = readiness ? textElement("p", readiness.status === "blocked"
      ? t("industrial.blocked", { reasons: readiness.reasons.map(reason => diagnosticWarning(t, reason)).join(" ") })
      : t("industrial.reviewed")) : null;
    if (summary) summary.id = "stockIndustrialReadiness";
    output.replaceChildren(state, ...(summary ? [summary] : []), ...panelRequestStatus(report, textElement, t),
      ...receiptProbeControls({ report, profile: session.profile, api, textElement, t,
        current: () => requestGate.isCurrent(version) && isCurrent() }),
      ...receiptProbeControls({ report, profile: session.profile, api, textElement, t, simulation: true,
        current: () => requestGate.isCurrent(version) && isCurrent() }),
      feedbackTable(report, textElement, t), details, copy);
  }

  async function review(industrialReview, acidOnly = false) {
    if (!isCurrent()) return;
    const version = requestGate.reserve();
    pendingFingerprint = null;
    confirmIndustrial.disabled = true;
    output.replaceChildren(textElement("p", t("status.loadingData")));
    try {
      const session = await readSession(version);
      if (!session || !requestGate.isCurrent(version) || !isCurrent()) return;
      applySelectedMode(session, industrialReview, acidOnly);
      applyAcidReceipt(session, acidOnly, getConfirmedAcidReceipt);
      applyPanelIntent(session, acidOnly, panelRequest);
      applyPanelReceiptReference(session, useGateway, lastPanelReference);
      delete session.industrial_contract_fingerprint;
      if (industrialReview && industrialFingerprint) session.industrial_contract_fingerprint = industrialFingerprint;
      const response = await api.planStocks({ ...getPayload(), session_preview: session }, t("stock.failed"));
      if (!requestGate.isCurrent(version) || !isCurrent()) return;
      const report = response.session_preview;
      if (!report || report.hardware_command !== false || report.live_measurement !== false) {
        throw new Error(t("stock.failed"));
      }
      renderSessionResult(report, session, version);
    } catch (error) {
      if (requestGate.isCurrent(version) && isCurrent()) output.replaceChildren(textElement("p", industrialError(t, error)));
    }
  }
  calculate.addEventListener("click", () => review(false));
  industrial.addEventListener("click", () => review(true));
  acidReview.addEventListener("click", () => review(false, true));
  panel.append(textElement("summary", t("stock.sessionPreview")), textElement("p", t("stock.sessionHint"), "hint"),
    label, methodControls.panel, targetLabel, observations.panel, input, gatewayButton, leaveGateway, gatewayStatus, panelRequest.section, calculate, industrial, acidReview, confirmIndustrial, output);
  return { panel, clear: () => setGatewaySnapshot(null), setGatewaySnapshot };
}


// Explicit operator-supplied observations for C16.2; no device read/write or synthetic samples.
export function createAcidCapacityForm({ api, t, textElement, getPayload, getProfile, getConfirmedAcidReceipt, isCurrent, requestGate, onReviewAcidReport, sessionStates }) {
  const panel = document.createElement("details");
  panel.id = "stockAcidCapacityForm";
  panel.append(textElement("summary", t("industrial.form.acidHydraulic")),
    textElement("p", t("industrial.form.acidHydraulicHint"), "hint"));
  const fields = {};
  const output = document.createElement("section");
  const confirm = textElement("button", t("industrial.form.confirmSnapshot"), "btn btn--outline");
  const review = textElement("button", t("industrial.form.reviewCapacity"), "btn btn--outline");
  const simulate = textElement("button", t("industrial.form.simulateAck"), "btn btn--outline");
  for (const button of [confirm, review, simulate]) button.type = "button";
  simulate.id = "stockAcidCapacitySimulate";
  review.id = "stockAcidCapacityCalculate";
  confirm.id = "stockAcidCapacityConfirm";
  let submitted = null;
  let proposal = null;
  let confirmed = false;
  function clear() {
    submitted = null;
    proposal = null;
    confirmed = false;
    confirm.disabled = true;
    simulate.disabled = true;
    output.replaceChildren();
    feedbackView?.clear();
  }
  let feedbackView;
  const specs = [
    ["session_id", t("industrial.form.sessionId"), "text"], ["epoch", t("industrial.form.counterEpoch"), "text"],
    ["sampled_at_s", t("industrial.form.sampleStamp"), "number"], ["evaluated_at_s", t("industrial.form.reviewStamp"), "number"],
    ["max_sample_age_s", t("industrial.form.maximumAge"), "number"], ["max_channel_skew_s", t("industrial.form.timeSkew"), "number"],
    ["minimum_main_flow_m3_h", t("industrial.form.minimumWater"), "number"], ["pressure", t("industrial.form.pressure"), "number"],
    ["main_raw", t("industrial.form.mainRaw"), "number"], ["acid_raw", t("industrial.form.acidRaw"), "number"],
    ["main_start", t("industrial.form.mainStart"), "number"], ["main_previous", t("industrial.form.mainPrevious"), "number"],
    ["main_count", t("industrial.form.mainCurrent"), "number"], ["acid_start", t("industrial.form.acidStart"), "number"],
    ["acid_previous", t("industrial.form.acidPrevious"), "number"], ["acid_count", t("industrial.form.acidCurrent"), "number"],
  ];
  for (const [key, caption, type] of specs) {
    const field = document.createElement("input");
    field.className = "input-field";
    field.dataset.acidCapacityField = key;
    if (type === "number") field.inputMode = "decimal";
    const label = textElement("label", caption + " ");
    label.append(field);
    field.addEventListener("input", () => { requestGate.invalidate(); clear(); });
    fields[key] = field;
    panel.append(label);
  }
  const communication = document.createElement("input");
  communication.type = "checkbox";
  communication.id = "stockAcidCapacityCommunication";
  communication.addEventListener("change", () => { requestGate.invalidate(); clear(); });
  const communicationLabel = textElement("label", industrialText(t, "Operator declares communication available for this diagnostic "));
  communicationLabel.append(communication);
  const quality = document.createElement("input");
  quality.type = "checkbox";
  quality.id = "stockAcidCapacityQuality";
  quality.addEventListener("change", () => { requestGate.invalidate(); clear(); });
  const qualityLabel = textElement("label", industrialText(t, "I confirm all supplied observations are good at the stated shared timestamp "));
  qualityLabel.append(quality);
  panel.append(communicationLabel, qualityLabel);
  const sensorInput = acidSensorInputs({ t, textElement, onChange: () => { requestGate.invalidate(); clear(); } });
  panel.append(sensorInput.panel);
  function number(key) {
    const raw = fields[key].value.trim();
    const value = parseAssayInput(raw);
    if (!raw || !Number.isFinite(value)) throw new Error("Missing or invalid " + key);
    return value;
  }
  function textValue(key) {
    const value = fields[key].value.trim();
    if (!value) throw new Error("Missing " + key);
    return value;
  }
  function sessionInput(profile, fingerprint, receipt) {
    const channel = profile.ph_reagent_channels?.acid;
    if (!channel || !profile.flowmeters?.main || !profile.flowmeters?.[channel]) {
      throw new Error("Select a profile with a dedicated calibrated acid channel and main meter");
    }
    const epoch = textValue("epoch");
    const timestamp = number("sampled_at_s");
    const counters = (suffix) => ({
      main: { epoch, count: number("main_" + suffix) },
      [channel]: { epoch, count: number("acid_" + suffix) },
    });
    const current = counters("count");
    const samples = Object.fromEntries([["main", "main"], [channel, "acid"]].map(([id, prefix]) => [
      id, { sampled_at_s: timestamp, quality: quality.checked ? "good" : "unknown", raw_unit: profile.flowmeters[id].raw_unit,
        raw: number(prefix + "_raw"), counter: current[id] },
    ]));
    const supplied = sensorInput.read(timestamp, quality.checked);
    if (supplied.level_reading) supplied.acid_level_channel = channel;
    return {
      session_id: textValue("session_id"), evaluated_at_s: number("evaluated_at_s"),
      max_sample_age_s: number("max_sample_age_s"), max_channel_skew_s: number("max_channel_skew_s"),
      minimum_main_flow_m3_h: number("minimum_main_flow_m3_h"), tolerance_percent: 0,
      communication_ok: communication.checked, previous_stop_latched: false,
      profile, profile_fingerprint: fingerprint, main_flow_basis: "carrier",
      acid_receipt_fingerprint: receipt, samples, counter_baselines: counters("start"),
      previous_counters: counters("previous"),
      mode_settings: { acid_review: true, ...supplied, pressure_reading: {
        sampled_at_s: timestamp, quality: quality.checked ? "good" : "unknown", value: number("pressure"), unit: "bar",
      } },
    };
  }
  function render(report) {
    const capacity = report.mode_review?.acid_pump_review?.capacity_review;
    if (!capacity || report.hardware_command !== false || capacity.execution_authorized !== false) throw new Error(t("stock.failed"));
    output.replaceChildren(textElement("p", industrialText(t, capacity.status) + " · " + capacity.reasons.map(reason => diagnosticWarning(t, reason)).join(" ")));
    for (const [label, value] of [["Required flow (L/h)", capacity.nominal_flow_l_per_h],
      ["Planned acid (L)", capacity.planned_liters], ["Remaining acid (L)", capacity.remaining_liters],
      ["Shared pump demand (L/h)", capacity.shared_required_l_per_h]]) {
      output.append(textElement("p", industrialText(t, label) + ": " + (value ?? "—")));
    }
    const point = capacity.proposal?.setpoint_review;
    if (point) output.append(textElement("p", industrialText(t, "Calibrated diagnostic: ") + point.value + " " + point.unit));
    proposal = capacity.proposal?.fingerprint ?? null;
    confirmed = capacity.diagnostic_confirmed === true;
    feedbackView?.clear();
    confirm.disabled = !proposal || capacity.diagnostic_confirmed;
    simulate.disabled = !capacity.diagnostic_confirmed;
  }
  function contextCurrent(profile, receipt, version) {
    return requestGate.isCurrent(version) && isCurrent() && getConfirmedAcidReceipt() === receipt
      && JSON.stringify(getProfile()) === JSON.stringify(profile);
  }
  async function submit(confirming = false) {
    if (!isCurrent()) return;
    const version = requestGate.reserve();
    const receipt = getConfirmedAcidReceipt();
    const profile = getProfile();
    review.disabled = true;
    confirm.disabled = true;
    simulate.disabled = true;
    try {
      if (!profile || !receipt) throw new Error("Select equipment and confirm the current C16.1 receipt first");
      const validated = await api.validateEquipmentProfile(profile, t("stock.failed"));
      if (!contextCurrent(profile, receipt, version)) return;
      if (confirming && (submitted?.profile_fingerprint !== validated.fingerprint
        || submitted?.acid_receipt_fingerprint !== receipt)) throw new Error("Equipment or receipt changed; review capacity again");
      const session = confirming ? { ...submitted, acid_capacity_fingerprint: proposal }
        : sessionInput(validated.profile, validated.fingerprint, receipt);
      const response = await api.planStocks({ ...getPayload(), session_preview: session }, t("stock.failed"));
      if (!contextCurrent(profile, receipt, version)) return;
      submitted = session;
      render(response.session_preview);
    } catch (error) {
      if (requestGate.isCurrent(version) && isCurrent()) {
        clear();
        output.append(textElement("p", industrialError(t, error)));
      }
    } finally {
      review.disabled = false;
    }
  }
  async function simulateAcknowledgement() {
    if (!submitted?.acid_capacity_fingerprint || !isCurrent()) return;
    const initial = submitted;
    const receipt = getConfirmedAcidReceipt();
    const profile = getProfile();
    const version = requestGate.reserve();
    simulate.disabled = true;
    review.disabled = true;
    try {
      if (!profile || initial.acid_receipt_fingerprint !== receipt) throw new Error("Review the current receipt and profile");
      const remaining = initial.max_sample_age_s - (initial.evaluated_at_s - number("sampled_at_s"));
      const interval = Math.min(1, remaining / 2);
      if (!(interval > 0)) throw new Error("A fresh observation is required for simulation");
      const trace = { initial, acid_capacity_only: true, max_step_gap_s: interval * 2,
        acknowledgement_timeout_s: interval * 2 };
      const payload = getPayload();
      const preview = await api.planStocks({ ...payload, session_trace: trace }, t("stock.failed"));
      if (!contextCurrent(profile, receipt, version)) return;
      const issued = preview.session_trace?.pending_proposal;
      if (!issued || issued.hardware_command !== false) throw new Error("Simulation proposal unavailable");
      const time = initial.evaluated_at_s + interval;
      const step = { evaluated_at_s: time, communication_ok: initial.communication_ok, samples: initial.samples,
        acknowledgement: { sequence: issued.sequence, fingerprint: issued.fingerprint, status: "accepted", acknowledged_at_s: time } };
      const result = await api.planStocks({ ...payload, session_trace: { ...trace, steps: [step] } }, t("stock.failed"));
      if (!contextCurrent(profile, receipt, version)) return;
      const simulation = result.session_trace;
      if (!simulation || simulation.hardware_command !== false || simulation.source !== "bounded_software_simulation"
        || simulation.stop_latched || simulation.history[1]?.acknowledgement !== "acknowledged") {
        throw new Error("Simulation acknowledgement failed");
      }
      output.append(textElement("p", industrialText(t, "Simulated ACK verified · no physical PLC acknowledgement")));
    } catch (error) {
      if (requestGate.isCurrent(version) && isCurrent()) output.append(textElement("p", industrialError(t, error)));
    } finally {
      review.disabled = false;
    }
  }
  review.addEventListener("click", () => submit());
  confirm.addEventListener("click", () => { if (submitted && proposal) submit(true); });
  simulate.addEventListener("click", simulateAcknowledgement);
  feedbackView = createAcidFeedbackView({ api, t, textElement, getPayload, requestGate,
    getInitial: () => confirmed && submitted?.acid_capacity_fingerprint ? submitted : null,
    getProfile, getConfirmedAcidReceipt,
    isCurrent, onReviewAcidReport, sessionStates,
  });
  panel.append(review, confirm, simulate, output, feedbackView.panel);
  clear();
  return { panel, clear };
}
