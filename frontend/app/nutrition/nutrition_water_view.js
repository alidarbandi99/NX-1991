import { waterInputUnits } from "./recipe_units.js";
import { createElement as node, createButton, bindCheckboxProjection, commitControlEdit } from "../dom.js";
import { parseNutritionOsmosisPercent } from "./nutrition_water_payload.js";
import { localeDirection } from "../../i18n/runtime.js";

export function createNutritionWaterViews({
  q, body, cleanup, closePanel, transfer, addPanelButton, t, i18n,
  water, shell, stocks, getRevision,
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
