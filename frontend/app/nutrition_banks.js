import { createElement as node, observeChildren } from "./dom.js";
import { formatLocalizedNumber } from "./formatting.js";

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
    const render = () => {
      const term = search.value.trim().toLocaleLowerCase();
      list.replaceChildren();
      for (const option of source.options) {
        const label = cultivation && !option.value ? t("notSelected") : option.textContent;
        if (!label.toLocaleLowerCase().includes(term)) continue;
        const button = node("button", "nutrition-choice", label);
        button.type = "button";
        button.dataset.choiceValue = option.value;
        button.setAttribute("aria-pressed", String(option.selected));
        button.addEventListener("click", () => {
          const value = option.value;
          // Re-selecting the current cultivation must not clear its downstream choices.
          if (cultivation && source.value === value) { closePanel(); return; }
          source.value = value;
          source.dispatchEvent(new window.Event("change", { bubbles: true }));
          if (source.value === value) closePanel();
          else if (source.id === "stockDeliveryMode") body.append(node("p", "nutrition-notice", q("stockStatus").textContent));
        });
        list.append(button);
      }
      if (!list.childElementCount) list.append(node("p", "hint", i18n.t("home.noSearchResults")));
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
        option.dataset.userWater === "true" || option.dataset.waterExample === "true");
      for (const option of options) {
        const button = node("button", "nutrition-choice", option.textContent);
        button.type = "button";
        if (option.dataset.waterExample === "true") button.dataset.waterExample = option.value;
        else button.dataset.waterProfile = option.value;
        button.setAttribute("aria-pressed", String(option.selected));
        button.disabled = loading;
        button.addEventListener("click", async () => {
          if (loading) return;
          loading = true;
          list.querySelectorAll("button").forEach(item => { item.disabled = true; });
          const previous = source.value;
          source.value = option.value;
          source.dispatchEvent(new window.Event("change", { bubbles: true }));
          const revision = getRevision();
          const loaded = await water.loadSelectedProfile();
          if (revision !== getRevision()) return;
          if (loaded) closePanel();
          else {
            source.value = previous;
            source.dispatchEvent(new window.Event("change", { bubbles: true }));
            loading = false;
            render();
          }
        });
        list.append(button);
      }
      if (!options.length) list.append(node("p", "hint", t("noSavedWaterSamples")));
    };
    body.append(list);
    observeChildren(source, render, cleanup);
  }


  function renderFormulaBank(revision) {
    const list = node("div", "nutrition-formula-list");
    const render = () => {
      list.replaceChildren();
      for (const profile of profiles.formulaBank) {
        const item = node("button", "nutrition-choice", profile.name.replaceAll(" | ", " — "));
        item.type = "button";
        item.dataset.formulaId = profile.filename;
        item.setAttribute("aria-pressed", String(profiles.loadedSolutionFilename === profile.filename));
        item.addEventListener("click", async () => {
          if (await profiles.loadBankFormula(profile.filename) && revision === getRevision()) {
            refresh();
            closePanel();
          }
        });
        list.append(item);
      }
    };
    body.append(list);
    observeChildren(q("profileSelect"), render, cleanup);
  }

  function renderFertilizerBank() {
      const search = q("solverAllowedSearch");
      const onlyActive = q("solverAllowedHideInactive");
      if (onlyActive.checked) {
        onlyActive.checked = false;
        onlyActive.dispatchEvent(new Event("change", { bubbles: true }));
      }
      if (search.value) {
        search.value = "";
        search.dispatchEvent(new Event("input", { bubbles: true }));
      }
      const header = node("div", "nutrition-fertilizer-toolbar");
      const add = node("button", "btn btn--solver-primary", "+ " + t("newFertilizer"));
      add.type = "button";
      add.dataset.bankAdd = "fertilizer";
      add.addEventListener("click", () => shell.show("nutrition", { detail: "newFertilizer" }));
      const auto = q("solverAutoRecommend");
      const toggle = node("button", "nutrition-lab-switch");
      toggle.type = "button";
      toggle.id = "nutritionFertilizerMode";
      toggle.setAttribute("role", "switch");
      toggle.setAttribute("aria-label", t("mode"));
      const syncMode = () => {
        toggle.setAttribute("aria-checked", String(auto.checked));
        toggle.textContent = t(auto.checked ? "smartChoice" : "manualChoice");
      };
      toggle.addEventListener("click", () => {
        auto.checked = !auto.checked;
        auto.dispatchEvent(new window.Event("change", { bubbles: true }));
      });
      auto.addEventListener("change", syncMode);
      cleanup.push(() => auto.removeEventListener("change", syncMode));
      syncMode();
      header.append(add, toggle);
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
