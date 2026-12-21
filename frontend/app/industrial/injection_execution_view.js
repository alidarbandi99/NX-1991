import { pairedValueBars, reportVisuals } from "./industrial_visuals.js";
import { createNumericHandoffView } from "./numeric_handoff_view.js";
import { industrialReportActions } from "./industrial_report_actions.js";
import { numberFormatter } from "../formatting.js";

// Three independent manual topologies. These are rehearsal setpoints only,
// not calculated doses or physical actuator commands.
import { rehearsalModes as topologies } from "./tank_channels.js";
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
  mode.value = "twelve";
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
  let formatter,locale;
  const format = value => {
    if(!formatter || locale!==getLocale()){
      locale=getLocale();
      formatter=numberFormatter(locale);
    }
    return formatter.format(value);
  };
  const channelLabel = channel => channel === "direct" ? t("industrial.execution.direct") : channel;
  const actions = industrialReportActions({
    t, getLocale,
    readText: () => evidence ? [
      t("industrial.sim.notice"),
      t("industrial.execution." + evidence.mode),
      t("industrial.sim.stopped"),
      ...evidence.receipts.map(receipt => [format(receipt.sequence),
        ...evidence.channels.map(c => channelLabel(c) + ": " + format(receipt.setpoints[c]) + "% → " + format(receipt.readback_registers[evidence.channels.indexOf(c)] / 100) + "%")].join(" | ")),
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
  const add = localized("button","industrial.execution.addStep");
  const stop = localized("button","industrial.execution.cancel");
  for (const button of [add,stop]) {
    button.type = "button";
    button.className = "btn btn--outline";
    form.insertBefore(button,run);
  }
  stop.addEventListener("click",invalidate);
  function renumber() {
    add.disabled = fields.length >= 100;
    fields.forEach(({legend,remove},i) => {
      legend.textContent = "#" + format(i+1);
      remove.disabled = fields.length === 1;
    });
  }
  function appendStep() {
    if (fields.length >= 100) return;
    invalidate();
    const group = document.createElement("fieldset");
    const legend = document.createElement("legend");
    group.append(legend);
    const remove = localized("button","industrial.execution.removeStep");
    remove.type = "button";
    remove.className = "btn btn--outline";
    remove.onclick = () => {
      if (fields.length <= 1) return;
      invalidate();
      fields = fields.filter(item => item.group !== group);
      group.remove();
      renumber();
    };
    const inputs = topologies[mode.value].map(channel => {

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
      group.append(label);
      return [channel, input];
    });
    group.append(remove);
    channelHost.append(group);
    fields.push({group,legend,remove,inputs});
    renumber();
  }
  const renderFields = () => {
    fields = [];
    channelHost.replaceChildren();
    appendStep();
  };
  mode.addEventListener("change", () => { invalidate(); renderFields(); });
  add.onclick = appendStep;
  renderFields();

  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (run.disabled) return;
    const selected = mode.value;
    const steps = fields.map(({inputs}) => ({
      setpoints: Object.fromEntries(inputs.map(([channel,input]) => [channel,input.valueAsNumber])),
    }));
    const setpoints = steps[0].setpoints;
    if (steps.some(step => Object.values(step.setpoints).some(value => !Number.isFinite(value) || value < 0 || value > 100 || Math.abs(value * 100 - Math.round(value * 100)) > 1e-8))) return;
    invalidate();
    const current = revision;
    run.disabled = true;
    try {
      const result = await api.rehearseInjection({ steps });
      if (current !== revision) return;
      const channels = Object.keys(setpoints).sort();
      const valid = result?.mode === "simulation" && result.physical_actuation === false && result.stopped === true
        && Array.isArray(result.channels) && result.channels.length === channels.length
        && result.channels.every((channel, index) => channel === channels[index])
        && Array.isArray(result.receipts) && result.receipts.length === steps.length + 1
        && result.receipts.every((receipt, index) =>
          receipt?.sequence === index + 1 && receipt.acknowledged === true
          && receipt.setpoints && Object.keys(receipt.setpoints).length === channels.length
          && Array.isArray(receipt.readback_registers) && receipt.readback_registers.length === channels.length
          && channels.every((channel, i) => {
            const expected = index < steps.length ? steps[index].setpoints[channel] : 0;
            return receipt.setpoints[channel] === expected
              && receipt.readback_registers[i] === Math.round(expected * 100);
          }));
      if (!valid) throw Error("Invalid rehearsal receipt");
      evidence = { mode: selected, channels, receipts: result.receipts };
      const table = document.createElement("table");
      const header = table.createTHead().insertRow();
      for (const name of ["#",...channels.map(channelLabel)]) {
        const cell=document.createElement("th");
        cell.scope="col";cell.textContent=name;header.append(cell);
      }
      const body=table.createTBody();
      for (const receipt of result.receipts) {
        const row = body.insertRow();
        row.insertCell().textContent = receipt.sequence===result.receipts.length ? t("industrial.sim.stopped") : format(receipt.sequence);
        for (const channel of channels) row.insertCell().textContent = channelLabel(channel) + ": " + format(receipt.setpoints[channel]) + "% → " + format(receipt.readback_registers[channels.indexOf(channel)] / 100) + "%";
      }
      output.append(table);
      const select=document.createElement("select"),chart=document.createElement("div");
      select.setAttribute("aria-label",title.textContent);
      for(const receipt of result.receipts)select.append(new Option("#"+format(receipt.sequence),receipt.sequence));
      select.onchange=()=>{
        chart.replaceChildren();
        const row=result.receipts[select.selectedIndex];
        if(!row||current!==revision)return;
        reportVisuals(chart,[pairedValueBars(title.textContent,channels.map((c,i)=>({
          name:channelLabel(c),values:[row.setpoints[c],row.readback_registers[i]/100]
        })),[t("common.target"),t("industrial.readback")],format,"%",{sharedScale:true})]);
      };
      output.append(select,chart);select.onchange();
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
