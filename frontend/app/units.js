import {
  DEFAULT_LIQUID_DOSE_UNIT,
  DEFAULT_SOLID_DOSE_UNIT,
  DEFAULT_VOLUME_UNIT,
  FALLBACK_LIQUID_VOLUME_UNITS,
  FALLBACK_MASS_UNITS,
  FALLBACK_VOLUME_UNITS,
} from "./constants.js";
import { parseDecimalInput } from "./formatting.js";

export function findDefinition(definitions, key, canonical, fallback) {
  return definitions.find(definition => definition.key === key)
    || definitions.find(definition => definition.key === canonical)
    || fallback;
}

export function volumeInLiters(value, definition) {
  const parsed = parseDecimalInput(value);
  return Number.isFinite(parsed) ? parsed * definition.liters_per_unit : null;
}

export function volumeFromLiters(liters, definition) {
  return liters / definition.liters_per_unit;
}

// Public display choices have no recipe, controller or scientific state.
export function createDisplayUnits(definitions) {
  let volumeUnits = [...FALLBACK_VOLUME_UNITS];
  let massUnits = [...FALLBACK_MASS_UNITS];
  let liquidVolumeUnits = [...FALLBACK_LIQUID_VOLUME_UNITS];
  let volumeUnit = DEFAULT_VOLUME_UNIT;
  let solidDoseUnit = DEFAULT_SOLID_DOSE_UNIT;
  let liquidDoseUnit = DEFAULT_LIQUID_DOSE_UNIT;

  function configure(definitions = {}) {
    volumeUnits = definitions.volumeUnits?.length ? definitions.volumeUnits : [...FALLBACK_VOLUME_UNITS];
    massUnits = definitions.massUnits?.length ? definitions.massUnits : [...FALLBACK_MASS_UNITS];
    liquidVolumeUnits = definitions.liquidVolumeUnits?.length
      ? definitions.liquidVolumeUnits
      : [...FALLBACK_LIQUID_VOLUME_UNITS];
    volumeUnit = normalizeVolumeUnit(volumeUnit);
    solidDoseUnit = normalizeSolidDoseUnit(solidDoseUnit);
    liquidDoseUnit = normalizeLiquidDoseUnit(liquidDoseUnit);
  }

  function getVolumeUnitDefinition(key = volumeUnit) {
    return findDefinition(volumeUnits, key, DEFAULT_VOLUME_UNIT, FALLBACK_VOLUME_UNITS[0]);
  }
  function getMassUnitDefinition(key = solidDoseUnit) {
    return findDefinition(massUnits, key, DEFAULT_SOLID_DOSE_UNIT, FALLBACK_MASS_UNITS[0]);
  }
  function getLiquidVolumeUnitDefinition(key = liquidDoseUnit) {
    return findDefinition(
      liquidVolumeUnits,
      key,
      DEFAULT_LIQUID_DOSE_UNIT,
      FALLBACK_LIQUID_VOLUME_UNITS[0],
    );
  }
  function normalizeVolumeUnit(key) {
    return volumeUnits.some((definition) => definition.key === key) ? key : DEFAULT_VOLUME_UNIT;
  }
  function normalizeSolidDoseUnit(key) {
    return massUnits.some((definition) => definition.key === key) ? key : DEFAULT_SOLID_DOSE_UNIT;
  }
  function normalizeLiquidDoseUnit(key) {
    return liquidVolumeUnits.some((definition) => definition.key === key)
      ? key
      : DEFAULT_LIQUID_DOSE_UNIT;
  }

  const listeners = new Set();
  function publish(key, value) {
    for (const listener of listeners) listener(key, value);
  }
  configure(definitions);
  return {
    configure,
    get volumeUnit() { return volumeUnit; },
    get solidDoseUnit() { return solidDoseUnit; },
    get liquidDoseUnit() { return liquidDoseUnit; },
    get volumeUnits() { return volumeUnits; },
    get massUnits() { return massUnits; },
    get liquidVolumeUnits() { return liquidVolumeUnits; },
    getVolumeUnitDefinition,
    getMassUnitDefinition,
    getLiquidVolumeUnitDefinition,
    onChange(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    setVolumeUnit(value) {
      const key = normalizeVolumeUnit(value);
      if (key !== volumeUnit) publish("volume_unit", volumeUnit = key);
    },
    setSolidDoseUnit(value) {
      const key = normalizeSolidDoseUnit(value);
      if (key !== solidDoseUnit) publish("solid_dose_unit", solidDoseUnit = key);
    },
    setLiquidDoseUnit(value) {
      const key = normalizeLiquidDoseUnit(value);
      if (key !== liquidDoseUnit) publish("liquid_dose_unit", liquidDoseUnit = key);
    },
  };
}
