import assert from "node:assert/strict";
import { access, readdir, readFile } from "node:fs/promises";
import test from "node:test";

const root = new URL("../../", import.meta.url);
const exists = path => access(new URL(path, root)).then(() => true, () => false);

// Replaces the retired acid_feedback_controls and injection_draft_storage tests.
// Their subjects (createAcidFeedbackView, injection_draft_storage.js) consumed
// Nutrition acid receipts and tank plans through planStocks; the mother map
// forbids any Nutrition-to-Industrial interface, so the Industrial frontend is a
// standalone read-only equipment workspace. The Python C16 simulation, feedback,
// acid review and injection control stay in src/horticalc/industrial.
test("retired Nutrition-fed industrial views stay absent and no industrial source consumes nutrition inputs", async () => {
  for (const retired of ["acid_feedback_view.js", "injection_draft_storage.js", "industrial_routes.js"]) {
    assert.equal(await exists("frontend/app/industrial/" + retired), false, retired);
  }
  const dir = new URL("frontend/app/industrial/", root);
  for (const name of (await readdir(dir)).filter(file => file.endsWith(".js"))) {
    const source = await readFile(new URL(name, dir), "utf8");
    assert.doesNotMatch(source, /planStocks|acid_receipt|getConfirmedAcidReceipt|\.\.\/(nutrition|soil|tissue|water|atlas|climate|dashboard)\//, name);
  }
});

test("industrial Python scientific and safety owners are still present", async () => {
  for (const name of ["injection_control.py", "injection_feedback.py", "injection_acid_review.py", "injection_equipment.py", "industrial_control.py", "injection_gateway.py"]) {
    assert.equal(await exists("src/horticalc/industrial/" + name), true, name);
  }
});
