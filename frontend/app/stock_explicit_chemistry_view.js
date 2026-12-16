import { stockChemistryAllocationLabel } from "../i18n/nutrition.js";
import { createButton } from "./dom.js";
import { numericDraft } from "./formatting.js";
import { stockScientificContract as contract } from "./stock_scientific_contract.js";
import { CHEMISTRY_BASES } from "./stock_chemistry_model.js";
export { temperatureFields, chemistryFields, stockNumericDraftValid, CHEMISTRY_BASES, explicitChemistryPointsValid } from "./stock_chemistry_model.js";
export { stockChemistryLines } from "./stock_chemistry_report.js";

const blankStream = () => ({ solvent_kg: null, residual_charge_eq_per_kg_water: null, totals_mol_per_kg_water: {} });
const blankPoint = () => ({ temperature_c: null, measured_ph: null, allocate_solids: false, phase_scope: "selected", streams: [blankStream()] });
export function renderExplicitChemistryPoints({ parent, settings, t, changed, rerender }) {
  const details = document.createElement("details");
  details.id = "stockExplicitPoints";
  const summary = document.createElement("summary");
  summary.textContent = t("stock.explicitPoint");
  const hint = document.createElement("p");
  hint.className = "hint";
  hint.textContent = t("stock.chemistryLocal") + " " + t("pointForm.hint");
  details.append(summary, hint);
  const points = settings.chemistry_points || {};
  details.open = Object.keys(points).length > 0;
  function button(target, key, action, disabled = false) {
    const b = createButton("btn btn--outline", t(key));
    b.dataset.pointAction = key;
    b.disabled = disabled;
    b.addEventListener("click", () => { action(); changed(); rerender(); });
    target.append(b);
  }
  function field(target, labelText, record, key, optional = false) {
    const label = document.createElement("label");
    label.textContent = labelText;
    const input = document.createElement("input");
    input.type = "text";
    input.inputMode = "decimal";
    input.className = "input-field";
    input.dataset.pointField = key;
    input.value = record[key] ?? "";
    input.addEventListener("input", () => {
      const value = numericDraft(input.value);
      if (value === null && optional) delete record[key];
      else record[key] = value;
      changed();
    });
    label.append(input);
    target.append(label);
  }
  for (const [name, point] of Object.entries(points)) {
    const group = document.createElement("fieldset");
    group.dataset.chemistryPoint = name;
    const legend = document.createElement("legend");
    legend.textContent = name;
    group.append(legend);
    field(group, t("stock.temperatureCurrent") + " (°C)", point, "temperature_c");
    field(group, t("stock.chemistryPh"), point, "measured_ph", true);
    const allocation = document.createElement("label");
    allocation.textContent = t("stock.chemistryAllocation");
    const select = document.createElement("select");
    for (const [value, key] of [["screen", "screen"], ["selected", "selected"], ["all_supported", "all"]]) {
      select.add(new window.Option(stockChemistryAllocationLabel(t, key), value));
    }
    select.value = point.allocate_solids ? point.phase_scope || "selected" : "screen";
    select.addEventListener("change", () => {
      point.allocate_solids = select.value !== "screen";
      point.phase_scope = select.value === "all_supported" ? "all_supported" : "selected";
      changed();
    });
    allocation.append(select);
    group.append(allocation);
    for (const [index, stream] of point.streams.entries()) {
      const streamGroup = document.createElement("fieldset");
      streamGroup.dataset.chemistryStream = String(index);
      const streamLegend = document.createElement("legend");
      streamLegend.textContent = t("pointForm.stream") + " " + (index + 1);
      streamGroup.append(streamLegend);
      field(streamGroup, t("pointForm.solvent") + " (kg)", stream, "solvent_kg");
      field(streamGroup, t("stock.chemistryCharge") + " (eq/kg)", stream, "residual_charge_eq_per_kg_water");
      for (const key of CHEMISTRY_BASES) field(streamGroup, key + " (mol/kg)", stream.totals_mol_per_kg_water, key, key !== contract.chemistryRequiredComponent);
      button(streamGroup, "pointForm.removeStream", () => point.streams.splice(index, 1), point.streams.length === contract.streams.min_length);
      group.append(streamGroup);
    }
    button(group, "pointForm.addStream", () => point.streams.push(blankStream()), point.streams.length >= contract.streams.max_length);
    button(group, "pointForm.removePoint", () => {
      delete points[name];
      if (!Object.keys(points).length) delete settings.chemistry_points;
    });
    details.append(group);
  }
  button(details, "pointForm.addPoint", () => {
    let index = 1;
    while (Object.prototype.hasOwnProperty.call(points, "P" + index)) index++;
    points["P" + index] = blankPoint();
    settings.chemistry_points = points;
  }, Object.keys(points).length >= contract.points.max_length);
  parent.append(details);
}

