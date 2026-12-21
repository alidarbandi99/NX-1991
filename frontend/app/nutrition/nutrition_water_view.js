import { readBatchCredits } from "./batch_credit_contract.js";
import { numberFormatter } from "../formatting.js";
import { waterInputUnits } from "./recipe_units.js";
import { createElement as node, createButton, bindCheckboxProjection, commitControlEdit } from "../dom.js";
import { parseNutritionOsmosisPercent } from "./nutrition_water_payload.js";
import { diagnosticWarningLines } from "./solver_diagnostic_warnings.js";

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
    // A changed water field, selected file or confirmation invalidates the
    // displayed preview as well as an in-flight request.
    const onDraftEdit = event => {
      if (event.target !== check) check.checked = false;
      invalidate();
    };
    body.addEventListener("input", onDraftEdit);
    body.addEventListener("change", onDraftEdit);
    cleanup.push(() => {
      body.removeEventListener("input", onDraftEdit);
      body.removeEventListener("change", onDraftEdit);
    });
    const forms = {};
    const extra = node("div");
    const switchboard=node("div","nutrition-assay-switchboard");
    const fileboard=node("div","nutrition-assay-files");
    for (const owner of ["soil", "tissue"]) {
      const row = node("div", "nutrition-assay-switch");
      const caption=node("span","",text(owner));
      const segmented=node("div","nutrition-assay-segmented");
      segmented.setAttribute("role","group");
      segmented.setAttribute("aria-label",text(owner));
      const off=createButton("nutrition-assay-off",t("off"));
      const on=createButton("nutrition-assay-on",t("on"));
      segmented.append(off,on);
      row.append(caption,segmented);
      const group = node("div","nutrition-assay-file");
      const file = node("input", "input-field");
      file.type = "file";
      file.accept = ".json,application/json";
      file.setAttribute("aria-label", text(owner) + " JSON");
      group.hidden = true;
      group.append(node("label","",text(owner)),file);
      forms[owner] = { group, file };
      function setEnabled(enabled){
        group.hidden=!enabled;
        if(!enabled)file.value="";
        off.setAttribute("aria-pressed",String(!enabled));
        on.setAttribute("aria-pressed",String(enabled));
        extra.hidden=Object.values(forms).every(form=>form.group.hidden);
        scope.hidden=Object.values(forms).every(form=>form.group.hidden);
        check.checked=false;
        invalidate();
      }
      off.setAttribute("aria-pressed","true");on.setAttribute("aria-pressed","false");
      off.addEventListener("click",()=>setEnabled(false));
      on.addEventListener("click",()=>setEnabled(true));
      switchboard.append(row);fileboard.append(group);
    }
    panel.append(switchboard,fileboard);
    const scope = node("div");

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
        const evidence = { confirmed: true, credits: [] };
        const selectedFiles = new Set();
        for (const {group,file} of Object.values(forms)) {
          if (group.hidden) continue;
          const sample = file.files[0];
          if (!sample || sample.size > 2000000) throw new Error(text("invalid"));
          const contents = await sample.text();
          if (ticket !== revision) return;
          // Reject the same selected file in both independent slots. The
          // numerical file format itself remains unchanged.
          const identity = JSON.stringify([sample.name, sample.size, sample.lastModified, contents]);
          if (selectedFiles.has(identity)) throw new Error(text("invalid"));
          selectedFiles.add(identity);
          evidence.credits.push(readBatchCredits(JSON.parse(contents)));
        }
        if (!evidence.credits.length) throw new Error(text("invalid"));
        const report = await solver.previewBudget(evidence);
        if (ticket !== revision) return;
        const budget = report.nutrient_diagnostics.reviewed_budget;
        const format = numberFormatter(i18n.getLocale(),{maximumSignificantDigits:6});
        const fmt = value => Number.isFinite(value) ? format.format(value) : "—";
        const statusKey = "assay.status." + report.nutrient_diagnostics.feasibility.status;
        const status = i18n.t(statusKey, {}, {optional:true});
        result.append(node("p","",text("draft")+" · "+fmt(report.liters)+" L"+(status === statusKey ? "" : " · "+status)));
        result.append(node("p","",text("columns")+" (mg/L)"));
        for (const [key,original] of Object.entries(budget.original_mg_per_l)) {
          const values = [original, budget.replacement_mg_per_l[key] ?? 0, budget.remaining_mg_per_l[key], report.achieved_elements_mg_per_l?.[key]];
          result.append(node("p","",key+" · "+values.map(fmt).join(" / ")));
        }
        for (const warning of diagnosticWarningLines(report, i18n.t, fmt)) result.append(node("p","",warning));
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
    return header;
  }

  function renderWater(revision) {
    const header=renderWaterHeader();
    // Nutrition-owned measured water temperature; no guessed/default reading.
    cleanup.push(stocks.mountFarmerLiquidView("water"));
    for (const element of stocks.manualSetupNodes("temperature")) transfer(element,header);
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
        surface.dir="ltr";
        body.append(surface);
        for (const element of Array.from(breakdown.children).filter(el => el.tagName !== "SUMMARY")) transfer(element,surface);
      }
    },
  };
  return { renderWater, waterPanels };
}
