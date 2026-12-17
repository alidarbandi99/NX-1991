import * as preferencesApi from "./api_v1.js";
import { mountSettingsOverview } from "./settings_overview.js";
// OWNER LAW — MODULE REMOVABILITY (AGENTS.md): every function must preserve other domains when this domain or its UI is physically removed. Cross-domain runtime coupling is forbidden; violations block acceptance.
import { preferenceIds, preferencePages } from "./settings_routes.js";
import { applyPresentationTheme, applyPresentationScale } from "../platform_layout.js";
import {
  DEFAULT_THEME,
  migrateTheme,
  DEFAULT_UI_SCALE,
  FALLBACK_UI_SCALES,
  THEME_STORAGE_KEY,
} from "../constants.js";
import { qs } from "../dom.js";
import { storageGet, storageSet } from "../storage.js";

export function createSettingsController({
  units,
  i18n,
  persistPreferences,
  reportError = () => {},
}) {
  const unitSummary = qs("#configUnitSummary");
  const volumeUnitSelect = qs("#" + preferenceIds.volume_unit);
  const solidDoseUnitSelect = qs("#" + preferenceIds.solid_dose_unit);
  const liquidDoseUnitSelect = qs("#" + preferenceIds.liquid_dose_unit);
  const themeSelect = qs("#" + preferenceIds.theme);
  const languageSelect = qs("#" + preferenceIds.locale);
  const uiScaleSelect = qs("#" + preferenceIds.ui_scale);
  let mounted = false;
  let restoring = false;
  let themeOptions = new Set([DEFAULT_THEME]);
  let defaultTheme = DEFAULT_THEME;
  let uiScales = [...FALLBACK_UI_SCALES];
  let defaultUiScale = DEFAULT_UI_SCALE;
  let uiScale = DEFAULT_UI_SCALE;

  const normalizeTheme = (theme) => themeOptions.has(theme) ? theme : defaultTheme;

  function savePreferences(updates) {
    persistPreferences(updates).then(saved => {
      document.dispatchEvent(new window.CustomEvent("agrinest:preferences-saved", { detail: saved }));
    }).catch((error) => reportError(error, i18n.t("errors.saveFailed")));
  }

  function themeTranslationKey(theme) {
    return `theme.${theme.split("-").map((part, index) => index === 0 ? part : `${part[0].toUpperCase()}${part.slice(1)}`).join("")}`;
  }

  function renderPreferenceOptions(options = {}) {
    const themes = Array.isArray(options.themes) && options.themes.length ? options.themes : [DEFAULT_THEME];
    themeOptions = new Set(themes);
    defaultTheme = themeOptions.has(options.defaultTheme) ? options.defaultTheme : themes[0];
    themeSelect?.replaceChildren(...themes.map((theme) => {
      const option = document.createElement("option");
      option.value = theme;
      option.dataset.i18n = themeTranslationKey(theme);
      option.textContent = i18n.t(option.dataset.i18n);
      return option;
    }));
    const locales = Array.isArray(options.locales) && options.locales.length
      ? options.locales
      : i18n.supportedLocales;
    languageSelect?.replaceChildren(...locales.map((locale) => {
      const option = document.createElement("option");
      option.value = locale;
      option.dataset.i18n = `language.${locale}`;
      option.textContent = i18n.t(option.dataset.i18n);
      return option;
    }));
    const configuredUiScales = Array.isArray(options.uiScales)
      ? options.uiScales.filter((scale) => Number.isInteger(scale) && scale > 0)
      : [];
    uiScales = configuredUiScales.length ? configuredUiScales : [...FALLBACK_UI_SCALES];
    defaultUiScale = options.defaultUiScale;
    if (!uiScales.includes(defaultUiScale)) {
      defaultUiScale = uiScales.includes(DEFAULT_UI_SCALE) ? DEFAULT_UI_SCALE : uiScales[0];
    }
    uiScaleSelect?.replaceChildren(...uiScales.map((scale) => {
      const option = document.createElement("option");
      option.value = String(scale);
      option.textContent = `${scale}%`;
      return option;
    }));
  }

  function applyTheme(theme) {
    const nextTheme = normalizeTheme(migrateTheme(theme));
    applyPresentationTheme(nextTheme);
    if (themeSelect) themeSelect.value = nextTheme;
    storageSet(THEME_STORAGE_KEY, nextTheme);
    return nextTheme;
  }

  function applyUiScale(scale) {
    const numericScale = Number(scale);
    uiScale = uiScales.includes(numericScale) ? numericScale : defaultUiScale;
    applyPresentationScale(uiScale);
    if (uiScaleSelect) uiScaleSelect.value = String(uiScale);
    return uiScale;
  }

  function changeUiScale(direction) {
    const currentIndex = uiScales.indexOf(uiScale);
    const nextIndex = Math.min(uiScales.length - 1, Math.max(0, currentIndex + direction));
    const nextScale = uiScales[nextIndex];
    if (nextScale === uiScale) return;
    savePreferences({ ui_scale: applyUiScale(nextScale) });
  }

  function handleUiScaleShortcut(event) {
    if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
    const isReset = event.key === "0";
    const isIncrease = event.key === "+" || event.key === "=" || event.code === "NumpadAdd";
    const isDecrease = event.key === "-" || event.key === "_" || event.code === "NumpadSubtract";
    if (!isReset && !isIncrease && !isDecrease) return;
    event.preventDefault();
    if (isReset) {
      savePreferences({ ui_scale: applyUiScale(defaultUiScale) });
    } else {
      changeUiScale(isIncrease ? 1 : -1);
    }
  }

  function handleUiScaleWheel(event) {
    if (!(event.ctrlKey || event.metaKey) || event.altKey || event.deltaY === 0) return;
    event.preventDefault();
    changeUiScale(event.deltaY < 0 ? 1 : -1);
  }

  function renderOptions(select, definitions, selected) {
    if (!select) return;
    select.replaceChildren(...definitions.map((definition) => {
      const option = document.createElement("option");
      option.value = definition.key;
      option.textContent = definition.symbol;
      option.title = definition.label;
      return option;
    }));
    select.value = selected;
  }

  function render() {
    const volumeDefinition = units.getVolumeUnitDefinition();
    if (unitSummary) {
      unitSummary.textContent = [
        volumeDefinition.symbol,
        units.getMassUnitDefinition().symbol,
        units.getLiquidVolumeUnitDefinition().symbol,
      ].join(" · ");
    }
    renderOptions(volumeUnitSelect, units.volumeUnits, units.volumeUnit);
    renderOptions(solidDoseUnitSelect, units.massUnits, units.solidDoseUnit);
    renderOptions(liquidDoseUnitSelect, units.liquidVolumeUnits, units.liquidDoseUnit);
  }

  function bindEvents() {
    if (mounted) return;
    mounted = true;
    themeSelect?.addEventListener("change", (event) => {
      savePreferences({ theme: applyTheme(event.target.value) });
    });
    languageSelect?.addEventListener("change", (event) => {
      i18n.setLocale(event.target.value);
      savePreferences({ locale: i18n.getLocale() });
    });
    uiScaleSelect?.addEventListener("change", (event) => {
      savePreferences({ ui_scale: applyUiScale(event.target.value) });
    });
    window.addEventListener("keydown", handleUiScaleShortcut);
    window.addEventListener("wheel", handleUiScaleWheel, { passive: false });
    volumeUnitSelect?.addEventListener("change", (event) => {
      units.setVolumeUnit(event.target.value);
      render();
    });
    solidDoseUnitSelect?.addEventListener("change", (event) => {
      units.setSolidDoseUnit(event.target.value, true);
      savePreferences({ solid_dose_unit: units.solidDoseUnit });
      render();
    });
    liquidDoseUnitSelect?.addEventListener("change", (event) => {
      units.setLiquidDoseUnit(event.target.value, true);
      savePreferences({ liquid_dose_unit: units.liquidDoseUnit });
      render();
    });
    i18n.onLocaleChange(() => {
      if (languageSelect) languageSelect.value = i18n.getLocale();
      render();
    });
  }

  function mount(preferences = {}, preferenceOptions = {}) {
    renderPreferenceOptions(preferenceOptions);
    units.setVolumeUnit(preferences.volume_unit);
    units.setSolidDoseUnit(preferences.solid_dose_unit);
    units.setLiquidDoseUnit(preferences.liquid_dose_unit);
    applyTheme(preferences.theme || storageGet(THEME_STORAGE_KEY, DEFAULT_THEME));
    applyUiScale(preferences.ui_scale ?? defaultUiScale);
    i18n.setLocale(preferences.locale || i18n.getLocale(), { persist: Boolean(preferences.locale) });
    if (languageSelect) languageSelect.value = i18n.getLocale();
    let lastVolume = units.volumeUnit;
    units.onChange((key, value) => {
      render();
      if (key === "volume_unit" && lastVolume !== value) {
        lastVolume = value;
        if (!restoring) savePreferences({ volume_unit: value });
      }
    });
    bindEvents();
    render();
  }

  async function restoreDisplayPreferences(values) {
    const saved = await persistPreferences(values);
    restoring = true;
    try { units.setVolumeUnit(values.volume_unit); } finally { restoring = false; }
    units.setSolidDoseUnit(values.solid_dose_unit, true);
    units.setLiquidDoseUnit(values.liquid_dose_unit, true);
    applyTheme(values.theme);
    applyUiScale(values.ui_scale);
    i18n.setLocale(values.locale);
    if (languageSelect) languageSelect.value = i18n.getLocale();
    render();
    document.dispatchEvent(new window.CustomEvent("agrinest:preferences-saved", { detail: saved }));
  }

  return { mount, render, restoreDisplayPreferences };
}

export function register({ display, shell, notifications, i18n, api }) {
  let overview;
  const workspace = qs("#mobileSettings");
  const controls = qs(".rail-settings");
  const home = document.createComment("settings-controls");
  controls?.before(home);
  return {
    layout(mode) {
      const active = mode === "settings";
      workspace.classList.toggle("is-hidden", !active);
      if (active && controls) {
        controls.open = true;
        workspace.append(controls);
      } else if (controls?.parentElement === workspace) home.after(controls);
    },
    routes: { settings: ["settings", "mobile-settings", Object.keys(preferencePages), { label: "config.settings", top: true }] },
    async start() {
      const [preferences, options] = await Promise.all([
        preferencesApi.loadPreferences(), preferencesApi.fetchPreferenceOptions(i18n.t("errors.loadPreferenceOptions")).catch(error => {
          notifications.reportError(error, i18n.t("errors.loadPreferenceOptions"));
          return { locales: i18n.supportedLocales, uiScales: FALLBACK_UI_SCALES, themes: [DEFAULT_THEME] };
        }),
      ]);
      i18n.configureSupportedLocales(options.locales);
      const settings = createSettingsController({
        units: display, i18n, persistPreferences: preferencesApi.persistPreferences, reportError: notifications.reportError,
      });
      settings.mount(preferences, options);
      overview = mountSettingsOverview({ i18n, shell, api, settings });
    },
    leave(view) { if (view === "settings") overview?.leaveDetail(); },
    detail(view, key) { if (view === "settings") overview?.renderDetail(key); },
  };
}
