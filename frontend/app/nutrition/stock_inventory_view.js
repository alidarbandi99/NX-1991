import { parseAssayInput, roundDisplaySignificant } from "../formatting.js";
import { ecScopeLabel } from "./stock_ec_report.js";
export { manualECReportLines } from "./stock_ec_report.js";

export function renderStockRoleAndInventory({ id, tank, parent, settings, plan, t, textElement, preparedInput, changed, renderSettings }) {
  const details = document.createElement("details");
  details.append(textElement("summary", `${id} · ${t("stock.roleInventory")}`));
  const roleLabel = textElement("label", t("stock.roleInventory") + " ");
  const role = document.createElement("select");
  role.className = "input-field";
  role.dataset.tank = id;
  role.dataset.field = "role";
  for (const value of ["fertilizer", "micronutrient", "acid", "organic", "other", "inactive"]) {
    role.add(new window.Option(t(`stock.role.${value}`), value));
  }
  role.value = tank.role || "fertilizer";
  role.addEventListener("change", () => { tank.role = role.value; changed(); });
  roleLabel.append(role);
  details.append(roleLabel, textElement("p", t("stock.preparedNote"), "hint"));
  const toggle = document.createElement("input");
  toggle.type = "checkbox";
  toggle.checked = Boolean(tank.prepared);
  toggle.dataset.tank = id;
  toggle.dataset.field = "prepared";
  const toggleLabel = textElement("label", t("stock.usePrepared") + " ");
  toggleLabel.append(toggle);
  details.append(toggleLabel);
  toggle.addEventListener("change", () => {
    if (toggle.checked) tank.prepared = { available_liters: null, amounts_per_l: {} };
    else delete tank.prepared;
    changed();
    renderSettings();
  });
  if (tank.prepared) {
    details.open = true;
    const available = preparedInput(t("stock.preparedAvailable"), `stockPreparedAvailable-${id}`, (value) => {
      tank.prepared.available_liters = value;
      changed();
    });
    available.querySelector("input").value = tank.prepared.available_liters ?? "";
    const actual = preparedInput(t("stock.preparedActual"), `stockPreparedActual-${id}`, (value) => {
      if (value == null) delete tank.prepared.actual_liters;
      else tank.prepared.actual_liters = value;
      changed();
    });
    actual.querySelector("input").value = tank.prepared.actual_liters ?? "";
    details.append(actual, available);
    const knownUnits = new Map((plan?.ingredients || []).map((item) => [item.name, item.unit]));
    const names = new Set([...Object.keys(tank.prepared.amounts_per_l), ...[...knownUnits.keys()].filter((name) => settings.assignments[name] === id)]);
    for (const name of names) {
      const unit = knownUnits.get(name);
      const field = preparedInput(`${name} (${unit ? `${unit}/L` : t("stock.preparedUnknownUnit")})`, `stockPrepared-${id}-${name}`, (value) => {
        if (value == null) delete tank.prepared.amounts_per_l[name];
        else tank.prepared.amounts_per_l[name] = value;
        changed();
      });
      field.querySelector("input").value = tank.prepared.amounts_per_l[name] ?? "";
      details.append(field);
    }
  }
  parent.append(details);
}

export function renderManualECObservations({ plan, parent, t, textElement, onApply }) {
  const report = plan.delivery?.manual_ec;
  if (!report || !plan.exportable) return;
  const details = document.createElement("details");
  details.id = "stockManualEC";
  details.append(textElement("summary", t("stock.manualEcLabel")), textElement("p", t("stock.manualEcHint"), "hint"));
  const fields = new Map();
  for (const scope of report.scopes) {
    const label = textElement("label", ecScopeLabel(scope, t) + " · " + t("stock.manualEcLabel"));
    const input = document.createElement("input");
    input.type = "text";
    input.className = "input-field";
    input.inputMode = "decimal";
    input.id = "stockManualEC-" + scope;
    input.value = report.values_mS_cm_at_25[scope] ?? "";
    fields.set(scope, input);
    label.append(input);
    details.append(label);
  }
  const save = textElement("button", t("stock.manualEcSave"), "btn btn--outline");
  save.type = "button";
  save.id = "stockManualECSave";
  const status = textElement("p", "");
  status.setAttribute("role", "status");
  save.addEventListener("click", () => {
    const values = {};
    for (const [scope, input] of fields) {
      const value = parseAssayInput(input.value);
      if (value === null) continue;
      if (!Number.isFinite(value) || value < 0) {
        status.textContent = t("stock.manualEcInvalid");
        return;
      }
      values[scope] = value;
    }
    onApply(Object.keys(values).length ? {
      preparation_fingerprint: report.preparation_fingerprint,
      values_mS_cm_at_25: values,
    } : null);
  });
  details.append(save, status);
  parent.append(details);
}

export function renderBatchReview({ plan, parent, t, textElement: el, review }) {
  const identity = plan.delivery?.manual_ec?.preparation_fingerprint;
  if (!identity || !plan.exportable) return;
  const card = el("details", "", "table-card");
  card.append(el("summary", t("nutrition.observations")), el("p", t("nutrition.records"), "hint"));
  const reference = el("input", "", "input-field");
  reference.readOnly = true;
  reference.value = identity;
  reference.dir = "ltr";
  reference.setAttribute("aria-label", "preparation_fingerprint");
  const file = el("input", "", "input-field");
  file.type = "file";
  file.accept = ".json,application/json";
  file.setAttribute("aria-label", t("nutrition.observations"));
  const draft = el("textarea", "", "input-field");
  draft.dir = "ltr";
  draft.rows = 7;
  draft.placeholder = "JSON · batch_id, vessel_id, temperature_c, ph_range, batch_ph, stability, volume_error_litres";
  draft.setAttribute("aria-label", t("nutrition.records"));
  const run = el("button", t("nutrition.preview"), "btn btn--outline");
  run.type = "button";
  const output = el("div", "", "hint");
  output.setAttribute("aria-live", "polite");
  card.append(reference, file, draft, run, output);
  parent.append(card);
  let revision = 0;
  draft.addEventListener("input", () => { revision++; file.value = ""; output.replaceChildren(); });
  file.addEventListener("change", async () => {
    const id = ++revision;
    output.replaceChildren();
    draft.value = "";
    const selected = file.files[0];
    if (!selected) return;
    try {
      if (selected.size > 1000000) throw new Error(t("nutrition.recordError"));
      const value = await selected.text();
      if (id === revision) draft.value = value;
    } catch (error) {
      if (id === revision) output.textContent = error.message;
    }
  });
  run.addEventListener("click", async () => {
    const id = ++revision;
    output.textContent = "…";
    run.disabled = true;
    try {
      if (draft.value.length > 1000000) throw new Error(t("nutrition.recordError"));
      const evidence = JSON.parse(draft.value);
      const result = await review(evidence);
      if (id !== revision) return;
      const ph = result.batch_ph;
      output.replaceChildren(el("p", t("nutrition.reviewOnly")));
      output.append(el("p", "pH · " + (ph.status === "passed" ? "✓" : "✗") + " · " +
        (ph.measured_interval_ph?.map(value => roundDisplaySignificant(value, 6)).join(" – ") || "—")));
      if (result.failure) output.append(el("p", result.failure.message || result.failure.code));
      const stability = result.stability;
      if (stability) {
        output.append(el("p", t("nutrition.stability") + " · " + stability.status + " · " +
          (stability.observed_hours == null ? "—" : roundDisplaySignificant(stability.observed_hours, 6) + " h")));
        for (const reason of stability.failures) output.append(el("p", reason.message || reason.code));
      } else output.append(el("p", t("nutrition.stability") + " · —"));
    } catch (error) {
      if (id === revision) output.textContent = error instanceof SyntaxError ? t("nutrition.recordError") : error.message;
    } finally { run.disabled = false; }
  });
}
