// OWNER: industrial. Bounded software simulation of acid feedback (C16). Manual observations only;
// no hardware command, no nutrition API and no import from any other owner. The host supplies the
// confirmed receipt, initial snapshot and base request as plain data through the getters below.
import { industrialText } from "./industrial_display.js";

const fields = [
  ["sampled_at_s", "Sample time (s)"],
  ["main_raw", "Main flowmeter raw value"],
  ["acid_raw", "Acid flowmeter raw value"],
  ["ph_inlet", "pH inlet"],
  ["ph", "pH"],
  ["temperature_inlet", "Temperature inlet (°C)"],
  ["temperature", "Temperature (°C)"],
];

export function createAcidFeedbackView({
  api, t, textElement, getPayload, getInitial, getProfile, getConfirmedAcidReceipt,
  isCurrent, requestGate, sessionStates = new Map(),
}) {
  const text = (source, params) => industrialText(t, source, params);
  const panel = document.createElement("section");
  const status = textElement("p", "");
  const inputs = new Map();
  const start = textElement("button", text("Start"));
  const advance = textElement("button", text("Next observation (manual simulation only)"));
  start.id = "stockAcidFeedbackStart";
  advance.id = "stockAcidFeedbackAdvance";
  advance.disabled = true;
  let steps = [];
  let busy = false;

  const say = (source) => status.replaceChildren(textElement("span", text(source)));
  // Any edit makes an in-flight answer obsolete: it must neither latch nor apply an old observation.
  const invalidate = () => { requestGate.invalidate(); busy = false; advance.disabled = steps.length === 0; };

  panel.append(textElement("h4", text("Acid simulation review")));
  for (const [name, label] of fields) {
    const input = document.createElement("input");
    input.dataset.acidFeedbackField = name;
    input.setAttribute("aria-label", text(label));
    input.addEventListener("input", invalidate);
    inputs.set(name, input);
    panel.append(textElement("label", text(label)), input);
  }
  panel.append(start, advance, status);

  function readStep() {
    const values = {};
    for (const [name] of fields) {
      const raw = String(inputs.get(name).value ?? "").trim();
      const number = raw === "" ? NaN : Number(raw);
      if (!Number.isFinite(number)) return null;
      values[name] = number;
    }
    const channel = getProfile()?.ph_reagent_channels?.acid;
    const observations = { main: { raw_value: values.main_raw } };
    if (channel) observations[channel] = { raw_value: values.acid_raw };
    return {
      sampled_at_s: values.sampled_at_s, communication_ok: true, observations,
      process: { ph_inlet: values.ph_inlet, ph: values.ph, temperature_inlet: values.temperature_inlet, temperature: values.temperature },
    };
  }

  async function submit() {
    const initial = getInitial();
    if (busy || !initial) return;
    if (sessionStates.get(initial.session_id)?.stopped) return say("Stopped simulation: use a new confirmed session ID after review");
    const step = readStep();
    if (!step) return say("A fresh observation is required for simulation");
    if (getConfirmedAcidReceipt() !== initial.acid_receipt_fingerprint) return say("Equipment or initial observation changed; review capacity again");
    const token = requestGate.reserve();
    busy = true;
    advance.disabled = true;
    const candidate = [...steps, step];
    try {
      const profile = await api.validateEquipmentProfile(getProfile());
      if (!requestGate.isCurrent(token) || !isCurrent()) return;
      if (profile?.fingerprint !== initial.profile_fingerprint) return say("Equipment or initial observation changed; review capacity again");
      const response = await api.traceAcidFeedback({
        ...getPayload(), session_trace: { initial, acid_capacity_only: true, max_step_gap_s: 3, acknowledgement_timeout_s: 2, steps: candidate },
      });
      if (!requestGate.isCurrent(token) || !isCurrent()) return;
      const trace = response?.session_trace;
      if (trace?.source !== "bounded_software_simulation" || trace.hardware_command !== false) return say("Simulation proposal unavailable");
      steps = candidate;
      if (trace.stop_latched) {
        sessionStates.set(initial.session_id, { stopped: true });
        say("Simulation stopped");
      } else say("Simulation reviewed · no hardware command");
    } catch {
      if (requestGate.isCurrent(token)) say("Simulation proposal unavailable");
    } finally {
      if (requestGate.isCurrent(token)) { busy = false; advance.disabled = steps.length === 0 || Boolean(sessionStates.get(initial.session_id)?.stopped); }
      else busy = false;
    }
  }

  start.addEventListener("click", () => {
    if (steps.length) return say("Simulation already started: continue the existing trace or confirm a new session ID");
    return submit();
  });
  advance.addEventListener("click", submit);
  return {
    panel,
    clear() { requestGate.invalidate(); steps = []; busy = false; advance.disabled = true; for (const input of inputs.values()) input.value = ""; status.replaceChildren(); },
  };
}
