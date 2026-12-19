import test from "node:test";
import assert from "node:assert/strict";
import messages from "../../frontend/i18n/climate/climate_ui_catalog.js";
import { translate, clearMissingTranslationKeys, missingTranslationKeys } from "../../frontend/i18n/runtime.js";
import { climateText, climateDetailText } from "../../frontend/app/climate/climate_v4_messages.js";
import { settingsLabel } from "../../frontend/app/climate/climate_approved_settings.js";

test("all climate navigation, dashboard and settings messages resolve from the shared six-locale runtime", () => {
  clearMissingTranslationKeys();
  const keys = Object.keys(messages.en).sort();
  for (const locale of ["en", "fa", "de", "es", "nl", "zh"]) {
    assert.deepEqual(Object.keys(messages[locale]).sort(), keys);
    for (const key of keys) {
      if (!key.includes("dailyLight")) assert.equal(translate(locale, key), messages[locale][key]);
    }
    assert.equal(climateText(locale, "title"), messages[locale]["climateUi.overview.title"]);
    assert.equal(climateDetailText(locale, "nextReading"), messages[locale]["climateUi.detail.nextReading"]);
    assert.equal(settingsLabel({ t: (key, params, options) => translate(locale, key, params, options) }, "apply"), messages[locale]["climateUi.settings.apply"]);
  }
  assert.deepEqual(missingTranslationKeys(), []);
});
