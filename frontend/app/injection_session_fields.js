import { parseAssayInput } from "./formatting.js";
import { diagnosticLabel, industrialText } from "./industrial_display.js";

export function applyAcidReceipt(session, acidOnly, getConfirmedAcidReceipt) {
  delete session.acid_receipt_fingerprint;
  const fingerprint = getConfirmedAcidReceipt();
  if (acidOnly && fingerprint) session.acid_receipt_fingerprint = fingerprint;
}

export function applyPanelIntent(session, acidOnly, panelRequest) {
  delete session.panel_intent;
  const intent = panelRequest.read();
  if (intent && !acidOnly) session.panel_intent = intent;
}

export function applyPanelReceiptReference(session, useGateway, reference) {
  delete session.panel_receipt_reference;
  if (useGateway && reference && session.profile_fingerprint === reference.profile_fingerprint
      && session.session_id === reference.session_id) session.panel_receipt_reference = reference;
}

export function preparedReference(report, previous) {
  const request = report.plc_panel_request?.request;
  if (request?.route === "ble") return request;
  return report.gateway_review?.panel_receipt_review?.matched ? null : previous;
}

export function panelRequestFields(textElement, clear, t) {
  const section = document.createElement("details");
  section.id = "stockPLCPanelRequest";
  section.append(textElement("summary", t("industrial.form.panelTitle")));
  const route = document.createElement("select");
  for (const value of ["wired", "ble", "local"]) route.add(new window.Option(industrialText(t, value), value));
  const action = document.createElement("select");
  for (const value of ["claim", "release", "apply_recipe", "stop"]) action.add(new window.Option(industrialText(t, value), value));
  const enabled = document.createElement("input");
  enabled.type = "checkbox";
  const operator = document.createElement("input");
  const request = document.createElement("input");
  const revision = document.createElement("input");
  revision.inputMode = "numeric";
  for (const [field, id] of [[enabled, "Enable"], [route, "Route"], [action, "Action"], [operator, "Operator"], [request, "Id"], [revision, "Revision"]]) {
    field.id = "stockPLCRequest" + id;
  }
  for (const [label, field] of [[t("industrial.form.panelEnable"), enabled], [t("industrial.form.panelPath"), route], [t("industrial.form.panelAction"), action],
    [t("industrial.form.operator"), operator], [t("industrial.form.request"), request], [t("industrial.form.revision"), revision]]) {
    const row = textElement("label", label + " ");
    row.append(field);
    section.append(row);
    field.addEventListener("change", clear);
    field.addEventListener("input", clear);
  }
  section.append(textElement("p", t("industrial.form.panelHint"), "hint"));
  function readRevision() {
    const value = parseAssayInput(revision.value);
    if (value === null || (Number.isSafeInteger(value) && value >= 0)) return value;
    throw new Error(t("industrial.invalidRevision"));
  }
  return { section, read: () => enabled.checked ? {
    route: route.value, action: action.value, operator_id: operator.value, request_id: request.value,
    expected_revision: readRevision(),
  } : null };
}

// Four C12 modes use a single existing session contract; controls only collect inputs.
export function modeControls({ mode, t, textElement, clear }) {
  const panel = document.createElement("section");
  panel.id = "stockInjectionModeControls";
  const choices = document.createElement("div");
  choices.setAttribute("role", "group");
  choices.setAttribute("aria-label", t("stock.sessionMode"));
  const buttons = Array.from(mode.options, option => {
    const button = textElement("button", option.text, "btn btn--outline");
    button.type = "button";
    button.dataset.injectionMode = option.value;
    button.addEventListener("click", () => {
      mode.value = option.value;
      mode.dispatchEvent(new Event("change"));
    });
    choices.append(button);
    return button;
  });
  const ec = document.createElement("fieldset");
  ec.append(textElement("legend", t("industrial.form.ecStandard")));
  const fields = {};
  function addNumber(parent, key, caption) {
    const field = document.createElement("input");
    field.inputMode = "decimal";
    field.className = "input-field";
    field.id = "stockMode_" + key;
    field.addEventListener("input", clear);
    const label = textElement("label", caption + " ");
    label.append(field);
    parent.append(label);
    fields[key] = field;
  }
  addNumber(ec, "ec_target_mS_cm", t("industrial.form.ecTarget"));
  addNumber(ec, "ec_tolerance_mS_cm", t("industrial.form.ecTolerance"));
  addNumber(ec, "ec_inlet_reference_mS_cm", t("industrial.form.ecInlet"));
  addNumber(ec, "ec_inlet_max_deviation_mS_cm", t("industrial.form.ecInletDeviation"));
  for (const side of ["inlet", "outlet"]) {
    for (const bound of ["minimum", "maximum"]) {
      addNumber(ec, side + "_" + bound, industrialText(t, side + " EC " + bound));
    }
  }
  const policyEnabled = document.createElement("input");
  policyEnabled.type = "checkbox";
  policyEnabled.id = "stockModeEcAdjustment";
  const policyLabel = textElement("label", t("industrial.form.correction"));
  policyLabel.append(policyEnabled);
  ec.append(policyLabel);
  const policy = document.createElement("fieldset");
  const specifications = [
    ["sensitivity_mS_cm_per_multiplier", t("industrial.form.sensitivity")],
    ["minimum_multiplier", t("industrial.form.scaleMin")], ["maximum_multiplier", t("industrial.form.scaleMax")],
    ["maximum_step", t("industrial.form.largestStep")], ["maximum_rate_per_s", t("industrial.form.largestRate")],
    ["mixing_delay_s", t("industrial.form.mixingDelay")], ["previous_multiplier", t("industrial.form.lastMultiplier")],
    ["last_change_at_s", t("industrial.form.changeTime")],
  ];
  for (const [key, caption] of specifications) addNumber(policy, key, caption);
  const bounds = document.createElement("fieldset");
  bounds.append(textElement("legend", t("industrial.form.ecLimits")));
  const add = textElement("button", t("industrial.form.addLimit"), "btn btn--outline");
  add.type = "button";
  add.id = "stockModeAddNutrientLimit";
  const rows = new Set();
  let nextLimitRow = 0;
  add.addEventListener("click", () => {
    const rowId = nextLimitRow++;
    const row = document.createElement("div");
    const inputs = [t("industrial.form.nutrientForm"), t("solver.nutrientMinimum"), t("solver.nutrientMaximum")].map((label, index) => {
      const box = textElement("label", label + " ");
      const field = document.createElement("input");
      field.id = "stockModeNutrientLimit-" + rowId + "-" + ["element", "minimum", "maximum"][index];
      if (index) field.inputMode = "decimal";
      else field.placeholder = "K, Ca, N_NO3, …";
      field.addEventListener("input", clear);
      box.append(field);
      row.append(box);
      return field;
    });
    const remove = textElement("button", t("industrial.form.removeLimit"), "btn btn--outline");
    remove.type = "button";
    remove.id = "stockModeRemoveNutrientLimit-" + rowId;
    remove.addEventListener("click", () => { rows.delete(inputs); row.remove(); clear(); });
    row.append(remove);
    bounds.append(row);
    rows.add(inputs);
    clear();
  });
  bounds.append(add);
  policy.append(bounds);
  function nutrientLimits(imported) {
    const result = new Map(Object.entries(imported || {}));
    const seen = new Set();
    for (const [element, low, high] of rows) {
      const key = element.value.trim();
      const minimum = parseAssayInput(low.value);
      const maximum = parseAssayInput(high.value);
      if (!key || seen.has(key) || Number.isNaN(minimum) || Number.isNaN(maximum) || (minimum === null && maximum === null)) {
        throw new Error("Supply a unique nutrient and at least one valid limit");
      }
      seen.add(key);
      const limit = { ...result.get(key) };
      if (minimum !== null) limit.minimum = Math.max(limit.minimum ?? 0, minimum);
      if (maximum !== null) limit.maximum = Math.min(limit.maximum ?? Infinity, maximum);
      if ((minimum ?? 0) < 0 || (limit.minimum ?? 0) > (limit.maximum ?? Infinity)) {
        throw new Error("Conflicting nutrient limits · " + key);
      }
      result.set(key, limit);
    }
    return Object.fromEntries(result);
  }
  const inherit = document.createElement("input");
  inherit.type = "checkbox";
  inherit.id = "stockModeUseImportedCorrection";
  inherit.checked = true;
  const inheritLabel = textElement("label", industrialText(t, "Use correction policy from session when present "));
  inheritLabel.append(inherit);
  ec.append(inheritLabel);
  inherit.addEventListener("change", clear);
  policyEnabled.addEventListener("change", () => {
    inherit.checked = false;
    inherit.disabled = policyEnabled.checked;
    policy.hidden = !policyEnabled.checked;
    clear();
  });
  policy.hidden = true;
  ec.append(policy);
  panel.append(choices, ec);
  function refresh() {
    for (const button of buttons) button.setAttribute("aria-pressed", String(button.dataset.injectionMode === mode.value));
    ec.hidden = !["target_ec", "hybrid"].includes(mode.value);
  }
  function numeric(key) {
    const raw = fields[key].value.trim();
    const value = parseAssayInput(raw);
    if (!raw || !Number.isFinite(value)) throw new Error("Missing or invalid " + key);
    return value;
  }
  function apply(settings) {
    if (ec.hidden) {
      delete settings.ec_adjustment;
      return;
    }
    delete settings.channel_targets;
    for (const side of ["inlet", "outlet"]) {
      const low = side + "_minimum";
      const high = side + "_maximum";
      if (!fields[low].value && !fields[high].value) continue;
      const minimum = numeric(low);
      const maximum = numeric(high);
      if (minimum < 0 || maximum <= minimum) throw new Error("Invalid " + side + " EC limits");
      const key = "ec_" + side + "_limit";
      const prior = settings[key];
      if (prior && (minimum < prior.minimum || maximum > prior.maximum)) {
        throw new Error("EC range exceeds approved " + side + " limits");
      }
      settings[key] = { minimum, maximum };
    }
    for (const key of ["ec_target_mS_cm", "ec_tolerance_mS_cm", "ec_inlet_reference_mS_cm", "ec_inlet_max_deviation_mS_cm"]) {
      if (fields[key].value.trim()) settings[key] = numeric(key);
    }
    if (policyEnabled.checked) {
      settings.ec_adjustment = { ...settings.ec_adjustment };
      if (rows.size) settings.ec_adjustment.nutrient_bounds_mg_per_l =
        nutrientLimits(settings.ec_adjustment.nutrient_bounds_mg_per_l);
      for (const [key] of specifications) {
        if (key === "maximum_rate_per_s" && !fields[key].value.trim()) continue;
        settings.ec_adjustment[key] = numeric(key);
      }
    } else if (!inherit.checked) delete settings.ec_adjustment;
  }
  refresh();
  return { panel, refresh, apply };
}

// Build a SessionPreviewSettings input. Validation, calibration and decisions stay in the core.
export function observationForm({ textElement, clear, input, getEquipment, channels, direct, t }) {
  const panel = document.createElement("section");
  panel.id = "stockObservationForm";
  const fields = new Map();
  function field(parent, id, label, type = "number") {
    const box = textElement("label", label + " ");
    const control = document.createElement("input");
    control.type = type === "number" ? "text" : type;
    control.id = "stockObservation_" + id;
    if (type === "number") control.inputMode = "decimal";
    if (type !== "checkbox") control.className = "input-field";
    control.addEventListener("input", clear);
    box.append(control);
    parent.append(box);
    fields.set(id, control);
    return control;
  }
  const enabled = field(panel, "enabled", t("industrial.form.enterObservations"), "checkbox");
  const body = document.createElement("fieldset");
  body.hidden = true;
  enabled.addEventListener("change", () => {
    body.hidden = !enabled.checked;
    input.hidden = enabled.checked;
    clear();
  });
  panel.append(body);
  body.append(textElement("legend", t("industrial.form.observations")));
  field(body, "session_id", t("industrial.form.sessionId"), "text");
  for (const [id, label] of [
    ["evaluated_at_s", t("industrial.form.reviewTime")], ["sampled_at_s", t("industrial.form.sampleTime")],
    ["max_sample_age_s", t("industrial.form.maximumAge")], ["max_channel_skew_s", t("industrial.form.maximumDifference")],
    ["max_observation_gap_s", industrialText(t, "Maximum trace gap (s)")],
    ["minimum_main_flow_m3_h", t("industrial.form.minimumFlow")], ["tolerance_percent", t("industrial.form.flowTolerance")],
  ]) field(body, id, label);
  field(body, "communication", t("industrial.form.connectionOk"), "checkbox");
  field(body, "released", t("industrial.form.stopReleased"), "checkbox");
  field(body, "dual", t("industrial.form.requireBothEc"), "checkbox");
  body.append(textElement("p", t("industrial.form.observationsHint")));
  const meters = [...new Set(["main", ...channels, ..."ABCDEFGHIJKL", "direct"])];
  for (const key of meters) {
    const group = document.createElement("details");
    group.append(textElement("summary", industrialText(t, "Meter · ") + key));
    field(group, key + "_raw", t("industrial.form.rawReading"));
    field(group, key + "_time", t("industrial.form.observationTime"));
    field(group, key + "_good", t("industrial.form.readingQuality"), "checkbox");
    field(group, key + "_epoch", t("industrial.form.counterEpoch"), "text");
    for (const name of ["start", "previous", "current"]) field(group, key + "_" + name, industrialText(t, name + " pulse count"));
    body.append(group);
  }
  const sensors = { ec_inlet: "mS/cm", ec: "mS/cm", ph_inlet: "pH", ph: "pH",
    temperature_inlet: "°C", temperature: "°C", pressure: "bar", level: "L" };
  for (const [key, unit] of Object.entries(sensors)) {
    const group = document.createElement("details");
    const label = diagnosticLabel(t, "sensor", key);
    group.append(textElement("summary", label + " · " + unit + (key.startsWith("ec") ? " " + industrialText(t, "at 25 °C") : "")));
    field(group, key + "_value", t("industrial.form.observation"));
    field(group, key + "_time", t("industrial.form.observationTime"));
    field(group, key + "_valid", t("industrial.form.readingQuality"), "checkbox");
    field(group, key + "_min", t("industrial.form.approvedMin"));
    field(group, key + "_max", t("industrial.form.approvedMax"));
    body.append(group);
  }
  function raw(id) { return fields.get(id).value.trim(); }
  function required(id) {
    const value = raw(id);
    if (!value) throw new Error("Missing " + id);
    return value;
  }
  function number(id) {
    const value = parseAssayInput(required(id));
    if (!Number.isFinite(value)) throw new Error("Invalid " + id);
    return value;
  }
  const checked = id => fields.get(id).checked;
  const observationTime = key => raw(key + "_time") ? number(key + "_time") : number("sampled_at_s");
  let boundProfile = null;
  function read(gateway) {
    const equipment = getEquipment();
    if (!equipment?.profile) throw new Error("Select and save a calibrated equipment profile first");
    const identity = JSON.stringify(equipment.profile);
    if (boundProfile !== null && boundProfile !== identity) {
      throw new Error("Equipment changed. Clear the observation form before entering new readings.");
    }
    boundProfile = identity;
    const mode_settings = { require_dual_ec: checked("dual") };
    const session = {
      session_id: required("session_id"), evaluated_at_s: gateway ? Date.now() / 1000 : number("evaluated_at_s"),
      max_sample_age_s: number("max_sample_age_s"), max_channel_skew_s: number("max_channel_skew_s"),
      minimum_main_flow_m3_h: number("minimum_main_flow_m3_h"), tolerance_percent: number("tolerance_percent"),
      communication_ok: checked("communication"), previous_stop_latched: !checked("released"),
      main_flow_basis: direct ? "final" : "carrier", pumps: equipment.pumps, mode_settings,
      simultaneous_max_flow_l_per_h: equipment.capacity ?? null,
      samples: {}, counter_baselines: {}, previous_counters: {},
    };
    if (raw("max_observation_gap_s")) {
      const gap = number("max_observation_gap_s");
      if (gap <= 0) throw new Error("Invalid max_observation_gap_s");
      session.max_observation_gap_s = gap;
    }
    for (const key of meters) {
      const unit = equipment.profile.flowmeters?.[key]?.raw_unit;
      if (!gateway && raw(key + "_raw")) {
        if (!unit) throw new Error("Missing meter calibration · " + key);
        session.samples[key] = { raw: number(key + "_raw"), raw_unit: unit,
          quality: checked(key + "_good") ? "good" : "unknown",
          sampled_at_s: observationTime(key) };
      }
      if (["epoch", "start", "previous", "current"].some(name => raw(key + "_" + name))) {
        const epoch = required(key + "_epoch");
        function counter(name) {
          const count = number(key + "_" + name);
          if (!Number.isSafeInteger(count) || count < 0) throw new Error("Invalid pulse count · " + key);
          return { epoch, count };
        }
        session.counter_baselines[key] = counter("start");
        session.previous_counters[key] = counter("previous");
        if (session.samples[key]) session.samples[key].counter = counter("current");
        else if (!gateway && raw(key + "_current")) throw new Error("Missing raw reading · " + key);
      }
    }
    for (const [key, unit] of Object.entries(sensors)) {
      if (!gateway && raw(key + "_value")) {
        mode_settings[key + "_reading"] = {
          unit, value: number(key + "_value"), quality: checked(key + "_valid") ? "good" : "unknown",
          sampled_at_s: observationTime(key),
          ...(key.startsWith("ec") ? { temperature_basis_c: 25 } : {}),
        };
      }
      if (raw(key + "_min") || raw(key + "_max")) {
        mode_settings[(key === "ec" ? "ec_outlet" : key) + "_limit"] = {
          minimum: number(key + "_min"), maximum: number(key + "_max"),
        };
      }
    }
    return { session, profile: equipment.profile };
  }
  const reset = textElement("button", industrialText(t, "Clear entered observations"), "btn btn--outline");
  reset.type = "button";
  reset.id = "stockObservationReset";
  reset.addEventListener("click", () => {
    for (const control of fields.values()) {
      if (control === enabled) continue;
      if (control.type === "checkbox") control.checked = false;
      else control.value = "";
    }
    boundProfile = null;
    clear();
  });
  body.append(reset);
  return { panel, enabled, read };
}
