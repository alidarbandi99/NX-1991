import { waterInputUnits } from "./units.js";
import { createElement as node, createButton } from "./dom.js";
import { parseAssayInput } from "./formatting.js";
import { localeDirection } from "../i18n/runtime.js";

export const laboratoryLinks = [
  { control: "soilNutritionEnabled", context: "solverSoilContext", translation: "tissue.soilLink", short: "contextTools.soil", view: "soil", tab: "analysis" },
  { control: "tissueNutritionEnabled", context: "solverTissueContext", translation: "tissue.linkEnabled", short: "contextTools.tissue", view: "tissue", tab: "analysis" },
];

export function createNutritionWaterViews({
  q, body, cleanup, closePanel, transfer, addPanelButton, t, i18n,
  water, shell, stocks, getRevision,
}) {
  function labStatus(link) {
    if (!q(link.control).checked) return t("off");
    return t(q(link.context).hidden ? "waitingSample" : "linked");
  }
  function renderLabLink(link, parent = body) {
    const control = q(link.control);
    const row = node("div", "nutrition-lab-link");
    const caption = createButton("nutrition-lab-label", i18n.t(link.short));
    caption.addEventListener("click", () => shell.show(link.view, { detail: link.tab }));
    const state = node("small", "nutrition-lab-state");
    const toggle = node("button", "nutrition-lab-switch");
    toggle.type = "button";
    toggle.dataset.labSwitch = link.view;
    toggle.setAttribute("role", "switch");
    toggle.setAttribute("aria-label", i18n.t(link.translation));
    const sync = () => {
      toggle.setAttribute("aria-checked", String(control.checked));
      toggle.textContent = control.checked ? t("on") : t("off");
      state.hidden = !control.checked;
      state.textContent = control.checked ? labStatus(link) : "";
    };
    toggle.addEventListener("click", () => {
      control.checked = !control.checked;
      control.dispatchEvent(new window.Event("change", { bubbles: true }));
      sync();
    });
    control.addEventListener("change", sync);
    const watch = new window.MutationObserver(sync);
    watch.observe(q(link.context), { attributes: true, attributeFilter: ["hidden"] });
    cleanup.push(() => { control.removeEventListener("change", sync); watch.disconnect(); });
    const description = node("div", "nutrition-lab-description");
    description.append(caption, state);
    row.append(description, toggle);
    parent.append(row);
    sync();
  }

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
    const choose = node("button", "btn btn--outline nutrition-water-choose", t("selectSample"));
    choose.type = "button";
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
    const links = node("div", "nutrition-water-links");
    for (const link of laboratoryLinks) renderLabLink(link, links);
    header.append(links);
    renderWaterUnit(header);
  }

  function renderWater(revision) {
    renderWaterHeader();
    // Reuse the existing shared inlet temperature controller in the water form.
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
    soilLink() { renderLabLink(laboratoryLinks[0]); },
    tissueLink() { renderLabLink(laboratoryLinks[1]); },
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
      const toggle = node("button", "nutrition-lab-switch");
      toggle.type = "button";
      toggle.id = "nutritionRoSwitch";
      toggle.setAttribute("role", "switch");
      toggle.setAttribute("aria-label", i18n.t("water.measuredRo"));
      toggle.setAttribute("aria-controls", "roAnalysisPanel");
      const sync = () => {
        toggle.setAttribute("aria-checked", String(measured.checked));
        toggle.textContent = measured.checked ? t("on") : t("off");
      };
      toggle.addEventListener("click", () => {
        measured.checked = !measured.checked;
        measured.dispatchEvent(new window.Event("change", { bubbles: true }));
        sync();
      });
      measured.addEventListener("change", sync);
      cleanup.push(() => measured.removeEventListener("change", sync));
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
      sync();
      const confirm = () => {
        const value = parseAssayInput(draft.value);
        if (!draft.value.trim() || !Number.isFinite(value) || value < 0 || value > 100) {
          feedback.textContent = i18n.t("water.invalidOsmosisPercent");
          draft.setAttribute("aria-invalid", "true");
          return;
        }
        source.value = String(value);
        source.dispatchEvent(new window.Event("input", { bubbles: true }));
        source.dispatchEvent(new window.Event("change", { bubbles: true }));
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
