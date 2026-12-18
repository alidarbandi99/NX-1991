import { qs, qsa, createTextElement } from "../dom.js";
import { parseAssayInput } from "../formatting.js";
import { stockScientificContract, finiteWithinScientificBounds } from "./stock_scientific_contract.js";
const contract = stockScientificContract;
import { stockAcidReasonLabel, stockChemistryStatusLabel } from "../../i18n/nutrition/preparation_labels_v1.js";

const fields = {
  temperature_c: contract.temperature,
  ...contract.solutionFields,
  measured_final_ph: { ...contract.solutionFields.measured_final_ph, optional: true },
  residual_charge_eq_per_kg_water: { optional: true },
};

export function createSolutionChemistryView({ panel, t, format, onChange }) {
  const enabled = qs("[data-chemistry-enabled]", panel);
  const species = qs("[data-species-ec]", panel);
  const scope = qs("[data-chemistry-scope]", panel);
  const allocate = qs("[data-chemistry-allocate]", panel);
  const output = qs("[data-chemistry-output]", panel);
  const invalidMessage = qs("[data-chemistry-invalid]", panel);
  const inputs = qsa("[data-chemistry-key]", panel);

  function sync() {
    for (const control of [...inputs, scope, allocate, species]) control.disabled = !enabled.checked;
  }

  function options() {
    if (!enabled.checked) return null;
    const values = { phase_scope: scope.value, allocate_solids: allocate.checked };
    if (species.checked) values.species_ec = true;
    for (const input of inputs) {
      const key = input.dataset.chemistryKey;
      const rule = fields[key];
      const value = parseAssayInput(input.value);
      if (value === null && rule.optional) continue;
      if (!finiteWithinScientificBounds(value, rule)) {
        throw new RangeError(t("chemistry.invalidInput"));
      }
      values[key] = value;
    }
    return values;
  }

  function valid() {
    try {
      options();
      return true;
    } catch (error) {
      if (!(error instanceof RangeError)) throw error;
      return false;
    }
  }

  function showValidity() {
    invalidMessage.hidden = valid();
  }

  function render(report) {
    output.replaceChildren();
    output.hidden = !report;
    if (!report) return;
    const lines = [stockChemistryStatusLabel(t, report.status)];
    if (Number.isFinite(report.ph)) {
      const label = report.ph_basis === "measured_final_solution" ? "stock.chemistryPh" : "chemistry.modelPh";
      lines.push(`${t(label)} ${format(report.ph)}`);
    }
    if (species.checked) {
      const ec = report.species_ec25;
      const interval = ec?.assumption_range_ms_cm;
      const detail = Number.isFinite(ec?.ec25_ms_cm) ? format(ec.ec25_ms_cm)
        : interval?.length === 2 ? interval.map(value => format(value)).join(" – ") : null;
      lines.push(t("nutrition.species") + " · " + (detail ? detail + " mS/cm" : t("nutrition.noEc")));
      const missing = Object.keys(ec?.missing_charge_eq_per_kg || {});
      if (missing.length) lines.push(t("stock.chemistryMissing") + " · " + missing.join(", "));
    }
    if (report.missing?.length) lines.push(`${t("stock.chemistryMissing")} · ${report.missing.join(", ")}`);
    if (report.reason) lines.push(`${t("stock.chemistryLimit")} · ${report.details || stockAcidReasonLabel(t, report.reason)}`);
    for (const [phase, info] of Object.entries(report.phases || {})) {
      if (Number.isFinite(info.saturation_index)) lines.push(`${phase} · SI ${format(info.saturation_index)}`);
    }
    for (const line of lines) {
      const text = createTextElement(
        "p", line);
      output.append(text);
    }
  }

  function restore(values) {
    enabled.checked = values != null;
    for (const input of inputs) input.value = values?.[input.dataset.chemistryKey] ?? "";
    scope.value = values?.phase_scope ?? "selected";
    species.checked = values?.species_ec === true;
    allocate.checked = values?.allocate_solids === true;
    sync();
    showValidity();
    render(null);
  }

  panel.addEventListener("input", () => {
    sync();
    showValidity();
    render(null);
    onChange();
  });
  sync();
  return { options, restore, render, valid };
}

export function mountNutritionPreviews({ panel, api, t, format, buildSolvePayload, apply }) {
  const el = createTextElement;
  const display = value => Number.isFinite(value) ? format(value) : "—";
  function card(title) {
    const box = el("details", "", "table-card");
    const fields = el("div", "", "rail-config-grid");
    const run = el("button", t("nutrition.preview"), "btn btn--outline");
    run.type = "button";
    const output = el("div", "", "hint");
    output.setAttribute("aria-live", "polite");
    box.append(el("summary", title), fields, run, output);
    panel.append(box);
    let revision = 0;
    function clear() { revision++; output.replaceChildren(); }
    box.addEventListener("input", event => { event.stopPropagation(); clear(); });
    function field(name, choices) {
      const label = el("label", name + " ");
      const entry = el(choices ? "select" : "input", "");
      if (choices) for (const choice of choices) entry.append(el("option", choice));
      else entry.inputMode = "decimal";
      label.append(entry);
      fields.append(label);
      return (optional = false) => {
        if (choices) return entry.value;
        const value = parseAssayInput(entry.value);
        if (optional && value === null) return undefined;
        if (!Number.isFinite(value)) throw new Error(name + " · " + t("nutrition.invalidReview"));
        return value;
      };
    }
    function bind(request, render) {
      run.addEventListener("click", async () => {
        clear();
        const id = revision;
        run.disabled = true;
        output.textContent = "…";
        try {
          const result = await request();
          if (revision !== id) return;
          output.replaceChildren();
          render(result);
        } catch (error) {
          if (revision === id) output.textContent = error.message || t("errors.solveFailed");
        } finally { run.disabled = false; }
      });
    }
    return { field, bind, output, clear };
  }

  const ph = card(t("nutrition.trial"));
  const chemical = ph.field(t("nutrition.acid"), ["HNO3", "H2SO4", "H3PO4"]);
  const strength = ph.field(t("stock.acidConcentration"));
  const density = ph.field(t("editor.liquidDensity"));
  const low = ph.field("pH min");
  const high = ph.field("pH max");
  const limit = ph.field(t("nutrition.doseMax"));
  ph.bind(() => {
    const max = limit();
    if (max <= 0) throw new Error(t("nutrition.invalidReview"));
    return api.previewPH({
      payload: buildSolvePayload(),
      product: { chemical: chemical(), concentration_wt_percent: strength(), density_g_ml: density() },
      volumes_ml: Array.from({ length: 8 }, (_, i) => max * ((i + 1) / 8)),
      ph_range: [low(), high()],
    }, t("errors.solveFailed"));
  }, result => {
    ph.output.append(el("p", t("nutrition.reviewOnly")));
    if (result.best_fit_index == null) ph.output.append(el("p", t("nutrition.noFit")));
    result.trials.forEach((row, i) => {
      const label = display(row.trial_ml) + " mL · pH " + display(row.ph);
      const detail = el("details", "");
      detail.append(el("summary", (i === result.best_fit_index ? "★ " : "") + label));
      detail.append(el("p", [row.nutrient_fit, row.chemistry_status, row.reason, ...row.supersaturated].filter(Boolean).join(" · ")));
      for (const [key, value] of Object.entries(row.errors_mg_per_l)) {
        detail.append(el("p", "Δ " + key + " · " + display(value) + " mg/L"));
      }
      ph.output.append(detail);
    });
  });

  const design = card("Sonneveld · mmol/L");
  const ions = ["N_NH4", "K", "Ca", "Mg", "P", "N_NO3", "S"];
  const fields = ions.map(key => [key, design.field("A · " + key), design.field("B · " + key + " " + t("nutrition.change"))]);
  const ec = design.field("EC · dS/m");
  design.bind(() => {
    const baseline_mmol_l = {}, adjustments_mmol_l = {};
    for (const [key, base, correction] of fields) {
      baseline_mmol_l[key] = base();
      const delta = correction(true);
      if (delta !== undefined) adjustments_mmol_l[key] = delta;
    }
    return api.previewSonneveld({ baseline_mmol_l, adjustments_mmol_l, irrigation_ec_ds_m: ec() }, t("errors.solveFailed"));
  }, result => {
    const { A, B, C, D } = result.columns_mmol_l;
    design.output.append(el("p", "A / B / C / D · mmol/L"));
    for (const key of ions) {
      const values = [A[key], B[key] ?? 0, C[key], D[key]].map(display).join(" / ");
      design.output.append(el("p", key + " · " + values + " → " + display(result.targets_mg_l[key]) + " mg/L"));
    }
    const use = el("button", t("nutrition.applyTargets"), "btn btn--outline");
    use.type = "button";
    use.addEventListener("click", () => {
      try { apply(result.targets_mg_l); }
      catch (error) { design.output.append(el("p", error.message)); }
    });
    design.output.append(use);
  });
  return () => { ph.clear(); design.clear(); };
}
