import { waterExamples, exampleProfile } from "./water_examples.js";
import { createElement as node, createButton, observeChildren, dispatchControlEvent } from "../dom.js";
import { formatLocalizedNumber } from "../formatting.js";

// The panel owns disposal and revision state. Banks only project live source controls.
export function createNutritionBanks({
  q, body, cleanup, closePanel, transfer, addPanelButton, refresh, t, i18n,
  water, solver, shell, profiles, getRevision,
}) {
  function renderChoices(source, { searchable = false } = {}) {
    const search = node("input", "input-field nutrition-search");
    search.type = "search";
    search.placeholder = i18n.t("editor.searchPlaceholder");
    search.setAttribute("aria-label", search.placeholder);
    const list = node("div", "nutrition-formula-list");
    const cultivation = source.id === "cropFilter-cultivation";
    const substrate = source.id === "cropFilter-substrates";
    list.classList.add("nutrition-plain-choices");
    const render = () => {
      const term = search.value.trim().toLocaleLowerCase();
      list.replaceChildren();
      for (const option of source.options) {
        if ((cultivation || substrate) && !option.value) continue;
        const label = option.textContent;
        if (!label.toLocaleLowerCase().includes(term)) continue;
        const button = createButton("nutrition-choice", label);
        button.dataset.choiceValue = option.value;
        button.setAttribute("aria-pressed", String(option.selected));
        button.addEventListener("click", () => {
          const value = option.value;
          // Re-selecting the current cultivation must not clear its downstream choices.
          if (source.value === value) { closePanel(); return; }
          source.value = value;
          dispatchControlEvent(source, "change", window.Event);
          if (source.value === value) closePanel();
          else if (source.id === "stockDeliveryMode") body.append(node("p", "nutrition-notice", q("stockStatus").textContent));
        });
        list.append(button);
      }
      if (!list.childElementCount) list.append(node("p", "hint", t("noMatchingChoices")));
    };
    if (searchable) body.append(search);
    body.append(list);
    search.addEventListener("input", render);
    observeChildren(source, render, cleanup);
  }

  function renderWaterBank() {
    const source = q("waterProfileSelect");
    const list = node("div", "nutrition-formula-list");
    let loading = false;
    const render = () => {
      list.replaceChildren();
      const options = [...source.options].filter(option =>
        option.dataset.userWater === "true");
      for (const option of options) {
        const button = createButton("nutrition-choice", option.textContent);
        button.dataset.waterProfile = option.value;
        button.setAttribute("aria-pressed", String(option.selected));
        button.disabled = loading;
        button.addEventListener("click", async () => {
          if (loading) return;
          loading = true;
          list.querySelectorAll("button").forEach(item => { item.disabled = true; });
          const previous = source.value;
          source.value = option.value;
          dispatchControlEvent(source, "change", window.Event);
          const revision = getRevision();
          const loaded = await water.loadSelectedProfile();
          if (revision !== getRevision()) return;
          if (loaded) closePanel();
          else {
            source.value = previous;
            dispatchControlEvent(source, "change", window.Event);
            loading = false;
            render();
          }
        });
        list.append(button);
      }
      list.append(node("h3", "", t("waterExamples")));
      for (const example of waterExamples) {
        const profile = exampleProfile(example,t);
        const button = createButton("nutrition-choice", profile.name);
        button.dataset.waterExample = example.id;
        button.disabled = loading;
        const note = node("small","hint",`pH ${example.ph} · EC ${example.ec} dS/m · N–NO₃ ${example.nitrateN} mg/L · ${example.note}`);
        note.dir = "ltr";
        button.addEventListener("click", () => {
          if (loading) return;
          water.setSelectedProfile("");
          water.setInputUnit("mg_l");
          water.applyProfile(profile);
          closePanel();
        });
        list.append(button,note);
      }
    };
    body.append(list);
    observeChildren(source, render, cleanup);
  }


  function renderFormulaBank(revision) {
    const list = node("div", "nutrition-formula-list");
    const render = () => {
      list.replaceChildren();
      const bank = profiles.formulaBank;
      const others = node("details", "nutrition-bank-controls");
      others.append(node("summary", "", t("formula") + " · " + i18n.t("cropFilter.all")));
      const remaining = node("div", "nutrition-formula-list");
      others.append(remaining);
      for (const profile of bank) {
        const item = createButton("nutrition-choice", profile.name.replaceAll(" | ", " — "));
        item.dataset.formulaId = profile.filename;
        item.setAttribute("aria-pressed", String(profiles.loadedSolutionFilename === profile.filename));
        item.addEventListener("click", async () => {
          if (await profiles.loadBankFormula(profile.filename) && revision === getRevision()) {
            refresh();
            closePanel();
          }
        });
        (profile.matches ? list : remaining).append(item);
      }
      if (!list.childElementCount) list.append(node("p", "hint", t("noMatchingFormula")));
      if (remaining.childElementCount) list.append(others);
    };
    body.append(list);
    observeChildren(q("profileSelect"), render, cleanup);
  }

  function renderFertilizerBank() {
      const search = q("solverAllowedSearch");
      const onlyActive = q("solverAllowedHideInactive");
      if (onlyActive.checked) {
        onlyActive.checked = false;
        dispatchControlEvent(onlyActive, "change");
      }
      if (search.value) {
        search.value = "";
        dispatchControlEvent(search, "input");
      }
      const header = node("div", "nutrition-fertilizer-toolbar");
      const add = createButton("btn btn--solver-primary", "+ " + t("newFertilizer"));
      add.dataset.bankAdd = "fertilizer";
      add.addEventListener("click", () => shell.show("nutrition", { detail: "newFertilizer" }));
      const auto = q("solverAutoRecommend");
      const mode = node("div", "nutrition-fertilizer-mode");
      mode.id = "nutritionFertilizerMode";
      mode.setAttribute("role", "group");
      mode.setAttribute("aria-label", t("mode"));
      const syncMode = () => {
        for (const button of mode.children) {
          button.setAttribute("aria-pressed", String(auto.checked === (button.dataset.mode === "auto")));
        }
      };
      for (const [value, label, checked] of [["auto", "automaticMode", true], ["manual", "manualMode", false]]) {
        const button = createButton("nutrition-mode-option", t(label), () => {
          if (auto.checked !== checked) {
            auto.checked = checked;
            dispatchControlEvent(auto, "change", window.Event);
          }
          syncMode();
        });
        button.dataset.mode = value;
        button.id = "nutritionFertilizerMode-" + value;
        mode.append(button);
      }
      auto.addEventListener("change", syncMode);
      cleanup.push(() => auto.removeEventListener("change", syncMode));
      syncMode();
      header.append(add, mode);
      body.append(header);
      transfer(search);
      // Keep selection commands in their own bank; do not expose a duplicate workspace.
      const controls = node("details", "nutrition-bank-controls");
      controls.append(node("summary", "", t("fertilizerTools")));
      const actions = node("div", "actions");
      for (const id of ["solverRecommend", "solverAllowedFromRecipe", "solverAllowedAll", "solverAllowedClear"]) transfer(q(id), actions);
      controls.append(actions);
      transfer(q("solverRecommendationStatus"), controls);
      body.append(controls);
      const list = q("solverAllowedFertilizers");
      transfer(list);
      const confirm = addPanelButton(t("apply"), closePanel, true);
      confirm.id = "nutritionFertilizerConfirm";
      const countNode = q("solverAllowedCount");
      const syncCount = () => {
        confirm.textContent = t("apply") + " · " + formatLocalizedNumber(solver.allowedFertilizers.length, i18n.getLocale());
      };
      observeChildren(countNode, syncCount, cleanup, { characterData: true });
  }

  return { renderChoices, renderWaterBank, renderFormulaBank, renderFertilizerBank };
}
