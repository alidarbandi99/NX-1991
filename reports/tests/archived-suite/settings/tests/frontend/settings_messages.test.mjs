import test from "node:test";
import assert from "node:assert/strict";
import { settingsTranslations, translateSettings } from "../../frontend/i18n/settings/settings_messages.js";

test("Settings messages have all six locales, with English as source", () => {
  assert.ok(Object.keys(settingsTranslations).length > 100);
  for (const [key, values] of Object.entries(settingsTranslations)) {
    assert.equal(values.length, 5, key);
    assert.equal(translateSettings(key, "en"), key);
    for (const locale of ["fa", "de", "es", "nl", "zh"]) {
      assert.ok(translateSettings(key, locale).trim(), key + " " + locale);
    }
  }
  assert.equal(translateSettings("Devices", "fa"), "تجهیزات");
});
