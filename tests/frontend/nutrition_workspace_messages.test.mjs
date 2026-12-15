import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import messages from "../../frontend/i18n/nutrition_workspace_messages.js";
import { translate, clearMissingTranslationKeys, missingTranslationKeys } from "../../frontend/i18n/runtime.js";
import { nutritionGuideTitle } from "../../frontend/app/nutrition_guide.js";

test("nutrition workspace and guide use the central catalog in all six languages", () => {
  clearMissingTranslationKeys();
  const keys = Object.keys(messages.en).sort();
  assert.ok(keys.length > 100);
  for (const locale of ["en", "fa", "de", "es", "nl", "zh"]) {
    assert.deepEqual(Object.keys(messages[locale]).sort(), keys);
    for (const key of keys) {
      assert.equal(translate(locale, key), messages[locale][key]);
      assert.ok(messages[locale][key].trim());
    }
    assert.equal(nutritionGuideTitle(locale), messages[locale]["nutritionGuide.title"]);
  }
  assert.deepEqual(missingTranslationKeys(), []);
  for (const path of ["nutrition_overview.js", "nutrition_guide.js", "solver_rendering.js"]) {
    const source = readFileSync(new URL("../../frontend/app/" + path, import.meta.url), "utf8");
    assert.doesNotMatch(source, /(?:\bfa|["']fa["'])\s*:\s*(?:\[|["'])/);
  }
});
