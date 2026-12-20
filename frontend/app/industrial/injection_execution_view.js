import { createNumericHandoffView } from "./numeric_handoff_view.js";
import { industrialReportActions } from "./industrial_report_actions.js";
import { numberFormatter } from "../formatting.js";

// Three independent manual topologies. These are rehearsal setpoints only,
// not calculated doses or physical actuator commands.
const topologies = Object.freeze({
  direct: Object.freeze(["direct"]),
  ab: Object.freeze(["A", "B"]),
  twelve: Object.freeze(Array.from({ length: 12 }, (_, i) => String.fromCharCode(65 + i))),
});

export function createInjectionExecutionView({ api, t, getLocale, notifications }) {
  const panel = document.createElement("section");
  panel.classList.add("industrial-replay");
  const localized = (tag, key) => {
    const element = document.createElement(tag);
    element.dataset.i18n = key;
    element.textContent = t(key);
    return element;
  };
  const title = localized("h3", "industrial.execution.title");
  const notice = localized("p", "industrial.sim.notice");
  const form = document.createElement("form");
  const modeLabel = document.createElement("label");
  modeLabel.append(localized("span", "industrial.execution.topology"));
  const mode = document.createElement("select");
  for (const name of Object.keys(topologies)) {
    const option = localized("option", "industrial.execution." + name);
    option.value = name;
    mode.append(option);
  }
  mode.value = "ab";
  modeLabel.append(mode);
  const channelHost = document.createElement("div");
  channelHost.classList.add("industrial-execution-channels");
  const run = localized("button", "industrial.execution.run");
  run.type = "submit";
  run.className = "btn btn--outline";
  form.append(modeLabel, channelHost, run);
  const output = document.createElement("div");
  output.classList.add("industrial-replay-table");
  output.setAttribute("role", "status");
  let fields = [], revision = 0, evidence = null;
  const format = value => numberFormatter(getLocale()).format(value);
  const channelLabel = channel => channel === "direct" ? t("industrial.execution.direct") : channel;
  const actions = industrialReportActions({
    t, getLocale,
    readText: () => evidence ? [
      t("industrial.sim.notice"),
      t("industrial.execution." + evidence.mode),
      t("industrial.sim.stopped"),
      ...evidence.receipts.map(receipt => [format(receipt.sequence),
        ...evidence.channels.map(c => channelLabel(c) + ": " + format(receipt.setpoints[c]) + "%")].join(" | ")),
    ].join("\n") : null,
    title: () => t("industrial.execution.title"),
    filename: "industrial-injection-rehearsal",
  });
  const invalidate = () => {
    revision++;
    run.disabled = false;
    output.replaceChildren();
    evidence = null;
    actions.refresh();
  };
  const renderFields = () => {
    channelHost.replaceChildren();
    fields = topologies[mode.value].map(channel => {
      const label = document.createElement("label");
      label.append(channel === "direct" ? localized("span", "industrial.execution.direct") : channel, " (%) ");
      const input = document.createElement("input");
      input.type = "number";
      input.min = "0";
      input.max = "100";
      input.step = "0.01";
      input.required = true;
      input.value = "0";
      input.addEventListener("input", invalidate);
      label.append(input);
      channelHost.append(label);
      return [channel, input];
    });
  };
  mode.addEventListener("change", () => { invalidate(); renderFields(); });
  renderFields();

  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (run.disabled) return;
    const selected = mode.value;
    const setpoints = Object.fromEntries(fields.map(([channel, input]) => [channel, input.valueAsNumber]));
    if (Object.values(setpoints).some(value => !Number.isFinite(value) || value < 0 || value > 100 || Math.abs(value * 100 - Math.round(value * 100)) > 1e-8)) return;
    invalidate();
    const current = revision;
    run.disabled = true;
    try {
      const result = await api.rehearseInjection({ steps: [{ setpoints }] });
      if (current !== revision) return;
      const channels = Object.keys(setpoints).sort();
      const valid = result?.mode === "simulation" && result.physical_actuation === false && result.stopped === true
        && Array.isArray(result.channels) && result.channels.length === channels.length
        && result.channels.every((channel, index) => channel === channels[index])
        && Array.isArray(result.receipts) && result.receipts.length === 2
        && result.receipts.every((receipt, index) =>
          receipt?.sequence === index + 1 && receipt.acknowledged === true
          && receipt.setpoints && Object.keys(receipt.setpoints).length === channels.length
          && Array.isArray(receipt.readback_registers) && receipt.readback_registers.length === channels.length
          && channels.every((channel, i) => {
            const expected = index === 0 ? setpoints[channel] : 0;
            return receipt.setpoints[channel] === expected
              && receipt.readback_registers[i] === Math.round(expected * 100);
          }));
      if (!valid) throw Error("Invalid rehearsal receipt");
      evidence = { mode: selected, channels, receipts: result.receipts };
      const table = document.createElement("table");
      for (const receipt of result.receipts) {
        const row = table.insertRow();
        row.insertCell().textContent = format(receipt.sequence);
        for (const channel of channels) row.insertCell().textContent = channelLabel(channel) + ": " + format(receipt.setpoints[channel]) + "%";
      }
      output.append(table);
      actions.refresh();
    } catch (error) {
      if (current === revision) {
        output.textContent = t("industrial.execution.error");
        notifications?.reportError(error, t("industrial.execution.error"));
      }
    } finally { if (current === revision) run.disabled = false; }
  });
  const handoff = createNumericHandoffView({api,t,getLocale});
  panel.append(title, notice, form, output, actions.panel, handoff.panel);
  return { panel, close: () => { invalidate(); handoff.close(); } };
}
