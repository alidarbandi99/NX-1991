import { parseAssayInput, numberFormatter } from "../formatting.js";
import { waterInputUnits } from "./recipe_units.js";
import { createElement as node, createButton, bindCheckboxProjection, commitControlEdit } from "../dom.js";
import { parseNutritionOsmosisPercent } from "./nutrition_water_payload.js";
import { localeDirection } from "../../i18n/runtime.js";

export function createNutritionWaterViews({
  q, body, cleanup, closePanel, transfer, addPanelButton, t, i18n,
  water, solver, shell, stocks, getRevision,
}) {
  function renderWaterUnit(parent = body) {
    const source = q("waterUnitToggle");
    const group = node("div", "nutrition-water-unit");
    const label = node("label", "", t("inputUnit"));
    const select = node("select", "input-field nutrition-water-unit-select");
    select.id = "nutritionWaterInputUnit";
    label.htmlFor = select.id;
    select.dir = "ltr";
    for (const [value, symbol] of Object.entries(waterInputUnits)) {
      select.append(new window.Option(symbol, value));
    }
    const sync = () => { select.value = water.inputUnit; };
    select.addEventListener("change", () => water.setInputUnit(select.value));
    source.addEventListener("water-unit-changed", sync);
    cleanup.push(() => source.removeEventListener("water-unit-changed", sync));
    group.append(label, select);
    parent.append(group);
    sync();
  }

  // Disposable, user-selected copies only. Never subscribe to another owner,
  // persist a sample, or overwrite the active water profile or formula.
  function renderAssays(header) {
    const text = key => i18n.t("assay." + key);
    const panel = node("div", "nutrition-water-sample");
    const result = node("div", "hint");
    result.setAttribute("aria-live", "polite");
    let revision = 0;
    const invalidate = () => { revision++; result.replaceChildren(); };
    cleanup.push(invalidate);
    panel.addEventListener("input", event => {
      if (event.target !== check) check.checked = false;
      invalidate();
    });
    const controls = {};
    function field(parent, key, numeric = false) {
      const label = node("label", "", text(key));
      const input = node("input", "input-field");
      input.maxLength = 200;
      if (numeric) input.inputMode = "decimal";
      label.append(input);
      parent.append(label);
      controls[key] = input;
    }
    const forms = {};
    const extra = node("div");
    for (const owner of ["water", "soil", "tissue"]) {
      const row = node("div", "nutrition-ro-control");
      const toggle = createButton("nutrition-ro-switch", t("off"));
      toggle.setAttribute("role", "switch");
      toggle.setAttribute("aria-label", text(owner));
      toggle.setAttribute("aria-checked","false");
      row.append(node("span", "", text(owner)), toggle);
      const group = node("div");
      const file = node("input", "input-field");
      file.type = "file";
      file.accept = ".json,application/json";
      file.setAttribute("aria-label", text(owner) + " JSON");
      group.hidden = true;
      group.append(file);
      if (owner === "soil") { field(group,"area",true); field(group,"fraction",true); }
      if (owner === "tissue") { field(group,"element"); field(group,"mass",true); }
      forms[owner] = { group, file };
      toggle.addEventListener("click", () => {
        group.hidden = !group.hidden;
        if (group.hidden) group.querySelectorAll("input").forEach(input => { input.value = ""; });
        toggle.setAttribute("aria-checked", String(!group.hidden));
        toggle.textContent = t(group.hidden ? "off" : "on");
        extra.hidden = Object.values(forms).every(form => form.group.hidden);
        scope.hidden = forms.soil.group.hidden && forms.tissue.group.hidden;
        check.checked = false;
        invalidate();
      });
      panel.append(row,group);
    }
    const scope = node("div");
    for (const key of ["field","period","reference"]) field(scope,key);
    const confirm = node("label",""," " + text("confirm"));
    const check = node("input");
    check.type = "checkbox"; confirm.prepend(check);
    const preview = createButton("btn btn--outline", text("preview"));
    extra.hidden = true;
    extra.append(scope,confirm,preview,result);
    panel.append(extra);
    header.append(panel);
    preview.addEventListener("click",async () => {
      invalidate();
      const ticket = revision;
      preview.disabled = true;
      try {
        if (!check.checked) throw new Error(text("confirm"));
        const evidence = { confirmed: true };
        if (!scope.hidden) {
          evidence.field_id = controls.field.value.trim();
          evidence.period = controls.period.value.trim();
          evidence.reference = controls.reference.value.trim();
        }
        for (const [owner,{group,file}] of Object.entries(forms)) {
          if (group.hidden) continue;
          const sample = file.files[0];
          if (!sample || sample.size > 2000000) throw new Error(text("invalid"));
          const data = JSON.parse(await sample.text());
          if (ticket !== revision) return;
          if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error(text("invalid"));
          if (owner === "water") evidence.water = {schema:data.schema,sample:data.sample,mg_per_l:data.mg_per_l,kh_dkh:data.kh_dkh};
          if (owner === "soil") evidence.soil = {
            schema:data.schema, sample:data.sample_metadata?.lab_number,
            field_id:data.sample_metadata?.field_id, status:data.mineral_inventory?.status,
            kg_n_per_ha:data.mineral_inventory?.kg_n_per_ha, area_ha:parseAssayInput(controls.area.value),
            batch_fraction:parseAssayInput(controls.fraction.value)/100,
          };
          if (owner === "tissue") evidence.tissue = {
            schema:data.schema,sample:data.sample,reference:data.reference,spray_checked:data.spray_checked,
            dry_matter_mg_per_kg:data.dry_matter_mg_per_kg,status_by_element:data.status_by_element,
            element:controls.element.value.trim(),replacement_g:parseAssayInput(controls.mass.value),
          };
        }
        const report = await solver.previewBudget(evidence);
        if (ticket !== revision) return;
        const budget = report.nutrient_diagnostics.reviewed_budget;
        const format = numberFormatter(i18n.getLocale(),{maximumSignificantDigits:6});
        result.append(node("p","",text("draft")+" · "+format.format(report.liters)+" L · "+report.nutrient_diagnostics.feasibility.status));
        result.append(node("p","",text("columns")+" (mg/L)"));
        for (const [key,original] of Object.entries(budget.original_mg_per_l)) {
          const values = [original, budget.replacement_mg_per_l[key] ?? 0, budget.remaining_mg_per_l[key], report.achieved_elements_mg_per_l[key] ?? 0];
          result.append(node("p","",key+" · "+values.map(v=>format.format(v)).join(" / ")));
        }
        for (const warning of report.nutrient_diagnostics.feasibility.warnings) result.append(node("p","",[warning.element,warning.code].filter(Boolean).join(" · ")));
        for (const dose of report.fertilizers) result.append(node("p","",dose.name+" · "+solver.formatBudgetDose(dose)));
      } catch {
        if (ticket === revision) result.textContent = text("invalid");
      } finally { preview.disabled = false; }
    });
  }

  function renderWaterHeader() {
    const header = node("div", "nutrition-water-header");
    const sample = node("div", "nutrition-water-sample");
    const name = q("waterProfileName");
    const label = node("label", "", t("sampleName"));
    label.htmlFor = name.id;
    sample.append(label);
    const nameRow = node("div", "nutrition-water-name-row");
    sample.append(nameRow);
    header.append(sample);
    body.append(header);
    transfer(name, nameRow);
    const choose = createButton("btn btn--outline nutrition-water-choose", t("selectSample"));
    choose.addEventListener("click", async () => {
      const revision = getRevision();
      choose.disabled = true;
      try {
        if (await water.saveNamedDraft() && revision === getRevision()) {
          // Keep the water form as the parent: selection, Back and Escape
          // return to this form instead of the nutrition dashboard.
          shell.show("nutrition", { detail: "waterBank", scroll: false });
        }
      } finally { choose.disabled = false; }
    });
    nameRow.append(choose);
    renderAssays(header);
    renderWaterUnit(header);
  }

  function renderWater(revision) {
    renderWaterHeader();
    // Nutrition-owned water temperature for acid and solution chemistry.
    cleanup.push(stocks.mountFarmerLiquidView("water"));
    for (const element of stocks.manualSetupNodes("temperature")) transfer(element);
    transfer(q("waterValuesTable"));
    body.append(node("p", "nutrition-water-autosave", t("automaticDraftSaving")));
    const apply = addPanelButton(t("apply"), async () => {
      apply.disabled = true;
      try {
        if (await water.saveNamedDraft() && revision === getRevision()) closePanel();
      } finally { apply.disabled = false; }
    }, true);
  }

  const waterPanels = {
    ro() {
      const source = q("osmosisPercent");
      const measured = q("useMeasuredRo");
      const header = node("div", "nutrition-ro-header");
      const percentGroup = node("div", "nutrition-ro-control");
      const caption = node("label", "", i18n.t("water.osmosisPercent"));
      const draft = node("input", "input-field");
      draft.id = "nutritionRoDraft";
      draft.type = "text";
      draft.inputMode = "decimal";
      draft.dir = "ltr";
      draft.value = source.value;
      caption.htmlFor = draft.id;
      percentGroup.append(caption, draft);
      const switchGroup = node("div", "nutrition-ro-control");
      const switchCaption = node("span", "", i18n.t("water.roAnalysis"));
      const toggle = createButton("nutrition-ro-switch");
      toggle.id = "nutritionRoSwitch";
      toggle.setAttribute("role", "switch");
      toggle.setAttribute("aria-label", i18n.t("water.measuredRo"));
      toggle.setAttribute("aria-controls", "roAnalysisPanel");
      const projection = bindCheckboxProjection(toggle, measured, {
        label: checked => checked ? t("on") : t("off"),
        syncAfterClick: true,
      });
      cleanup.push(projection.dispose);
      switchGroup.append(switchCaption, toggle);
      header.append(percentGroup, switchGroup);
      body.append(header);
      renderWaterUnit(header);
      const feedback = node("p", "hint");
      feedback.setAttribute("aria-live", "polite");
      body.append(feedback);
      transfer(q("roAnalysisPanel"));
      water.setRoEditorVisible(true);
      cleanup.push(() => water.setRoEditorVisible(false));
      projection.sync();
      const confirm = () => {
        const value = parseNutritionOsmosisPercent(draft.value);
        if (value === null) {
          feedback.textContent = i18n.t("water.invalidOsmosisPercent");
          draft.setAttribute("aria-invalid", "true");
          return;
        }
        source.value = String(value);
        commitControlEdit(source);
        closePanel();
      };
      draft.addEventListener("input", () => {
        draft.removeAttribute("aria-invalid");
        feedback.textContent = "";
      });
      draft.addEventListener("keydown", event => {
        if (event.key === "Enter") { event.preventDefault(); confirm(); }
      });
      addPanelButton(t("apply"), confirm, true);
    },
    waterBreakdown() {
      const breakdown = q("waterSourceBreakdown");
      if (breakdown.hidden) body.append(node("p", "hint", t("notConfigured")));
      else {
        const surface=node("section","nutrition-water-source-view");
        surface.dir=localeDirection(i18n.getLocale());
        body.append(surface);
        for (const element of Array.from(breakdown.children).filter(el => el.tagName !== "SUMMARY")) transfer(element,surface);
      }
    },
  };
  return { renderWater, waterPanels };
}
