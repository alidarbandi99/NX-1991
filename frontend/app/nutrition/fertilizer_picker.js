import { materialLabel, compactFertilizerLabel, fertilizerDisplayName, fertilizerMatchesQuery } from "./fertilizer_identity.js";
import { createElement, createButton, dispatchControlEvent } from "../dom.js";
import { formatLocalizedNumber, roundDisplaySignificant } from "../formatting.js";

export function createFertilizerPicker({
  solverAllowedCount, solverAllowedFertilizersSelect, solverAllowedFertilizers,
  getOptions, updateSolverAllowedFertilizers, t, i18n, isActive,
}) {
  let solverAllowedFilter = "";
  let solverAllowedHideInactive = false;

  function updateSolverAllowedCount() {
    if (!solverAllowedCount) {
      return;
    }
    const visibleCount = getVisibleSolverAllowedOptions().length;
    const selectedCount = solverAllowedFertilizers.length;
    const fmt = count => formatLocalizedNumber(count, i18n.getLocale(), {maximumFractionDigits:0});
    const suffix = solverAllowedFilter.trim() ? t("status.visibleSuffix", { count: fmt(visibleCount) }) : "";
    solverAllowedCount.textContent = t("status.selectedCount", { count: fmt(selectedCount), suffix });
  }

  function solverAllowedMatchesFilter(fert) {
    if (solverAllowedHideInactive && !solverAllowedFertilizers.includes(fert.name)) {
      return false;
    }
    const query = solverAllowedFilter.trim().toLowerCase();
    if (!query) {
      return true;
    }
    return fertilizerMatchesQuery(fert, query) || [fert.liquid ? t("common.liquid") : t("common.solid"), String(fert.weight_factor ?? "")]
      .some((value) => String(value || "").toLowerCase().includes(query));
  }

  function getVisibleSolverAllowedOptions() {
    return getOptions().filter(solverAllowedMatchesFilter);
  }

  function renderSolverAllowedOptions() {
    if (!solverAllowedFertilizersSelect) return;
    if (!isActive()) {
      updateSolverAllowedCount();
      return;
    }
    solverAllowedFertilizersSelect.replaceChildren();
    const visibleOptions = getVisibleSolverAllowedOptions();
    if (!visibleOptions.length) {
      const empty = document.createElement("p");
      empty.textContent = t("solver.noFertilizersFound");
      solverAllowedFertilizersSelect.append(empty);
    }
    const locale = i18n.getLocale?.();
    const labels = new Map();
    for (const fert of getOptions()) {
      const label = compactFertilizerLabel(fert, locale);
      labels.set(label, (labels.get(label) || 0) + 1);
    }
    for (const fert of visibleOptions) {
      const name = fert.name;
      const identity = fert.chemical_catalogue_identity;
      const chemical = compactFertilizerLabel(fert, locale);
      const row = createButton("solver-picker-row");
      row.dataset.fertilizerName = name;
      row.setAttribute("role", "option");
      const selected = solverAllowedFertilizers.includes(name);
      row.setAttribute("aria-selected", String(selected));
      row.classList.toggle("is-selected", selected);
      row.title = fertilizerDisplayName(fert, locale);
      const primary = createElement("span", "nutrition-fertilizer-name", chemical || name);
      const secondary = document.createElement("small");
      secondary.className = "nutrition-fertilizer-detail";
      const fullLabel = materialLabel(identity, locale);
      const assay = (fullLabel?.split(" — ").slice(1).join(" — ") || "")
        .replace(/\s*\[fert-[^\]]+\]/g, "")
        .replace(/(\d+(?:\.\d+)?)%/g, (_, value) => formatLocalizedNumber(roundDisplaySignificant(Number(value), 4), locale, {maximumSignificantDigits:4,useGrouping:false}) + "%");
      const formula = identity?.formula || "";
      const detail = [formula && !chemical.includes(formula) ? formula : "", assay];
      if (labels.get(chemical) > 1) detail.push(identity?.catalogue_name || name);
      secondary.textContent = detail.filter(Boolean).join(" · ");
      row.append(primary, secondary);
      row.addEventListener("click", () => {
        const wasSelected = solverAllowedFertilizers.includes(name);
        const names = wasSelected ? solverAllowedFertilizers.filter(item => item !== name) : [name];
        updateSolverAllowedFertilizers(names, wasSelected ? "replace" : "merge", { rerenderPicker: false });
        row.setAttribute("aria-selected", String(!wasSelected));
        row.classList.toggle("is-selected", !wasSelected);
        if (solverAllowedHideInactive && wasSelected) renderSolverAllowedOptions();
        dispatchControlEvent(solverAllowedFertilizersSelect, "fertilizer-selection");
      });
      solverAllowedFertilizersSelect.append(row);
    }
    updateSolverAllowedCount();
  }

  return {
    updateSolverAllowedCount, renderSolverAllowedOptions,
    setFilter(value) { solverAllowedFilter = value; },
    setHideInactive(value) { solverAllowedHideInactive = value; },
  };
}
