import { qs } from "../dom.js";
import { volumeFromLiters, volumeInLiters } from "../units.js";
import { DEFAULT_LITERS } from "./constants.js";
import { parseAssayInput, parseDecimalInput, formatFixedDecimal } from "../formatting.js";
import { formatVolumeValue, formatVolumeDisplay, localizeCanonicalDecimal } from "./nutrition_value_format.js";

// Persisted mol_l denotes millimoles. Keep mole_l distinct for existing samples.
export const waterInputUnits = Object.freeze({
  mg_l: "mg/L", g_l: "g/L", mol_l: "mmol/L", mole_l: "mol/L", meq_l: "meq/L",
});

function formatDoseValue(value) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return "-";
  const abs = Math.abs(numeric);
  const decimals = abs >= 1 ? 4 : abs >= 0.01 ? 6 : 8;
  const formatted = formatFixedDecimal(numeric, decimals).replace(/(\.\d*?[1-9])0+$/, "$1").replace(/\.0+$/, "");
  return numeric !== 0 && Number(formatted) === 0 ? numeric.toExponential(4) : formatted;
}

export function createRecipeUnits(display, { onLitersChange = () => {}, onDoseUnitsChange = () => {}, onRecipeVolumeChange = () => {} } = {}) {
  let liters = DEFAULT_LITERS;
  let fertilizers = [];

  const validLiters = (value) => {
    const parsed = parseDecimalInput(value);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_LITERS;
  };

  const { getVolumeUnitDefinition, getLiquidVolumeUnitDefinition, getMassUnitDefinition } = display;
  display.onChange(key => { if (key !== "volume_unit") onDoseUnitsChange(); });
  function litersToDisplayVolume(value, key = display.volumeUnit) {
    return volumeFromLiters(validLiters(value), getVolumeUnitDefinition(key));
  }
  function displayVolumeToLiters(value, key = display.volumeUnit) {
    return volumeInLiters(value, getVolumeUnitDefinition(key));
  }
  function fertilizerDefinition(fertilizerOrName) {
    if (fertilizerOrName && typeof fertilizerOrName === "object") return fertilizerOrName;
    return fertilizers.find((fertilizer) => fertilizer.name === fertilizerOrName) || null;
  }
  function doseUnitDefinition(fertilizerOrName) {
    return fertilizerDefinition(fertilizerOrName)?.liquid
      ? getLiquidVolumeUnitDefinition()
      : getMassUnitDefinition();
  }
  function canonicalDoseToDisplay(value, fertilizerOrName) {
    const definition = doseUnitDefinition(fertilizerOrName);
    const factor = fertilizerDefinition(fertilizerOrName)?.liquid
      ? definition.milliliters_per_unit
      : definition.grams_per_unit;
    return (Number(value) || 0) / factor;
  }
  function displayDoseToCanonical(value, fertilizerOrName) {
    const parsed = parseAssayInput(value);
    if (!Number.isFinite(parsed)) return null;
    const definition = doseUnitDefinition(fertilizerOrName);
    const factor = fertilizerDefinition(fertilizerOrName)?.liquid
      ? definition.milliliters_per_unit
      : definition.grams_per_unit;
    return parsed * factor;
  }

  return {
    setFertilizers(value) { fertilizers = value || []; },
    get liters() { return liters; },
    get volumeUnit() { return display.volumeUnit; },
    get volumeUnits() { return display.volumeUnits; },
    getVolumeUnitDefinition,
    getMassUnitDefinition,
    getLiquidVolumeUnitDefinition,
    litersToDisplayVolume,
    displayVolumeToLiters,
    formatVolumeValue,
    formatVolumeDisplay,
    doseUnitDefinition,
    displayDoseToCanonical,
    formatDoseDisplay(value, fertilizer) {
      if (value == null || value === "" || !Number.isFinite(Number(value))) return "—";
      return localizeCanonicalDecimal(formatDoseValue(canonicalDoseToDisplay(value, fertilizer)));
    },
    formatDoseInput(value, fertilizer) {
      const formatted = formatDoseValue(canonicalDoseToDisplay(value, fertilizer));
      return formatted === "-" ? "0" : formatted;
    },
    commitRecipeVolume(value, unit = display.volumeUnit) {
      const previousLiters = liters;
      const previousUnit = display.volumeUnit;
      display.setVolumeUnit(unit);
      const nextLiters = validLiters(value);
      const changed = Math.abs(nextLiters - previousLiters) > Number.EPSILON * Math.max(1, nextLiters, previousLiters) * 4;
      if (changed) liters = nextLiters;
      if (changed || previousUnit !== display.volumeUnit) {
        onLitersChange({ previousLiters, nextLiters: liters, scaleBatch: changed, recalculate: changed, invalidateSolver: changed });
        onRecipeVolumeChange({ default_liters: liters });
      }
    },
    setLiters(value, options = {}) {
      const previousLiters = liters;
      const nextLiters = validLiters(value);
      liters = nextLiters;
      onLitersChange({ previousLiters, nextLiters, ...options });
    },
  };
}

export function bindRecipePreferences({ units, i18n, preferences, persistRecipe, clearSolverHistory, onSolverHistoryChange, reportError }) {
  const litersInput = qs("#configLiters");
  const litersStatus = qs("#configLitersStatus");
  const volumeUnitSymbol = qs("#configVolumeUnitSymbol");
  const solverHistoryLimitInput = qs("#solverHistoryLimit");
  const clearSolverHistoryButton = qs("#clearSolverHistory");
  const solverHistorySettingsStatus = qs("#solverHistorySettingsStatus");
  let solverHistoryLimit;
  function render() {
    const volumeDefinition = units.getVolumeUnitDefinition();
    const displayValue = units.formatVolumeValue(units.litersToDisplayVolume(units.liters));
    if (litersInput) litersInput.value = displayValue;
    if (litersStatus) {
      litersStatus.setAttribute(
        "aria-label",
        `${i18n.t("config.solutionLiters")} ${displayValue} ${volumeDefinition.symbol}`,
      );
    }
    if (volumeUnitSymbol) volumeUnitSymbol.textContent = volumeDefinition.symbol;
  }
    units.setLiters(preferences.default_liters || DEFAULT_LITERS, {
      scaleBatch: false,
      recalculate: false,
      invalidateSolver: false,
    });
    solverHistoryLimit = Number.isInteger(preferences.solver_history_limit)
      ? preferences.solver_history_limit
      : 1000;
    if (solverHistoryLimitInput) solverHistoryLimitInput.value = String(solverHistoryLimit);
    litersInput?.addEventListener("input", (event) => {
      const liters = units.displayVolumeToLiters(event.target.value);
      if (liters === null || liters <= 0) return;
      units.setLiters(liters, { scaleBatch: true, recalculate: true, invalidateSolver: true });
      persistRecipe({ default_liters: liters }).catch(error => reportError(error, i18n.t("errors.saveFailed")));
      render();
    });
    litersInput?.addEventListener("change", render);
    solverHistoryLimitInput?.addEventListener("change", async (event) => {
      if (solverHistoryLimitInput.disabled) return;
      const rawValue = String(event.target.value).trim();
      const value = Number(rawValue);
      if (!rawValue || !Number.isInteger(value) || value < 0 || value > 10000) {
        event.target.value = String(solverHistoryLimit);
        return;
      }
      if (value === 0 && solverHistoryLimit !== 0 && !window.confirm(i18n.t("history.confirmDisable"))) {
        event.target.value = String(solverHistoryLimit);
        return;
      }
      solverHistoryLimitInput.disabled = true;
      solverHistorySettingsStatus.textContent = "";
      try {
        await persistRecipe({ solver_history_limit: value });
        solverHistoryLimit = value;
        solverHistorySettingsStatus.textContent = i18n.t("history.limitSaved");
        onSolverHistoryChange();

      } catch (error) {
        solverHistoryLimitInput.value = String(solverHistoryLimit);
        reportError(error, i18n.t("errors.saveFailed"));
      } finally {
        solverHistoryLimitInput.disabled = false;
      }
    });
    clearSolverHistoryButton?.addEventListener("click", async () => {
      if (!window.confirm(i18n.t("history.confirmClear"))) return;
      try {
        await clearSolverHistory(i18n.t("errors.clearSolverHistory"));
        solverHistorySettingsStatus.textContent = i18n.t("history.cleared");
        onSolverHistoryChange();
      } catch (error) {
        reportError(error, i18n.t("errors.clearSolverHistory"));
      }
    });
  render();
  return render;
}
